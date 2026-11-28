import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(`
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
create function extensions.crypt(text, text) returns text language sql as $$ select 'h:' || $1 $$;`);
const base = fs.readFileSync('../sql/base.sql', 'utf8');
await db.exec(base); await db.exec(base);
const U = { belen: '00000000-0000-0000-0000-00000000000b', ana: '00000000-0000-0000-0000-00000000000a', fer: '00000000-0000-0000-0000-00000000000f' };
for (const [k, u] of [['belen', 'belen'], ['ana', 'ana'], ['fer', 'fernando']]) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [U[k], u + '@lavanderiaricaurte.ec']);
async function as(uid, sql, params = []) {
  await db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role authenticated;`);
  try { return (await db.query(sql, params)).rows; } catch (e) { return 'ERR: ' + e.message; } finally { await db.exec('reset role'); }
}
const log = (k, v) => console.log(k.padEnd(26), JSON.stringify(v));
await as(U.belen, `select configurar_usuario($1,'Ana','empleada',true)`, [U.ana]);
await as(U.belen, `select configurar_usuario($1,'Fernando','admin',true)`, [U.fer]);
const sv = await as(U.ana, 'select id from servicios order by orden');
const o1 = await as(U.ana, `select id, numero, total from crear_orden($1::jsonb)`, [JSON.stringify({ cedula: '0', items: [{ servicio_id: sv[2].id, cant: 3 }], pago: { modo: 'todo' } })]);
log('orden1', o1);
log('editar baja total', await as(U.ana, `select editar_orden($1, $2::jsonb)`, [o1[0].id, JSON.stringify({ items: [{ servicio_id: sv[0].id, cant: 2 }], notas: 'era lavado' })]));
log('orden1 tras editar', await as(U.ana, `select total, pagado, saldo, notas, editada_en is not null e from ordenes_v where id = $1`, [o1[0].id]));
log('editar sube', await as(U.ana, `select editar_orden($1, $2::jsonb)`, [o1[0].id, JSON.stringify({ items: [{ servicio_id: sv[0].id, cant: 5 }] })]));
log('saldo', await as(U.ana, `select total, pagado, saldo from ordenes_v where id = $1`, [o1[0].id]));
log('fer edita', await as(U.fer, `select editar_orden($1, $2::jsonb)`, [o1[0].id, JSON.stringify({ items: [{ servicio_id: sv[0].id, cant: 1 }] })]));
const hace = new Date(Date.now() - 3 * 3600e3).toISOString();
log('libreta sin folio', await as(U.ana, `select numero from crear_orden($1::jsonb)`, [JSON.stringify({ cedula: '0', fecha_libreta: hace, items: [{ servicio_id: sv[0].id, cant: 1 }] })]));
log('libreta', await as(U.ana, `select numero, creado, registrada_en > creado r from crear_orden($1::jsonb)`, [JSON.stringify({ cedula: '0', fecha_libreta: hace, folio: '1234', items: [{ servicio_id: sv[0].id, cant: 1 }], pago: { modo: 'todo' } })]));
log('libreta futura', await as(U.ana, `select numero from crear_orden($1::jsonb)`, [JSON.stringify({ cedula: '0', fecha_libreta: new Date(Date.now() + 3600e3).toISOString(), folio: '1', items: [{ servicio_id: sv[0].id, cant: 1 }] })]));
await as(U.ana, `select registrar_gasto('{"categoria":"Insumos del servicio","descripcion":"fundas","monto":2}'::jsonb)`);
await as(U.fer, `select registrar_gasto('{"categoria":"Sueldos","descripcion":"sueldo","monto":470,"metodo":"Transferencia"}'::jsonb)`);
log('ana ve gastos', await as(U.ana, `select categoria from gastos`));
log('fer ve gastos', await as(U.fer, `select categoria from gastos`));
log('ana ve turnos', await as(U.ana, `select count(*) from turnos`));
log('ana turno_actual', await as(U.ana, `select (turno_actual()).id is not null t`));
log('resumen', await as(U.fer, `select resumen(hoy_ec(), hoy_ec()) - 'serie' - 'por_metodo' r`));
