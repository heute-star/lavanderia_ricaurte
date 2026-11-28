/* ORDEN: tarjeta, detalle, cobro, entrega, anulacion, aviso por WhatsApp y ticket de dos copias. */
(function (global) {
  'use strict';

  var h = UI.h;
  var METODOS = ['Efectivo', 'Transferencia', 'Deuna'];
  var NOMBRE_ESTADO = { recibida: 'Recibida', lista: 'Lista', entregada: 'Entregada', anulada: 'Anulada' };
  var O = { METODOS: METODOS, NOMBRE_ESTADO: NOMBRE_ESTADO };

  function n(x) { return Number(x) || 0; }
  O.resumenItems = function (o) {
    return (o.items || []).map(function (i) { return i.nombre + ' ' + UI.cant(i.unidad, i.cant); }).join(', ');
  };
  O.atrasada = function (o) { return o.estado === 'recibida' && new Date(o.prometido) < new Date(); };
  O.chipEstado = function (o) { return h('span', { class: 'chip st-' + o.estado }, NOMBRE_ESTADO[o.estado] || o.estado); };
  O.chipPago = function (o) {
    if (o.estado === 'anulada') return null;
    if (n(o.saldo) <= 0.009) return h('span', { class: 'chip chip--ok' }, 'Pagado');
    if (n(o.pagado) > 0.009) return h('span', { class: 'chip chip--info' }, 'Abonado ' + UI.money(o.pagado) + ', falta ' + UI.money(o.saldo));
    return h('span', { class: 'chip chip--info' }, 'Por pagar ' + UI.money(o.saldo));
  };
  function textoFecha(o) {
    if (o.estado === 'recibida') return 'Entrega ' + UI.cuando(o.prometido);
    if (o.estado === 'lista') return 'Lista ' + UI.cuando(o.lista_en);
    if (o.estado === 'entregada') return 'Entregada ' + UI.cuando(o.entregada_en);
    return 'Anulada ' + UI.cuando(o.anulada_en);
  }

  /* ---------- selector de forma de pago ---------- */
  function selectorPago(id) {
    var metodo = 'Efectivo';
    var ref = h('input', { class: 'input', id: id + '_ref', type: 'text', placeholder: 'Número de comprobante (opcional)', hidden: true });
    var past = UI.pastillas(METODOS, metodo, function (v) { metodo = v; ref.hidden = v === 'Efectivo'; });
    return { el: h('div', { class: 'form' }, UI.campo('Forma de pago', past), ref), metodo: function () { return metodo; }, ref: function () { return ref.value.trim(); } };
  }

  /* ---------- acciones ---------- */
  O.cobrar = function (o, listo) {
    var monto = h('input', { class: 'input', id: 'cb_monto', type: 'text', inputmode: 'decimal', value: n(o.saldo).toFixed(2) });
    var sel = selectorPago('cb');
    var error = h('p', { class: 'error', hidden: true });
    UI.modal({
      titulo: 'Cobrar orden ' + o.numero,
      contenido: h('div', { class: 'form' }, h('p', { class: 'texto' }, 'Saldo pendiente: ', h('strong', null, UI.money(o.saldo))), UI.campo('Monto', monto), sel.el, error),
      acciones: [
        { texto: 'Cancelar', tipo: 'sec' },
        {
          texto: 'Cobrar', tipo: 'prim', icono: 'check', cierra: false, onClick: function (cerrar) {
            var v = UI.num(monto.value);
            if (!(v > 0)) { error.hidden = false; error.textContent = 'Escribe el monto.'; return false; }
            API.cobrar(o.id, v, sel.metodo(), sel.ref()).then(function () { cerrar(true); UI.aviso('Cobro registrado', 'ok'); listo(); })
              .catch(function (e) { error.hidden = false; error.textContent = e.message; });
            return false;
          }
        }
      ]
    });
  };

  O.entregar = function (o, listo) {
    var saldo = n(o.saldo);
    var sel = selectorPago('en');
    var error = h('p', { class: 'error', hidden: true });
    UI.modal({
      titulo: 'Entregar orden ' + o.numero,
      contenido: h('div', { class: 'form' },
        h('div', { class: 'aviso' }, 'Confirma con quien retira: número de orden ', h('strong', null, o.numero),
          String(o.cliente_telefono || '').replace(/\D/g, '').length >= 4 ? [' o celular terminado en ', h('strong', null, String(o.cliente_telefono).replace(/\D/g, '').slice(-4))] : null, '.'),
        saldo > 0.009 ? h('p', { class: 'texto' }, 'Antes de entregar hay que cobrar el saldo de ', h('strong', null, UI.money(saldo)), '.') : h('p', { class: 'texto' }, 'La orden está pagada. Entrega la ropa a ', h('strong', null, o.cliente_nombre), '.'),
        saldo > 0.009 ? sel.el : null, error),
      acciones: [
        { texto: 'Cancelar', tipo: 'sec' },
        {
          texto: saldo > 0.009 ? 'Cobrar y entregar' : 'Entregar', tipo: 'prim', icono: 'check', cierra: false, onClick: function (cerrar) {
            API.entregar(o.id, sel.metodo(), sel.ref()).then(function () { cerrar(true); UI.aviso('Orden ' + o.numero + ' entregada', 'ok'); listo(); })
              .catch(function (e) { error.hidden = false; error.textContent = e.message; });
            return false;
          }
        }
      ]
    });
  };

  O.anular = function (o, listo) {
    UI.pedirTexto({
      titulo: 'Anular orden ' + o.numero, etiqueta: 'Motivo', minimo: 4, ok: 'Anular orden', peligro: true, multilinea: true,
      texto: 'La orden quedará anulada y no se podrá reactivar.' + (n(o.pagado) > 0 ? ' Se registra la devolución de ' + UI.money(o.pagado) + ' al cliente.' : '')
    }).then(function (motivo) {
      if (!motivo) return;
      API.anular(o.id, motivo).then(function (dev) {
        UI.aviso(n(dev) > 0 ? 'Orden anulada. Devuelve ' + UI.money(dev) + ' al cliente.' : 'Orden anulada', 'ok');
        listo();
      }).catch(function (e) { UI.aviso(e.message, 'error'); });
    });
  };

  O.mensajeLista = function (o) {
    var c = API.cfg || {};
    var lineas = ['Hola ' + UI.primerNombre(o.cliente_nombre) + ', le saludamos de ' + (c.negocio || 'la lavandería') + '.',
      'Su ropa de la orden ' + o.numero + ' ya está lista y puede pasar a retirarla.'];
    if (n(o.saldo) <= 0.009) lineas.push('Su orden ya está pagada.');
    else if (n(o.pagado) > 0.009) lineas.push('Abonó ' + UI.money(o.pagado) + '. Al retirar paga el saldo de ' + UI.money(o.saldo) + '.');
    else lineas.push('Al retirar paga ' + UI.money(o.saldo) + '.');
    var hor = String(c.horario || 'Todos los días de 8:00 a 20:00').trim().replace(/\.$/, '');
    lineas.push('Nuestro horario de atención: ' + hor.charAt(0).toLowerCase() + hor.slice(1) + '. Gracias.');
    return lineas.join('\n');
  };
  O.avisar = function (o) {
    var texto = h('textarea', { class: 'input', id: 'wa_texto', rows: '6' });
    texto.value = O.mensajeLista(o);
    var abrir = h('a', { class: 'btn btn--prim', href: UI.enlaceWa(o.cliente_telefono, texto.value), target: '_blank', rel: 'noopener' }, 'Abrir WhatsApp');
    texto.addEventListener('input', function () { abrir.href = UI.enlaceWa(o.cliente_telefono, texto.value); });
    var m = UI.modal({
      titulo: 'Avisar a ' + o.cliente_nombre,
      contenido: h('div', { class: 'form' },
        h('p', null, 'Se enviará por WhatsApp al ', h('strong', null, o.cliente_telefono), '. Puedes corregir el mensaje antes de abrirlo.'),
        UI.campo('Mensaje', texto), h('div', { class: 'fila' }, abrir)),
      acciones: [{ texto: 'Cerrar', tipo: 'sec' }]
    });
    abrir.addEventListener('click', function () { setTimeout(function () { m.cerrar(true); }, 300); });
  };
  function botonWa(o) {
    if (!o.cliente_telefono || String(o.cliente_telefono).replace(/\D/g, '').length < 9) return UI.boton('Sin celular', { chico: true, disabled: true, titulo: 'Esta orden no tiene celular registrado' });
    return UI.boton('Avisar', { chico: true, onClick: function () { O.avisar(o); } });
  }

  /* ---------- corregir servicios ---------- */
  O.editar = function (o, listo) {
    var cuerpo = h('div', { class: 'form' }, UI.cargando());
    var error = h('p', { class: 'error', hidden: true });
    var cant = {};
    (o.items || []).forEach(function (i) { cant[i.servicio_id] = n(cant[i.servicio_id]) + n(i.cant); });
    var notas = h('textarea', { class: 'input', id: 'ed_notas', rows: '2' });
    notas.value = o.notas || '';
    var totalEl = h('p', { class: 'res-total' });
    var servicios = [];
    function total() {
      var t = 0;
      servicios.forEach(function (sv) {
        var c = n(cant[sv.id]); if (c <= 0) return;
        var b = Math.round(c * n(sv.precio) * 100) / 100, d = 0;
        if (sv.promo_lleva && sv.unidad !== 'kg') d = Math.round(Math.floor(c / sv.promo_lleva) * (sv.promo_lleva - sv.promo_paga) * n(sv.precio) * 100) / 100;
        t += b - d;
      });
      t = Math.round(t * 100) / 100;
      UI.vaciar(totalEl);
      totalEl.appendChild(h('span', null, 'Nuevo total'));
      totalEl.appendChild(h('span', { class: 'num' }, UI.money(t)));
      return t;
    }
    UI.modal({
      titulo: 'Corregir orden ' + o.numero,
      contenido: cuerpo,
      acciones: [{ texto: 'Cancelar', tipo: 'sec' }, {
        texto: 'Guardar corrección', tipo: 'prim', cierra: false, onClick: function (cerrar) {
          var items = servicios.filter(function (sv) { return n(cant[sv.id]) > 0; }).map(function (sv) { return { servicio_id: sv.id, cant: n(cant[sv.id]) }; });
          if (!items.length) { error.hidden = false; error.textContent = 'Deja al menos un servicio.'; return false; }
          API.editarOrden(o.id, { items: items, notas: notas.value }).then(function (dev) {
            cerrar(true);
            UI.aviso(n(dev) > 0 ? 'Orden corregida. Devuelve ' + UI.money(dev) + ' al cliente.' : 'Orden corregida', 'ok');
            listo();
          }).catch(function (e) { error.hidden = false; error.textContent = e.message; });
          return false;
        }
      }]
    });
    API.servicios().then(function (l) {
      servicios = l;
      UI.vaciar(cuerpo);
      cuerpo.appendChild(h('p', { class: 'suave' }, 'Total anterior ' + UI.money(o.total) + ', pagado ' + UI.money(o.pagado) + '. Si el nuevo total es menor a lo pagado, se registra la devolución.'));
      cuerpo.appendChild(h('div', { class: 'srv-lista' }, l.map(function (sv) {
        var paso = sv.unidad === 'kg' ? 0.5 : 1;
        var campo = h('input', { class: 'input input--cant', id: 'ed_' + sv.id, type: 'text', inputmode: 'decimal', 'aria-label': 'Cantidad de ' + sv.nombre, value: String(n(cant[sv.id])) });
        function poner(v) { v = Math.max(0, Math.round(v * 100) / 100); if (sv.unidad !== 'kg') v = Math.round(v); cant[sv.id] = v; campo.value = String(v); total(); }
        campo.addEventListener('input', function () { var v = UI.num(campo.value); cant[sv.id] = isFinite(v) && v > 0 ? v : 0; total(); });
        return h('div', { class: 'srv' }, h('div', { class: 'srv-info' }, h('span', { class: 'srv-nombre' }, sv.nombre), h('span', { class: 'suave' }, UI.money(sv.precio) + ' ' + UI.porUnidad(sv.unidad))),
          h('div', { class: 'stepper' },
            h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Menos ' + sv.nombre, onclick: function () { poner(n(cant[sv.id]) - paso); } }, UI.icono('minus')),
            campo,
            h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Más ' + sv.nombre, onclick: function () { poner(n(cant[sv.id]) + paso); } }, UI.icono('plus'))));
      })));
      cuerpo.appendChild(totalEl);
      cuerpo.appendChild(UI.campo('Notas', notas));
      cuerpo.appendChild(error);
      total();
    }).catch(function (e) { UI.vaciar(cuerpo); cuerpo.appendChild(h('p', { class: 'error' }, e.message)); });
  };

  /* ---------- tarjeta ---------- */
  O.tarjeta = function (o, listo) {
    var puede = !API.soloMira() && o.estado !== 'anulada';
    var acc = [];
    if (puede && o.estado === 'recibida') acc.push(UI.boton('Marcar lista', { tipo: 'prim', chico: true, icono: 'check', onClick: function (e) { UI.trabajar(e.currentTarget, API.marcarLista(o.id), 'Orden ' + o.numero + ' lista').then(listo, function () {}); } }));
    if (puede && o.estado === 'lista') acc.push(UI.boton('Entregar', { tipo: 'prim', chico: true, icono: 'check', onClick: function () { O.entregar(o, listo); } }));
    if (o.estado === 'lista') acc.push(botonWa(o));
    if (puede && o.estado === 'recibida' && n(o.saldo) > 0.009) acc.push(UI.boton('Cobrar', { chico: true, icono: 'wallet', onClick: function () { O.cobrar(o, listo); } }));
    acc.push(UI.boton('Detalle', { chico: true, onClick: function () { O.detalle(o.id, listo); } }));
    return h('article', { class: 'pedido pedido--' + o.estado },
      h('div', { class: 'pedido-cab' }, h('span', { class: 'pedido-num' }, o.numero), O.chipEstado(o)),
      h('p', { class: 'pedido-cli' }, o.cliente_nombre, o.cliente_cedula ? h('span', { class: 'suave' }, o.cliente_cedula) : null),
      h('p', { class: 'pedido-items' }, O.resumenItems(o)),
      h('div', { class: 'chips' }, O.chipPago(o), O.atrasada(o) ? h('span', { class: 'chip chip--bad' }, 'Atrasada') : null,
        o.fotos && o.fotos.length ? h('span', { class: 'chip chip--mute' }, o.fotos.length + (o.fotos.length === 1 ? ' foto' : ' fotos')) : null),
      h('p', { class: 'pedido-fecha' }, textoFecha(o), ' · Total ', h('strong', null, UI.money(o.total))),
      h('div', { class: 'pedido-acc' }, acc));
  };

  /* ---------- detalle ---------- */
  function fotos(o) {
    var caja = h('div', { class: 'fotos' });
    o.fotos.forEach(function (ruta) {
      var img = h('img', { alt: 'Foto de la ropa' });
      var b = h('button', { type: 'button', class: 'foto', 'aria-label': 'Ampliar foto', onclick: function () {
        if (img.getAttribute('src')) UI.modal({ titulo: 'Foto de la ropa', contenido: h('img', { class: 'foto-grande', src: img.src, alt: 'Foto de la ropa' }), acciones: [{ texto: 'Cerrar', tipo: 'sec' }] });
      } }, img);
      caja.appendChild(b);
      API.urlFoto(ruta).then(function (u) { img.src = u; }).catch(function () { b.replaceWith(h('span', { class: 'suave pequeno' }, 'No se pudo cargar la foto')); });
    });
    return h('section', { class: 'det' }, h('h3', { class: 'det-t' }, 'Fotos de la ropa'), caja);
  }

  O.detalle = function (id, listo) {
    var cuerpo = h('div', { class: 'detalle' }, UI.cargando());
    var m = UI.modal({ titulo: 'Orden', contenido: cuerpo, ancho: 'ancho', acciones: [{ texto: 'Cerrar', tipo: 'sec' }] });
    function recargar() { m.cerrar(true); if (listo) listo(); }
    Promise.all([API.orden(id), API.pagos(id)]).then(function (r) {
      var o = r[0], pagos = r[1];
      m.el.querySelector('.modal-titulo').textContent = 'Orden ' + o.numero;
      UI.vaciar(cuerpo);
      var acciones = [];
      if (!API.soloMira() && (o.estado === 'recibida' || o.estado === 'lista')) acciones.push(UI.boton('Corregir servicios', { onClick: function () { m.cerrar(true); O.editar(o, listo || function () {}); } }));
      if (API.cfg) acciones.push(UI.boton('Ver ticket', { icono: 'printer', onClick: function () { O.ticket(o); } }));
      if (!API.soloMira() && o.estado !== 'anulada' && (o.estado !== 'entregada' || API.esSistema())) acciones.push(UI.boton('Anular', { tipo: 'peligro', icono: 'trash', onClick: function () { m.cerrar(true); O.anular(o, listo || function () {}); } }));
      cuerpo.appendChild(h('div', { class: 'chips' }, O.chipEstado(o), O.chipPago(o), O.atrasada(o) ? h('span', { class: 'chip chip--bad' }, 'Atrasada') : null));
      cuerpo.appendChild(h('section', { class: 'det' }, h('h3', { class: 'det-t' }, 'Cliente'),
        h('p', null, h('strong', null, o.cliente_nombre)),
        h('p', { class: 'suave' }, o.cliente_cedula ? 'Cédula ' + o.cliente_cedula : 'Sin cédula', o.cliente_telefono ? '. Celular ' + o.cliente_telefono : '', o.cliente_email ? '. Correo ' + o.cliente_email : '')));
      cuerpo.appendChild(h('section', { class: 'det' }, h('h3', { class: 'det-t' }, 'Servicios'),
        h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla tabla--chica' },
          h('tbody', null, o.items.map(function (i) {
            return [h('tr', null, h('td', null, i.nombre, h('span', { class: 'suave bloque' }, UI.cant(i.unidad, i.cant) + ' a ' + UI.money(i.precio))), h('td', { class: 'der num' }, UI.money(i.bruto))),
              n(i.descuento) > 0 ? h('tr', null, h('td', { class: 'suave' }, 'Promoción ' + i.promo), h('td', { class: 'der num' }, 'Ahorro ' + UI.money(i.descuento))) : null];
          }), h('tr', { class: 'fila-total' }, h('td', null, 'Total'), h('td', { class: 'der num' }, UI.money(o.total))))))));
      cuerpo.appendChild(h('section', { class: 'det' }, h('h3', { class: 'det-t' }, 'Pagos'),
        pagos.length ? h('ul', { class: 'lista-simple' }, pagos.map(function (p) {
          return h('li', null, h('span', null, (n(p.monto) < 0 ? 'Devolución, ' : '') + p.metodo + (p.ref ? ', ' + p.ref : ''), h('span', { class: 'suave bloque' }, UI.cuando(p.fecha) + ' por ' + API.nombre(p.por))), h('strong', { class: 'num' + (n(p.monto) < 0 ? ' neg' : '') }, UI.money(p.monto)));
        })) : h('p', { class: 'suave' }, 'Sin pagos todavía.'),
        h('p', null, 'Pagado ', h('strong', null, UI.money(o.pagado)), '. Saldo ', h('strong', null, UI.money(Math.max(0, n(o.saldo)))), '.')));
      var hist = [['Recibida', o.creado, o.creado_por]];
      if (o.lista_en) hist.push(['Lista', o.lista_en, o.lista_por]);
      if (o.entregada_en) hist.push(['Entregada', o.entregada_en, o.entregada_por]);
      if (o.editada_en) hist.push(['Corregida', o.editada_en, o.editada_por]);
      if (o.anulada_en) hist.push(['Anulada', o.anulada_en, o.anulada_por]);
      hist.sort(function (a, b) { return a[1] < b[1] ? -1 : 1; });
      cuerpo.appendChild(h('section', { class: 'det' }, h('h3', { class: 'det-t' }, 'Historia'),
        h('ul', { class: 'lista-simple' }, hist.map(function (x) { return h('li', null, h('span', null, x[0]), h('span', { class: 'suave' }, UI.cuando(x[1]) + ' por ' + API.nombre(x[2]))); })),
        o.registrada_en && new Date(o.registrada_en) - new Date(o.creado) > 600000 ? h('p', { class: 'suave' }, 'Anotada en la libreta y pasada al sistema ' + UI.cuando(o.registrada_en) + '.') : null,
        o.estado === 'recibida' ? h('p', { class: 'suave' }, 'Entrega prometida ' + UI.cuando(o.prometido)) : null,
        o.anulada_motivo ? h('p', null, 'Motivo de anulación: ' + o.anulada_motivo) : null));
      if (o.fotos && o.fotos.length) cuerpo.appendChild(fotos(o));
      if (o.notas || o.folio_papel) cuerpo.appendChild(h('section', { class: 'det' }, h('h3', { class: 'det-t' }, 'Notas'), o.notas ? h('p', null, o.notas) : null, o.folio_papel ? h('p', { class: 'suave' }, 'Folio de la libreta: ' + o.folio_papel) : null));
      if (acciones.length) cuerpo.appendChild(h('div', { class: 'det-acc' }, acciones));
    }).catch(function (e) { UI.vaciar(cuerpo); cuerpo.appendChild(h('p', { class: 'error' }, e.message)); });
    return m;
  };

  /* ---------- ticket: dos copias iguales ---------- */
  function fila(a, b, clase) { return h('div', { class: 't-fila ' + (clase || '') }, h('span', null, a), h('span', null, b)); }
  function copia(o, tipo) {
    var c = API.cfg || {};
    var sal = n(o.saldo), pag = n(o.pagado);
    var estadoPago = o.estado === 'anulada' ? 'ANULADA' : sal <= 0.009 ? 'PAGADO' : pag > 0.009 ? 'ABONO ' + UI.money(pag) + ', SALDO ' + UI.money(sal) : 'POR PAGAR ' + UI.money(sal);
    return h('section', { class: 't-hoja' },
      h('h3', { class: 't-negocio' }, c.negocio || 'Lavandería'),
      h('p', { class: 't-chico t-centro' }, c.direccion || ''),
      h('p', { class: 't-chico t-centro' }, 'WhatsApp ' + (c.whatsapp || '') + '. Teléfono ' + (c.telefono || '')),
      h('div', { class: 't-linea' }),
      h('p', { class: 't-etq t-centro' }, tipo === 'cliente' ? 'COPIA DEL CLIENTE' : 'COPIA DE LA LAVANDERÍA'),
      h('p', { class: 't-num t-centro' }, o.numero),
      fila('Recibido', UI.dia(o.creado) + ' ' + UI.hora(o.creado)),
      fila('Atendió', API.nombre(o.creado_por) || o.creado_por_nombre || ''),
      fila('Cliente', o.cliente_nombre),
      o.cliente_cedula ? fila('Cédula', o.cliente_cedula) : null,
      o.cliente_telefono ? fila('Celular', o.cliente_telefono) : null,
      h('div', { class: 't-linea' }),
      (o.items || []).map(function (i) {
        return h('div', { class: 't-item' },
          fila(i.nombre, UI.money(i.bruto)),
          h('div', { class: 't-fila t-chico' }, h('span', null, UI.cant(i.unidad, i.cant) + ' a ' + UI.money(i.precio)), h('span', null, '')),
          n(i.descuento) > 0 ? h('div', { class: 't-fila t-chico' }, h('span', null, 'Promoción ' + i.promo), h('span', null, 'Ahorras ' + UI.money(i.descuento))) : null);
      }),
      h('div', { class: 't-linea' }),
      fila('TOTAL', UI.money(o.total), 't-total'),
      fila('Pagado', UI.money(pag)),
      fila('Saldo', UI.money(Math.max(0, sal))),
      h('p', { class: 't-estado t-centro' }, estadoPago),
      h('div', { class: 't-linea' }),
      h('p', { class: 't-centro' }, 'Entrega estimada'),
      h('p', { class: 't-fuerte t-centro' }, UI.dia(o.prometido) + ' ' + UI.hora(o.prometido)),
      o.notas ? h('p', { class: 't-chico' }, 'Notas: ' + o.notas) : null,
      h('div', { class: 't-linea' }),
      tipo === 'cliente' ? h('p', { class: 't-chico t-centro' }, c.pie_ticket || '') : h('p', { class: 't-firma' }, 'Retiró: ______________________'));
  }
  O.nodoTicket = function (o) {
    return h('div', { class: 'ticket' }, copia(o, 'cliente'), h('div', { class: 't-corte' }, h('span', null, 'Corta aquí. Esta copia se engrapa a la bolsa')), copia(o, 'lavanderia'));
  };
  O.imprimir = function (o) {
    var root = document.getElementById('print-root');
    UI.vaciar(root);
    root.appendChild(O.nodoTicket(o));
    document.body.classList.add('imprimiendo');
    function fin() { document.body.classList.remove('imprimiendo'); UI.vaciar(root); global.removeEventListener('afterprint', fin); }
    global.addEventListener('afterprint', fin);
    setTimeout(function () { global.print(); }, 80);
  };
  O.ticket = function (o) {
    UI.modal({
      titulo: 'Ticket ' + o.numero,
      contenido: h('div', { class: 'ticket-vista' }, O.nodoTicket(o)),
      acciones: [{ texto: 'Cerrar', tipo: 'sec' }, { texto: 'Imprimir 2 copias', tipo: 'prim', icono: 'printer', cierra: false, onClick: function () { O.imprimir(o); return false; } }]
    });
  };

  global.Orden = O;
})(window);
