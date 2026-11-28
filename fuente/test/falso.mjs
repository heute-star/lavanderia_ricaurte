// Supabase falso para pruebas: intercepta las llamadas del navegador y las responde con PGlite (Postgres real) + el SQL del sistema.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const DIR = path.dirname(fileURLToPath(import.meta.url));

const STUB = `
create role anon nologin; create role authenticated nologin;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}', encrypted_password text, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id serial primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
create schema extensions;
create function extensions.gen_salt(text) returns text language sql as $$ select 'sal' $$;
create function extensions.crypt(text, text) returns text language sql as $$ select 'h:' || $1 $$;
`;

export async function crearBase() {
  const db = new PGlite();
  await db.exec(STUB);
  await db.exec(fs.readFileSync(path.join(DIR, '../sql/base.sql'), 'utf8'));
  return db;
}

function b64(o) { return Buffer.from(JSON.stringify(o)).toString('base64url'); }
function jwt(u) { return b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) }) + '.firma'; }
function uidDe(req) {
  const t = (req.headers()['authorization'] || '').replace(/^Bearer\s+/i, '');
  const p = t.split('.');
  if (p.length !== 3) return null;
  try { return JSON.parse(Buffer.from(p[1], 'base64url').toString()).sub || null; } catch { return null; }
}
function usuarioJson(u) { return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(), user_metadata: u.raw_user_meta_data || {}, app_metadata: { provider: 'email' }, identities: [{ id: u.id, provider: 'email' }], created_at: new Date().toISOString() }; }
function sesion(u) { return { access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r_' + u.id, user: usuarioJson(u) }; }
const ident = (s) => '"' + String(s).replace(/"/g, '') + '"';

export async function instalar(page, db, base) {
  let cola = Promise.resolve();
  const fotos = new Map();
  const log = [];
  function enCola(fn) { const p = cola.then(fn, fn); cola = p.catch(() => {}); return p; }
  async function comoUsuario(uid, fn) {
    await db.exec(`reset role; select set_config('test.uid', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
    try { return await fn(); } finally { await db.exec('reset role'); }
  }
  function responder(route, status, body, headers) {
    return route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' }, headers || {}), body: body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body)) });
  }
  function filtro(col, expr, params) {
    const i = expr.indexOf('.');
    const op = expr.slice(0, i), val = expr.slice(i + 1);
    const c = ident(col);
    const p = (v) => { params.push(v === 'true' ? true : v === 'false' ? false : v); return '$' + params.length; };
    switch (op) {
      case 'eq': return `${c} = ${p(val)}`;
      case 'neq': return `${c} <> ${p(val)}`;
      case 'gt': return `${c} > ${p(val)}`;
      case 'gte': return `${c} >= ${p(val)}`;
      case 'lt': return `${c} < ${p(val)}`;
      case 'lte': return `${c} <= ${p(val)}`;
      case 'ilike': return `${c}::text ilike ${p(val.replace(/\*/g, '%'))}`;
      case 'in': return `${c}::text = any(${p('{' + val.replace(/^\(|\)$/g, '') + '}')}::text[])`;
      case 'is': return `${c} is ${val === 'null' ? 'null' : val}`;
      default: throw new Error('Filtro no soportado: ' + op);
    }
  }
  function donde(url, params) {
    const conds = [];
    for (const [k, v] of url.searchParams) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
      conds.push(filtro(k, v, params));
    }
    return conds.length ? ' where ' + conds.join(' and ') : '';
  }
  function orden(url) {
    const o = url.searchParams.get('order');
    if (!o) return '';
    return ' order by ' + o.split(',').map((x) => { const [c, d] = x.split('.'); return ident(c) + (d === 'desc' ? ' desc' : ' asc'); }).join(', ');
  }
  function columnas(url) {
    const s = (url.searchParams.get('select') || '*').trim();
    return s === '*' ? '*' : s.split(',').map((x) => ident(x.trim())).join(', ');
  }
  async function rest(route, req, url) {
    const uid = uidDe(req);
    const partes = url.pathname.replace('/rest/v1/', '').split('/');
    const metodo = req.method();
    const h = req.headers();
    const unico = (h['accept'] || '').includes('vnd.pgrst.object');
    if (partes[0] === 'rpc') {
      const fn = partes[1];
      const args = metodo === 'GET' ? {} : JSON.parse(req.postData() || '{}');
      const params = [];
      const lista = Object.keys(args).map((k) => { const v = args[k]; params.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v); return `${ident(k)} := $${params.length}`; });
      const tipo = (await db.query(`select pg_get_function_result(p.oid) t from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows[0];
      if (!tipo) return responder(route, 404, { message: 'Función no existe ' + fn });
      return comoUsuario(uid, async () => {
        if (tipo.t === 'void') { await db.query(`select public.${ident(fn)}(${lista.join(', ')})`, params); return responder(route, 204); }
        const r = await db.query(`select to_jsonb(public.${ident(fn)}(${lista.join(', ')})) as r`, params);
        return responder(route, 200, r.rows[0].r);
      });
    }
    const tabla = 'public.' + ident(partes[0]);
    return comoUsuario(uid, async () => {
      const params = [];
      if (metodo === 'GET' || metodo === 'HEAD') {
        const w = donde(url, params);
        if ((h['prefer'] || '').includes('count=exact')) {
          const c = (await db.query(`select count(*)::int n from ${tabla}${w}`, params)).rows[0].n;
          return responder(route, 200, metodo === 'HEAD' ? '' : [], { 'content-range': `0-${Math.max(0, c - 1)}/${c}` });
        }
        const lim = url.searchParams.get('limit'), off = url.searchParams.get('offset');
        const sql = `select coalesce(jsonb_agg(to_jsonb(x)), '[]') r from (select ${columnas(url)} from ${tabla}${w}${orden(url)}${lim ? ' limit ' + parseInt(lim, 10) : ''}${off ? ' offset ' + parseInt(off, 10) : ''}) x`;
        const filas = (await db.query(sql, params)).rows[0].r;
        if (unico) {
          if (filas.length !== 1) return responder(route, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
          return responder(route, 200, filas[0]);
        }
        const rango = h['range'];
        return responder(route, 200, filas, rango ? { 'content-range': '0-' + (filas.length - 1) + '/*' } : {});
      }
      const body = JSON.parse(req.postData() || '{}');
      const fila = Array.isArray(body) ? body[0] : body;
      const cols = Object.keys(fila);
      if (metodo === 'POST') {
        const vals = cols.map((c) => { params.push(fila[c]); return '$' + params.length; });
        const r = await db.query(`with x as (insert into ${tabla} (${cols.map(ident).join(', ')}) values (${vals.join(', ')}) returning *) select coalesce(jsonb_agg(to_jsonb(x)), '[]') r from x`, params);
        const filas = r.rows[0].r;
        return responder(route, 201, unico ? filas[0] : filas);
      }
      if (metodo === 'PATCH') {
        const sets = cols.map((c) => { params.push(fila[c]); return `${ident(c)} = $${params.length}`; });
        const w = donde(url, params);
        const r = await db.query(`with x as (update ${tabla} set ${sets.join(', ')}${w} returning *) select coalesce(jsonb_agg(to_jsonb(x)), '[]') r from x`, params);
        const filas = r.rows[0].r;
        if (unico) { if (filas.length !== 1) return responder(route, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }); return responder(route, 200, filas[0]); }
        return responder(route, 200, filas);
      }
      return responder(route, 405, { message: 'Método no soportado' });
    });
  }
  async function auth(route, req, url) {
    const p = url.pathname.replace('/auth/v1/', '');
    const body = req.postData() ? JSON.parse(req.postData()) : {};
    if (p === 'token' && url.searchParams.get('grant_type') === 'password') {
      const u = (await db.query(`select * from auth.users where email = $1`, [body.email])).rows[0];
      if (!u || u.encrypted_password !== 'h:' + body.password) return responder(route, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return responder(route, 200, sesion(u));
    }
    if (p === 'token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const u = (await db.query(`select * from auth.users where id::text = $1`, [String(body.refresh_token || '').replace('r_', '')])).rows[0];
      if (!u) return responder(route, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' });
      return responder(route, 200, sesion(u));
    }
    if (p === 'signup') {
      if (!body.password || body.password.length < 6) return responder(route, 422, { code: 'weak_password', msg: 'Password should be at least 6 characters.' });
      if ((await db.query(`select 1 from auth.users where email = $1`, [body.email])).rows.length) return responder(route, 422, { code: 'user_already_exists', msg: 'User already registered' });
      const u = (await db.query(`insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3) returning *`, [body.email, 'h:' + body.password, JSON.stringify(body.data || {})])).rows[0];
      return responder(route, 200, sesion(u));
    }
    if (p === 'user') {
      const u = (await db.query(`select * from auth.users where id::text = $1`, [uidDe(req) || ''])).rows[0];
      if (!u) return responder(route, 401, { msg: 'invalid JWT' });
      if (req.method() === 'PUT' && body.password) {
        if (body.password.length < 6) return responder(route, 422, { msg: 'Password should be at least 6 characters.' });
        await db.query(`update auth.users set encrypted_password = $1 where id = $2`, ['h:' + body.password, u.id]);
      }
      return responder(route, 200, usuarioJson(u));
    }
    if (p === 'logout') return responder(route, 204);
    return responder(route, 404, { msg: 'no existe ' + p });
  }
  async function storage(route, req, url) {
    const p = url.pathname.replace('/storage/v1/', '');
    if (p.startsWith('object/sign/')) {
      const ruta = p.replace('object/sign/', '');
      if (req.method() === 'POST') return responder(route, 200, { signedURL: '/object/sign/' + ruta + '?token=x' });
      const img = fotos.get(ruta);
      return route.fulfill({ status: img ? 200 : 404, headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*' }, body: img || '' });
    }
    if (p.startsWith('object/')) { fotos.set(p.replace('object/', ''), req.postDataBuffer()); return responder(route, 200, { Key: p }); }
    return responder(route, 404, {});
  }
  await page.route(base + '/**', (route) => enCola(async () => {
    const req = route.request();
    const url = new URL(req.url());
    log.push(req.method() + ' ' + url.pathname + url.search);
    if (req.method() === 'OPTIONS') return responder(route, 200, '', { 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
    try {
      if (url.pathname.startsWith('/rest/v1/')) return await rest(route, req, url);
      if (url.pathname.startsWith('/auth/v1/')) return await auth(route, req, url);
      if (url.pathname.startsWith('/storage/v1/')) return await storage(route, req, url);
      return responder(route, 404, {});
    } catch (e) {
      const m = e.message || String(e);
      return responder(route, /row-level security|permission denied/.test(m) ? 403 : 400, { code: 'P0001', message: m });
    }
  }));
  return { log, fotos };
}
