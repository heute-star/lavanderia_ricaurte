/* API: la unica parte que habla con la base de datos. Las vistas solo usan estas funciones. */
(function (global) {
  'use strict';

  var C = global.CONFIG;
  var sb = global.supabase.createClient(C.url, C.clave, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ricaurte.sesion' } });
  var API = { perfil: null, cfg: null };

  var TRADUCCION = [
    [/invalid login credentials/i, 'Usuario o contraseña incorrectos.'],
    [/failed to fetch|networkerror|load failed|network request failed/i, 'Sin conexión a internet. Usa la libreta de papel y registra después.'],
    [/user already registered|already been registered/i, 'Ese usuario ya existe.'],
    [/password should be at least/i, 'La contraseña debe tener al menos 6 caracteres.'],
    [/email not confirmed/i, 'Falta desactivar la confirmación por correo en Supabase (Authentication, Sign In / Providers, Email).'],
    [/signups not allowed|signup is disabled/i, 'En Supabase está desactivado el registro de usuarios nuevos.'],
    [/jwt expired|invalid jwt|refresh token/i, 'La sesión venció. Vuelve a entrar.'],
    [/row-level security|permission denied/i, 'Tu cuenta no tiene permiso para esto.'],
    [/rate limit/i, 'Demasiados intentos seguidos. Espera un minuto.']
  ];
  function traducir(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Algo salió mal.');
    for (var i = 0; i < TRADUCCION.length; i++) if (TRADUCCION[i][0].test(m)) return TRADUCCION[i][1];
    return m;
  }
  function ok(res) {
    if (res.error) throw new Error(traducir(res.error));
    return res.data;
  }
  function correo(usuario) { return String(usuario || '').trim().toLowerCase() + '@' + C.dominio; }
  API.usuarioValido = function (u) { return /^[a-z0-9]{3,20}$/.test(String(u || '').trim().toLowerCase()); };
  API.traducir = traducir;

  /* ---------- sesion ---------- */
  API.cargarPerfil = function () {
    return sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) { API.perfil = null; return null; }
      return sb.from('perfiles').select('*').eq('id', s.user.id).maybeSingle().then(function (res) {
        API.perfil = ok(res);
        return API.perfil;
      });
    });
  };
  API.entrar = function (usuario, clave) {
    return sb.auth.signInWithPassword({ email: correo(usuario), password: clave }).then(ok).then(API.cargarPerfil);
  };
  API.salir = function () {
    API.perfil = null;
    return sb.auth.signOut().catch(function () { /* sin conexion: igual se borra la sesion local */ });
  };
  API.hayAdmin = function () { return sb.rpc('hay_admin').then(ok); };
  API.cambiarMiClave = function (clave) { return sb.auth.updateUser({ password: clave }).then(ok); };
  API.esAdmin = function () { return !!API.perfil && API.perfil.rol === 'admin'; };
  API.esSistema = function () { return !!API.perfil && API.perfil.sistema; };
  API.soloMira = function () { return API.esAdmin() && !API.esSistema(); };

  /* ---------- configuracion y servicios ---------- */
  API.config = function () {
    return sb.from('config').select('*').eq('id', 1).single().then(ok).then(function (c) { API.cfg = c; return c; });
  };
  API.guardarConfig = function (patch) { return sb.from('config').update(patch).eq('id', 1).select().single().then(ok).then(function (c) { API.cfg = c; return c; }); };
  API.servicios = function (todos) {
    var q = sb.from('servicios').select('*').order('orden').order('id');
    if (!todos) q = q.eq('activo', true);
    return q.then(ok);
  };
  API.guardarServicio = function (sv) {
    var datos = { nombre: sv.nombre, unidad: sv.unidad, precio: sv.precio, horas: sv.horas, promo_lleva: sv.promo_lleva, promo_paga: sv.promo_paga, activo: sv.activo, orden: sv.orden || 0 };
    var q = sv.id ? sb.from('servicios').update(datos).eq('id', sv.id) : sb.from('servicios').insert(datos);
    return q.select().single().then(ok);
  };

  /* ---------- clientes y ordenes ---------- */
  API.cliente = function (cedula) { return sb.from('clientes').select('*').eq('cedula', cedula).maybeSingle().then(ok); };
  API.clientes = function (q) {
    return filtrarTexto(sb.from('clientes').select('*').order('nombre').limit(100), q).then(ok);
  };
  API.crearOrden = function (p) { return sb.rpc('crear_orden', { p: p }).then(ok); };
  API.editarOrden = function (id, p) { return sb.rpc('editar_orden', { p_orden: id, p: p }).then(ok); };

  /* Busqueda: sin tildes, sin mayusculas, cada palabra por separado y en cualquier orden */
  function palabras(q) {
    return String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9@. ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 0; }).slice(0, 5);
  }
  function filtrarTexto(q, texto) {
    palabras(texto).forEach(function (w) { q = q.ilike('busqueda', '%' + w + '%'); });
    return q;
  }
  API.palabras = palabras;
  API.ordenes = function (f) {
    f = f || {};
    var q = sb.from('ordenes_v').select('*');
    if (f.estado && f.estado !== 'todas') q = q.eq('estado', f.estado);
    if (f.porCobrar) q = q.in('estado', ['recibida', 'lista']).gt('saldo', 0);
    if (f.sinRetirar) q = q.eq('estado', 'lista').lt('lista_en', new Date(Date.now() - f.sinRetirar * 86400000).toISOString());
    q = filtrarTexto(q, f.q);
    if (f.estado === 'recibida') q = q.order('prometido', { ascending: true });
    else if (f.estado === 'lista') q = q.order('lista_en', { ascending: true });
    else if (f.estado === 'entregada') q = q.order('entregada_en', { ascending: false });
    else q = q.order('creado', { ascending: false });
    return q.limit(f.limite || 60).then(ok);
  };
  API.contarOrdenes = function () {
    function n(estado) { return sb.from('ordenes').select('id', { count: 'exact', head: true }).eq('estado', estado).then(function (r) { if (r.error) throw new Error(traducir(r.error)); return r.count || 0; }); }
    return Promise.all([n('recibida'), n('lista')]).then(function (a) { return { recibida: a[0], lista: a[1] }; });
  };
  API.orden = function (id) { return sb.from('ordenes_v').select('*').eq('id', id).single().then(ok); };
  API.pagos = function (ordenId) { return sb.from('pagos').select('*').eq('orden_id', ordenId).order('fecha').then(ok); };
  API.marcarLista = function (id) { return sb.rpc('marcar_lista', { p_orden: id }).then(ok); };
  API.entregar = function (id, metodo, ref) { return sb.rpc('entregar', { p_orden: id, p_metodo: metodo || 'Efectivo', p_ref: ref || '' }).then(ok); };
  API.cobrar = function (id, monto, metodo, ref) { return sb.rpc('cobrar', { p_orden: id, p_monto: monto, p_metodo: metodo, p_ref: ref || '' }).then(ok); };
  API.anular = function (id, motivo) { return sb.rpc('anular', { p_orden: id, p_motivo: motivo }).then(ok); };

  /* ---------- fotos ---------- */
  API.subirFoto = function (blob) {
    var ruta = UI.diaEc().slice(0, 7) + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '.jpg';
    return sb.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg', upsert: false }).then(ok).then(function () { return ruta; });
  };
  API.urlFoto = function (ruta) {
    return sb.storage.from('fotos').createSignedUrl(ruta, 3600).then(ok).then(function (d) { return d.signedUrl; });
  };

  /* ---------- caja ---------- */
  API.turno = function () {
    return sb.rpc('turno_actual').then(ok).then(function (t) {
      t = Array.isArray(t) ? t[0] : t;
      if (!t || !t.id) return null;
      return sb.rpc('resumen_turno', { p_turno: t.id }).then(ok).then(function (r) { t.resumen = r; return t; });
    });
  };
  API.cerrarTurno = function (contado, nota, deja) { return sb.rpc('cerrar_turno', { p_contado: contado, p_nota: nota || '', p_deja: deja }).then(ok); };
  API.turnos = function (limite) {
    return sb.from('turnos').select('*').order('id', { ascending: false }).limit(limite || 60).then(ok);
  };

  /* ---------- gastos y tablero ---------- */
  API.categorias = function () { return sb.rpc('categorias_gasto').then(ok); };
  API.registrarGasto = function (p) { return sb.rpc('registrar_gasto', { p: p }).then(ok); };
  API.gastos = function (desde, hasta) {
    return sb.from('gastos').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: false }).order('id', { ascending: false }).limit(300).then(ok);
  };
  API.resumen = function (desde, hasta) { return sb.rpc('resumen', { p_desde: desde, p_hasta: hasta }).then(ok); };

  /* ---------- nombres del equipo (para mostrar quien hizo que) ---------- */
  var nombres = {};
  API.cargarNombres = function () {
    return sb.from('perfiles').select('id, nombre').then(ok).then(function (l) { l.forEach(function (p) { nombres[p.id] = p.nombre; }); return nombres; });
  };
  API.nombre = function (id) { return id ? (nombres[id] || '') : ''; };

  /* ---------- usuarios (solo Belen) ---------- */
  API.perfiles = function () { return sb.from('perfiles').select('*').order('activo', { ascending: false }).order('nombre').then(ok); };
  API.crearUsuario = function (usuario, nombre, rol, clave) {
    if (!API.usuarioValido(usuario)) return Promise.reject(new Error('El usuario debe tener de 3 a 20 letras minúsculas o números, sin espacios ni tildes.'));
    var aparte = global.supabase.createClient(C.url, C.clave, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'ricaurte.alta' } });
    return aparte.auth.signUp({ email: correo(usuario), password: clave, options: { data: { nombre: nombre } } }).then(ok).then(function (d) {
      if (!d.user || (d.user.identities && d.user.identities.length === 0)) throw new Error('Ese usuario ya existe.');
      return API.configurarUsuario(d.user.id, nombre, rol, true);
    });
  };
  API.configurarUsuario = function (id, nombre, rol, activo) { return sb.rpc('configurar_usuario', { p_id: id, p_nombre: nombre, p_rol: rol, p_activo: activo }).then(ok); };
  API.cambiarClaveUsuario = function (id, clave) { return sb.rpc('cambiar_clave_usuario', { p_id: id, p_clave: clave }).then(ok); };

  /* ---------- respaldo completo (solo Belen) ---------- */
  API.respaldo = function () {
    var tablas = ['config', 'perfiles', 'servicios', 'clientes', 'turnos', 'ordenes', 'pagos', 'gastos'];
    var datos = { creado: new Date().toISOString(), sistema: 'Lavandería Ricaurte' };
    function todo(t, desde, acum) {
      return sb.from(t).select('*').order(t === 'config' ? 'id' : (t === 'clientes' ? 'cedula' : 'id')).range(desde, desde + 999).then(ok).then(function (l) {
        acum = acum.concat(l);
        return l.length === 1000 ? todo(t, desde + 1000, acum) : acum;
      });
    }
    return tablas.reduce(function (pr, t) {
      return pr.then(function () { return todo(t, 0, []).then(function (l) { datos[t] = l; }); });
    }, Promise.resolve()).then(function () { return datos; });
  };

  API.alCambiarSesion = function (fn) { sb.auth.onAuthStateChange(function (ev) { fn(ev); }); };
  API._sb = sb;
  global.API = API;
})(window);
