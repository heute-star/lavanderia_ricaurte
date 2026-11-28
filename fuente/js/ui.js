/* Piezas de interfaz compartidas: crear elementos, iconos, formato, ventanas, avisos y controles. */
(function (global) {
  'use strict';

  var UI = {};

  /* ---------- crear elementos (sin innerHTML con datos de usuario) ---------- */
  var PROPIEDADES = ['value', 'checked', 'disabled', 'selected', 'readOnly', 'indeterminate'];
  function agregar(el, hijos) {
    hijos.forEach(function (c) {
      if (c == null || c === false || c === true) return;
      if (Array.isArray(c)) agregar(el, c);
      else if (c instanceof Node) el.appendChild(c);
      else el.appendChild(document.createTextNode(String(c)));
    });
  }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    var props = [];
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (PROPIEDADES.indexOf(k) >= 0) props.push([k, v]);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    agregar(el, Array.prototype.slice.call(arguments, 2));
    props.forEach(function (p) { el[p[0]] = p[1]; });
    return el;
  }
  UI.h = h;
  UI.vaciar = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /* ---------- iconos ---------- */
  var WA = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';
  var ICONOS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    printer: '<path d="M7 9V3h10v6"/><rect x="5" y="14" width="14" height="7" rx="1"/><path d="M7 17H4a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bell: '<path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 8-2.5 8h17S18 15 18 9z"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1.2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2c2 .7 3.5 2.6 3.5 5.3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    play: '<path d="M7 5l12 7-12 7z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    droplet: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 9"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3M20 14v6M14 20h3"/>',
    whatsapp: '<path fill="currentColor" stroke="none" d="' + WA + '"/>'
  };
  UI.icono = function (nombre, tam) {
    var s = document.createElement('span');
    s.className = 'ico';
    s.setAttribute('aria-hidden', 'true');
    var t = tam || 20;
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + t + '" height="' + t + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICONOS[nombre] || '') + '</svg>';
    return s;
  };

  /* ---------- formato ---------- */
  UI.money = function (n) {
    var v = Math.abs(Number(n) || 0);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  UI.num = function (t) {
    var x = String(t == null ? '' : t).trim().replace(',', '.');
    if (x === '') return NaN;
    return Number(x);
  };
  UI.cant = function (unidad, c) {
    var n = String(+Number(c).toFixed(2));
    if (unidad === 'kg') return n + ' kg';
    if (unidad === 'prenda') return n + (Number(c) === 1 ? ' prenda' : ' prendas');
    if (unidad === 'carga') return n + (Number(c) === 1 ? ' carga' : ' cargas');
    return n + (Number(c) === 1 ? ' unidad' : ' unidades');
  };
  UI.porUnidad = function (u) { return u === 'kg' ? 'por kilo' : 'por ' + (u === 'unidad' ? 'unidad' : u); };
  var TZ = 'America/Guayaquil';
  var fDia = new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });
  var fHora = new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
  var fCorta = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', timeZone: TZ });
  var fKey = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ });
  UI.TZ = TZ;
  UI.diaEc = function (fecha) { return fKey.format(fecha ? new Date(fecha) : new Date()); };
  var fHH = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
  UI.horaEc = function (fecha) { var p = fHH.format(fecha ? new Date(fecha) : new Date()).split(':'); return (+p[0]) + (+p[1]) / 60; };
  UI.hora = function (iso) { return fHora.format(new Date(iso)); };
  UI.dia = function (iso) { return fDia.format(new Date(iso)).replace('.', ''); };
  UI.diaCorto = function (iso) { return fCorta.format(new Date(iso)).replace('.', ''); };
  UI.cuando = function (iso) {
    var k = UI.diaEc(iso), hoy = UI.diaEc();
    var ayer = UI.diaEc(Date.now() - 86400000), man = UI.diaEc(Date.now() + 86400000);
    var hh = UI.hora(iso);
    if (k === hoy) return 'Hoy ' + hh;
    if (k === ayer) return 'Ayer ' + hh;
    if (k === man) return 'Mañana ' + hh;
    return UI.dia(iso) + ' ' + hh;
  };
  UI.primerNombre = function (n) { return String(n || '').trim().split(/\s+/)[0] || ''; };
  UI.iniciales = function (n) {
    var p = String(n || '').trim().split(/\s+/);
    return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  };

  /* ---------- avisos ---------- */
  UI.aviso = function (texto, tipo) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var t = h('div', { class: 'toast toast--' + (tipo || 'ok'), role: tipo === 'error' ? 'alert' : 'status' }, texto);
    root.appendChild(t);
    setTimeout(function () { t.classList.add('toast--sale'); }, tipo === 'error' ? 5200 : 3200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, tipo === 'error' ? 5600 : 3600);
  };
  UI.seguro = function (fn, exito) {
    try {
      var r = fn();
      if (exito) UI.aviso(exito, 'ok');
      return r;
    } catch (e) {
      UI.aviso(e.message || 'Algo salió mal.', 'error');
      return undefined;
    }
  };

  /* ---------- ventanas ---------- */
  var abiertas = 0;
  UI.modal = function (o) {
    var root = document.getElementById('overlay-root');
    var previo = document.activeElement;
    var fondo = h('div', { class: 'modal-fondo' });
    var cerrado = false;
    function cerrar(valor) {
      if (cerrado) return;
      cerrado = true;
      document.removeEventListener('keydown', tecla, true);
      if (fondo.parentNode) fondo.parentNode.removeChild(fondo);
      abiertas = Math.max(0, abiertas - 1);
      if (!abiertas) document.body.classList.remove('con-modal');
      if (previo && previo.focus) { try { previo.focus(); } catch (e) { /* sin foco */ } }
      if (o.alCerrar) o.alCerrar(valor);
    }
    function tecla(e) {
      if (e.key === 'Escape') { e.stopPropagation(); cerrar(false); }
    }
    var cuerpo = h('div', { class: 'modal-cuerpo' }, o.contenido);
    var pie = o.acciones && o.acciones.length ? h('div', { class: 'modal-pie' }, o.acciones.map(function (a) {
      return h('button', {
        type: 'button', class: 'btn ' + (a.tipo ? 'btn--' + a.tipo : 'btn--sec'), id: a.id,
        onclick: function () { if (a.onClick) { var r = a.onClick(cerrar); if (r === false) return; } if (a.cierra !== false) cerrar(a.valor); }
      }, [a.icono ? UI.icono(a.icono, 18) : null, a.texto]);
    })) : null;
    var caja = h('div', { class: 'modal ' + (o.ancho === 'ancho' ? 'modal--ancho' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.titulo, tabindex: '-1' },
      h('div', { class: 'modal-cab' },
        h('h2', { class: 'modal-titulo' }, o.titulo),
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Cerrar', onclick: function () { cerrar(false); } }, UI.icono('x'))),
      cuerpo, pie);
    fondo.appendChild(caja);
    fondo.addEventListener('mousedown', function (e) { if (e.target === fondo) cerrar(false); });
    root.appendChild(fondo);
    abiertas += 1;
    document.body.classList.add('con-modal');
    document.addEventListener('keydown', tecla, true);
    var foco = caja.querySelector('input:not([type=hidden]), textarea, select');
    setTimeout(function () { (foco || caja).focus(); }, 30);
    return { cerrar: cerrar, el: caja, cuerpo: cuerpo };
  };
  UI.confirmar = function (o) {
    return new Promise(function (resolve) {
      UI.modal({
        titulo: o.titulo, contenido: h('p', { class: 'texto' }, o.texto),
        acciones: [
          { texto: o.cancelar || 'Cancelar', tipo: 'sec', valor: false },
          { texto: o.ok || 'Confirmar', tipo: o.peligro ? 'peligro' : 'prim', valor: true }
        ],
        alCerrar: function (v) { resolve(v === true); }
      });
    });
  };
  UI.pedirTexto = function (o) {
    return new Promise(function (resolve) {
      var campo = o.multilinea ? h('textarea', { class: 'input', rows: '3', id: 'pt_campo', placeholder: o.ayuda || '' }) : h('input', { class: 'input', id: 'pt_campo', type: 'text', placeholder: o.ayuda || '' });
      var error = h('p', { class: 'error', hidden: true });
      var resuelto = false;
      UI.modal({
        titulo: o.titulo,
        contenido: h('div', { class: 'form' }, o.texto ? h('p', { class: 'texto' }, o.texto) : null, UI.campo(o.etiqueta || 'Motivo', campo), error),
        acciones: [
          { texto: 'Cancelar', tipo: 'sec', valor: null },
          {
            texto: o.ok || 'Guardar', tipo: o.peligro ? 'peligro' : 'prim', cierra: false,
            onClick: function (cerrar) {
              var v = campo.value.trim();
              if (v.length < (o.minimo || 1)) { error.hidden = false; error.textContent = 'Escribe al menos ' + (o.minimo || 1) + ' letras.'; campo.focus(); return false; }
              resuelto = true;
              cerrar(v);
              return false;
            }
          }
        ],
        alCerrar: function (v) { resolve(resuelto ? v : null); }
      });
    });
  };

  /* ---------- controles ---------- */
  UI.campo = function (etiqueta, control, ayuda) {
    var id = control && control.id ? control.id : '';
    return h('div', { class: 'campo' },
      etiqueta ? h('label', { class: 'campo-et', for: id || null }, etiqueta) : null,
      control,
      ayuda ? h('p', { class: 'campo-ayuda' }, ayuda) : null);
  };
  UI.seg = function (opciones, valor, alCambiar, etiquetaAria) {
    var actual = valor;
    var botones = opciones.map(function (op) {
      return h('button', {
        type: 'button', class: 'seg-op', role: 'radio', dataset: { v: op.valor },
        onclick: function () { poner(op.valor, true); }
      }, op.texto);
    });
    var el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': etiquetaAria || null }, botones);
    function poner(v, avisar) {
      actual = v;
      botones.forEach(function (b) {
        var on = b.dataset.v === String(v);
        b.setAttribute('aria-checked', String(on));
        b.classList.toggle('seg-op--on', on);
      });
      if (avisar && alCambiar) alCambiar(v);
    }
    poner(valor, false);
    el.poner = function (v) { poner(v, false); };
    el.valor = function () { return actual; };
    return el;
  };
  UI.pastillas = function (opciones, valor, alCambiar) {
    var actual = valor;
    var botones = opciones.map(function (op) {
      var valorOp = typeof op === 'string' ? op : op.valor;
      var texto = typeof op === 'string' ? op : op.texto;
      return h('button', { type: 'button', class: 'pastilla', dataset: { v: valorOp }, onclick: function () { poner(valorOp, true); } }, texto);
    });
    var el = h('div', { class: 'pastillas', role: 'radiogroup' }, botones);
    function poner(v, avisar) {
      actual = v;
      botones.forEach(function (b) {
        var on = b.dataset.v === String(v);
        b.setAttribute('aria-pressed', String(on));
      });
      if (avisar && alCambiar) alCambiar(v);
    }
    poner(valor, false);
    el.poner = function (v) { poner(v, false); };
    el.valor = function () { return actual; };
    return el;
  };
  UI.vacio = function (titulo, texto, accion) {
    return h('div', { class: 'vacio' }, h('p', { class: 'vacio-t' }, titulo), texto ? h('p', { class: 'vacio-x' }, texto) : null, accion || null);
  };
  UI.boton = function (texto, o) {
    o = o || {};
    return h('button', {
      type: 'button', class: 'btn btn--' + (o.tipo || 'sec') + (o.chico ? ' btn--chico' : ''), id: o.id, disabled: o.disabled, onclick: o.onClick, title: o.titulo
    }, o.icono ? UI.icono(o.icono, o.chico ? 16 : 18) : null, texto);
  };
  UI.telefonoWa = function (t) {
    var d = String(t || '').replace(/\D/g, '');
    if (d.charAt(0) === '0') d = '593' + d.slice(1);
    return d;
  };
  UI.enlaceWa = function (telefono, texto) {
    return 'https://wa.me/' + UI.telefonoWa(telefono) + '?text=' + encodeURIComponent(texto);
  };
  /* Ejecuta una promesa mostrando el boton ocupado y los errores como aviso. */
  UI.trabajar = function (boton, promesa, exito) {
    if (boton) boton.disabled = true;
    return Promise.resolve(promesa).then(function (r) {
      if (exito) UI.aviso(exito, 'ok');
      return r;
    }).catch(function (e) {
      UI.aviso((e && e.message) || 'Algo salió mal.', 'error');
      throw e;
    }).finally(function () { if (boton) boton.disabled = false; });
  };
  UI.cargando = function () { return h('div', { class: 'cargando', role: 'status' }, h('span', { class: 'spin' }), 'Cargando'); };

  global.UI = UI;
})(window);
