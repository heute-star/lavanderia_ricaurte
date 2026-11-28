/* APP: entrada con usuario y contrasena, menu segun el tipo de cuenta y navegacion. */
(function (global) {
  'use strict';

  var h = UI.h;
  var root, vistaActual = null, volver = null, temporizador = null;

  var MENU_EMPLEADA = [
    { id: 'ordenes', nombre: 'Órdenes', icono: 'list' },
    { id: 'nueva', nombre: 'Nueva orden', icono: 'plus' },
    { id: 'caja', nombre: 'Caja', icono: 'wallet' }
  ];
  var MENU_ADMIN = [
    { id: 'tablero', nombre: 'Tablero', icono: 'chart' },
    { id: 'ordenes', nombre: 'Órdenes', icono: 'list' },
    { id: 'gastos', nombre: 'Gastos', icono: 'wallet' },
    { id: 'cierres', nombre: 'Cierres', icono: 'receipt' }
  ];
  function menu() {
    if (!API.esAdmin()) return MENU_EMPLEADA;
    return API.esSistema() ? MENU_ADMIN.concat([{ id: 'ajustes', nombre: 'Ajustes', icono: 'sliders' }]) : MENU_ADMIN;
  }


  function marca() { return h('div', null, h('p', { class: 'login-titulo' }, 'Lavandería Ricaurte')); }

  /* ---------- entrada ---------- */
  function pantallaEntrada() {
    var usuario = h('input', { class: 'input', id: 'lg_usuario', type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Tu usuario' });
    var clave = h('input', { class: 'input', id: 'lg_clave', type: 'password', autocomplete: 'current-password', placeholder: 'Tu contraseña' });
    var msg = h('p', { class: 'login-msg', role: 'alert' });
    var entrar = h('button', { type: 'submit', class: 'btn btn--prim btn--grande' }, 'Entrar');
    var form = h('form', { class: 'form', onsubmit: function (e) {
      e.preventDefault();
      msg.textContent = '';
      if (!usuario.value.trim() || !clave.value) { msg.textContent = 'Escribe tu usuario y tu contraseña.'; return; }
      entrar.disabled = true;
      API.entrar(usuario.value, clave.value).then(arrancar).catch(function (er) { msg.textContent = er.message; entrar.disabled = false; });
    } }, UI.campo('Usuario', usuario), UI.campo('Contraseña', clave), msg, entrar);
    var caja = h('div', { class: 'login-caja' }, marca(), h('p', { class: 'login-lead' }, 'Entrar al sistema'), form);
    setTimeout(function () { usuario.focus(); }, 50);
    return h('div', { class: 'login' }, caja);
  }

  function pantallaSinAcceso() {
    return h('div', { class: 'login' }, h('div', { class: 'login-caja' }, marca(),
      h('h2', { class: 'login-sub' }, 'Tu cuenta todavía no tiene acceso'),
      h('p', { class: 'texto' }, 'Pide a Belén que la active en Ajustes, Usuarios.'),
      UI.boton('Salir', { icono: 'logout', onClick: salir })));
  }

  /* ---------- cascaron ---------- */
  function salir() {
    detenerVolver();
    API.salir().then(function () { global.location.hash = ''; inicio(); });
  }
  function detenerVolver() { if (temporizador) clearInterval(temporizador); temporizador = null; volver = null; }
  var extra = {};
  function ctx() {
    return {
      ir: function (id, x) { extra = x || {}; if (global.location.hash === '#' + id) pintar(); else global.location.hash = id; global.scrollTo(0, 0); },
      refrescar: function () { pintar(true); },
      salir: salir,
      q: extra.q != null ? extra.q : null,
      alVolver: function (fn) { volver = fn; temporizador = setInterval(function () { if (document.visibilityState === 'visible' && volver) volver(); }, 30000); }
    };
  }

  function cabecera() {
    var p = API.perfil;
    return h('header', { class: 'cab' },
      h('span', { class: 'cab-negocio' }, (API.cfg && API.cfg.negocio) || 'Lavandería Ricaurte'),
      h('div', { class: 'cab-der' },
        h('span', { class: 'cab-nombre' }, p.nombre),
        h('button', { type: 'button', class: 'btn-texto', onclick: Vistas.miClave }, 'Contraseña'),
        h('button', { type: 'button', class: 'btn-texto', onclick: salir }, 'Salir')));
  }

  function pintar(mismaPosicion) {
    if (!API.perfil) return;
    var y = global.scrollY;
    detenerVolver();
    var items = menu();
    var id = String(global.location.hash || '').replace('#', '');
    if (!items.some(function (m) { return m.id === id; })) id = items[0].id;
    vistaActual = id;
    UI.vaciar(root);
    var nav = h('nav', { class: 'nav-sec nav-sec--inferior', 'aria-label': 'Menú' }, items.map(function (m) {
      var on = m.id === id;
      return h('button', { type: 'button', class: 'nav-sec-op' + (on ? ' nav-sec-op--on' : ''), 'aria-current': on ? 'page' : null, onclick: function () { extra = {}; ctx().ir(m.id); } }, UI.icono(m.icono, 20), h('span', null, m.nombre));
    }));
    var contenido = h('div', { class: 'contenido' });
    root.appendChild(cabecera());
    root.appendChild(nav);
    root.appendChild(h('main', { class: 'principal principal--barra', id: 'principal' }, h('div', { class: 'aviso aviso--bad sin-red', hidden: navigator.onLine !== false }, h('div', null, h('strong', null, 'Sin conexión a internet.'), ' Anota las órdenes en la libreta de papel y regístralas cuando vuelva la conexión.')), contenido));
    var c = ctx();
    extra = {};
    Vistas[id](contenido, c);
    if (mismaPosicion) global.scrollTo(0, y);
  }

  function arrancar() {
    var p = API.perfil;
    if (!p) { inicio(); return; }
    if (!p.activo) { UI.vaciar(root); root.appendChild(pantallaSinAcceso()); return; }
    UI.vaciar(root); root.appendChild(h('div', { class: 'login' }, UI.cargando()));
    Promise.all([API.config(), API.cargarNombres()]).then(function () { pintar(); }).catch(function (e) {
      UI.vaciar(root);
      root.appendChild(h('div', { class: 'login' }, h('div', { class: 'login-caja' }, marca(), h('p', { class: 'error' }, e.message), UI.boton('Reintentar', { tipo: 'prim', onClick: arrancar }), UI.boton('Salir', { onClick: salir }))));
    });
  }

  function inicio() {
    UI.vaciar(root); root.appendChild(h('div', { class: 'login' }, UI.cargando()));
    API.cargarPerfil().then(function (p) {
      if (p) { arrancar(); return; }
      UI.vaciar(root); root.appendChild(pantallaEntrada());
    }).catch(function () { UI.vaciar(root); root.appendChild(pantallaEntrada()); });
  }

  /* Las empleadas comparten el equipo del local: la sesion se cierra sola tras 20 minutos sin uso */
  var ultimoUso = Date.now();
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { ultimoUso = Date.now(); }, true); });
  setInterval(function () {
    if (API.perfil && API.perfil.activo && !API.esAdmin() && Date.now() - ultimoUso > 20 * 60000) {
      ultimoUso = Date.now();
      salir();
      setTimeout(function () { UI.aviso('Se cerró la sesión por 20 minutos sin uso.', 'ok'); }, 600);
    }
  }, 30000);

  global.App = {
    iniciar: function () {
      root = document.getElementById('app');
      global.addEventListener('hashchange', function () { if (API.perfil && API.perfil.activo) pintar(); });
      global.addEventListener('online', function () { var b = document.querySelector('.sin-red'); if (b) b.hidden = true; });
      global.addEventListener('offline', function () { var b = document.querySelector('.sin-red'); if (b) b.hidden = false; });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && volver) volver(); });
      API.alCambiarSesion(function (ev) { if (ev === 'SIGNED_OUT' && API.perfil) { API.perfil = null; inicio(); } });
      if ('serviceWorker' in navigator && global.location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
      inicio();
    }
  };
})(window);
