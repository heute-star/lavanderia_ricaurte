/* VISTAS DE EMPLEADAS: ordenes (compartida con administracion), nueva orden y caja. */
(function (global) {
  'use strict';

  var h = UI.h;
  var V = global.Vistas = global.Vistas || {};
  function n(x) { return Number(x) || 0; }

  /* =====================================================================
     ORDENES: lista por estado con buscador. Se usa en empleadas y administracion.
     ===================================================================== */
  var estadoLista = { filtro: null, q: '', limite: 60 };
  V.ordenes = function (cont, ctx) {
    if (!estadoLista.filtro) estadoLista.filtro = API.esAdmin() ? 'todas' : 'recibida';
    if (ctx.q != null) { estadoLista.q = ctx.q; estadoLista.filtro = 'todas'; ctx.q = null; }
    var lista = h('div', { class: 'pedidos-grid' });
    var mas = h('div', { class: 'centro' });
    var buscar = h('input', { class: 'input input--buscar', id: 'ord_buscar', type: 'search', placeholder: 'Buscar por nombre, cédula o número de orden', value: estadoLista.q, autocomplete: 'off' });
    var pills = h('div', { class: 'pills', role: 'tablist', 'aria-label': 'Filtrar órdenes' });
    var FILTROS = [['recibida', 'Recibidas'], ['lista', 'Listas'], ['entregada', 'Entregadas'], ['todas', 'Todas']];
    var cuentas = {};
    function pintarPills() {
      UI.vaciar(pills);
      FILTROS.forEach(function (f) {
        var on = estadoLista.filtro === f[0];
        pills.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': String(on), class: 'pill pill--' + f[0] + (on ? ' pill--on' : ''), onclick: function () { estadoLista.filtro = f[0]; estadoLista.limite = 60; pintarPills(); cargar(); } },
          f[1], cuentas[f[0]] != null ? h('span', { class: 'pill-n' }, String(cuentas[f[0]])) : null));
      });
    }
    var pedido = 0;
    function cargar(silencioso) {
      var mio = ++pedido;
      if (!silencioso) { UI.vaciar(lista); lista.appendChild(UI.cargando()); }
      API.contarOrdenes().then(function (c) { cuentas.recibida = c.recibida; cuentas.lista = c.lista; pintarPills(); }).catch(function () {});
      API.ordenes({ estado: estadoLista.filtro, q: estadoLista.q, limite: estadoLista.limite + 1 }).then(function (l) {
        if (mio !== pedido) return;
        UI.vaciar(lista); UI.vaciar(mas);
        if (!l.length) { lista.appendChild(UI.vacio(estadoLista.q ? 'No encontré órdenes con "' + estadoLista.q + '".' : 'No hay órdenes en esta lista.', estadoLista.q ? 'Prueba con el nombre, la cédula o el número.' : '')); return; }
        l.slice(0, estadoLista.limite).forEach(function (o) { lista.appendChild(Orden.tarjeta(o, function () { cargar(true); })); });
        if (l.length > estadoLista.limite) mas.appendChild(UI.boton('Mostrar más', { onClick: function () { estadoLista.limite += 60; cargar(); } }));
      }).catch(function (e) { if (mio !== pedido) return; UI.vaciar(lista); lista.appendChild(h('p', { class: 'error' }, e.message)); });
    }
    var espera;
    buscar.addEventListener('input', function () {
      clearTimeout(espera);
      espera = setTimeout(function () { estadoLista.q = buscar.value.trim(); estadoLista.limite = 60; cargar(); }, 300);
    });
    if (!API.esAdmin()) {
      var avisoTurno = h('div', { class: 'aviso aviso--bad', hidden: true });
      cont.appendChild(avisoTurno);
      API.turno().then(function (t) {
        if (!t) return;
        var ahora = UI.horaEc(), abierto = UI.horaEc(t.abierto);
        var otroDia = UI.diaEc(t.abierto) < UI.diaEc();
        if (otroDia || (abierto < 14 && ahora >= 14.5)) {
          avisoTurno.hidden = false;
          avisoTurno.appendChild(h('span', null, otroDia ? 'Hay un turno de otro día sin cerrar. ' : 'El turno de la mañana sigue abierto. ', 'Ciérralo contando la caja en ', h('button', { type: 'button', class: 'btn-texto', onclick: function () { ctx.ir('caja'); } }, 'Caja'), '.'));
        }
      }).catch(function () {});
    }
    cont.appendChild(h('div', { class: 'cab-sec' }, h('h1', { class: 'titulo-pag' }, 'Órdenes'),
      !API.esAdmin() ? UI.boton('Nueva orden', { tipo: 'prim', icono: 'plus', onClick: function () { ctx.ir('nueva'); } }) : null));
    cont.appendChild(h('div', { class: 'busqueda' }, UI.icono('search', 18), buscar));
    cont.appendChild(pills);
    cont.appendChild(lista);
    cont.appendChild(mas);
    pintarPills();
    cargar();
    ctx.alVolver(function () { if (!document.body.classList.contains('con-modal')) cargar(true); });
  };

  /* =====================================================================
     NUEVA ORDEN
     ===================================================================== */
  function cedulaValida(c) {
    var d = String(c || '').replace(/\D/g, '');
    if (d.length === 13) { if (d.slice(10) !== '001') return false; d = d.slice(0, 10); }
    if (d.length !== 10) return false;
    var prov = parseInt(d.slice(0, 2), 10);
    if (!((prov >= 1 && prov <= 24) || prov === 30)) return false;
    if (parseInt(d.charAt(2), 10) > 5) return false;
    var s = 0;
    for (var i = 0; i < 9; i++) { var v = parseInt(d.charAt(i), 10) * (i % 2 === 0 ? 2 : 1); if (v > 9) v -= 9; s += v; }
    return (10 - (s % 10)) % 10 === parseInt(d.charAt(9), 10);
  }
  V.cedulaValida = cedulaValida;

  function vacia() { return { cedula: '', nombre: '', telefono: '', email: '', cant: {}, notas: '', folio: '', fechaLibreta: '', fotos: [], modo: 'todo', metodo: 'Efectivo', ref: '', abono: '', recibido: '' }; }
  var nueva = vacia();

  function comprimirFoto(archivo) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(archivo);
      var img = new Image();
      img.onload = function () {
        var r = Math.min(1, 1000 / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) resolve({ blob: b, url: URL.createObjectURL(b) }); else reject(new Error('No pude leer esa foto.')); }, 'image/jpeg', 0.65);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('No pude leer esa foto.')); };
      img.src = url;
    });
  }

  function calcular(servicios) {
    var lineas = [], total = 0, horas = 0;
    servicios.forEach(function (sv) {
      var c = n(nueva.cant[sv.id]);
      if (c <= 0) return;
      var bruto = Math.round(c * n(sv.precio) * 100) / 100, desc = 0;
      if (sv.promo_lleva && sv.unidad !== 'kg') desc = Math.round(Math.floor(c / sv.promo_lleva) * (sv.promo_lleva - sv.promo_paga) * n(sv.precio) * 100) / 100;
      lineas.push({ sv: sv, cant: c, bruto: bruto, desc: desc });
      total += bruto - desc;
      horas = Math.max(horas, sv.horas);
    });
    return { lineas: lineas, total: Math.round(total * 100) / 100, horas: horas };
  }

  V.nueva = function (cont, ctx) {
    cont.appendChild(UI.cargando());
    API.servicios().then(function (servicios) { UI.vaciar(cont); pintarNueva(cont, ctx, servicios); })
      .catch(function (e) { UI.vaciar(cont); cont.appendChild(h('p', { class: 'error' }, e.message)); });
  };

  function pintarNueva(cont, ctx, servicios) {
    /* cliente */
    var inCed = h('input', { class: 'input', id: 'n_ced', type: 'text', inputmode: 'numeric', maxlength: '13', autocomplete: 'off', placeholder: 'Cédula, o 0 si no tiene', value: nueva.cedula });
    var inNombre = h('input', { class: 'input', id: 'n_nombre', type: 'text', autocomplete: 'off', placeholder: 'Nombres y apellidos', value: nueva.nombre });
    var inTel = h('input', { class: 'input', id: 'n_tel', type: 'tel', inputmode: 'tel', autocomplete: 'off', placeholder: 'Por ejemplo 0991234567', value: nueva.telefono });
    var inEmail = h('input', { class: 'input', id: 'n_email', type: 'email', autocomplete: 'off', placeholder: 'Para la factura (opcional)', value: nueva.email });
    var estadoCed = h('p', { class: 'campo-ayuda', 'aria-live': 'polite' });
    var conocido = h('div', { class: 'conocido', hidden: true });
    var buscando = 0;
    function revisarCedula() {
      var d = inCed.value.replace(/\D/g, '');
      nueva.cedula = d;
      conocido.hidden = true; UI.vaciar(conocido); estadoCed.textContent = '';
      if (/^0{1,3}$/.test(d)) { estadoCed.textContent = 'Sin cédula: la orden se registra sin guardar al cliente.'; return; }
      if (d.length !== 10 && d.length !== 13) { if (d.length) estadoCed.textContent = 'Faltan números.'; return; }
      if (!cedulaValida(d)) { estadoCed.textContent = 'Esa cédula no es válida. Revísala.'; return; }
      var mio = ++buscando;
      estadoCed.textContent = 'Buscando cliente...';
      API.cliente(d).then(function (c) {
        if (mio !== buscando) return;
        if (c) {
          inNombre.value = c.nombre; inTel.value = c.telefono || ''; inEmail.value = c.email || '';
          nueva.nombre = c.nombre; nueva.telefono = inTel.value; nueva.email = inEmail.value;
          estadoCed.textContent = '';
          conocido.hidden = false;
          conocido.appendChild(h('span', { class: 'chip chip--ok' }, 'Cliente registrado'));
          conocido.appendChild(h('span', null, 'Datos cargados. Revisa que sigan al día.'));
        } else estadoCed.textContent = 'Cliente nuevo. Escribe sus datos.';
      }).catch(function (e) { if (mio === buscando) estadoCed.textContent = e.message; });
    }
    inCed.addEventListener('input', revisarCedula);
    inNombre.addEventListener('input', function () { nueva.nombre = inNombre.value; });
    inTel.addEventListener('input', function () { nueva.telefono = inTel.value; });
    inEmail.addEventListener('input', function () { nueva.email = inEmail.value; });

    /* servicios */
    var resumen = h('div', null);
    var listaSrv = h('div', { class: 'srv-lista' }, servicios.map(function (sv) {
      var paso = sv.unidad === 'kg' ? 0.5 : 1;
      var campo = h('input', { class: 'input input--cant', id: 'sv_' + sv.id, type: 'text', inputmode: 'decimal', 'aria-label': 'Cantidad de ' + sv.nombre, value: nueva.cant[sv.id] ? String(nueva.cant[sv.id]) : '0' });
      var fila;
      function poner(v) {
        v = Math.max(0, Math.round(v * 100) / 100);
        if (sv.unidad !== 'kg') v = Math.round(v);
        nueva.cant[sv.id] = v;
        campo.value = String(v);
        fila.classList.toggle('srv--on', v > 0);
        pintarResumen();
      }
      campo.addEventListener('input', function () { var v = UI.num(campo.value); nueva.cant[sv.id] = isFinite(v) && v > 0 ? v : 0; fila.classList.toggle('srv--on', nueva.cant[sv.id] > 0); pintarResumen(); });
      campo.addEventListener('change', function () { poner(n(nueva.cant[sv.id])); });
      fila = h('div', { class: 'srv' + (n(nueva.cant[sv.id]) > 0 ? ' srv--on' : '') },
        h('div', { class: 'srv-info' }, h('span', { class: 'srv-nombre' }, sv.nombre),
          h('span', { class: 'suave' }, UI.money(sv.precio) + ' ' + UI.porUnidad(sv.unidad) + '. Entrega en ' + (sv.horas >= 24 && sv.horas % 24 === 0 ? (sv.horas / 24) + (sv.horas === 24 ? ' día' : ' días') : sv.horas + ' horas')),
          sv.promo_lleva ? h('span', { class: 'chip chip--promo' }, 'Promoción ' + sv.promo_paga + 'x' + sv.promo_lleva + ': llevas ' + sv.promo_lleva + ', pagas ' + sv.promo_paga) : null),
        h('div', { class: 'stepper' },
          h('button', { type: 'button', class: 'btn-icono btn-icono--grande', 'aria-label': 'Menos ' + sv.nombre, onclick: function () { poner(n(nueva.cant[sv.id]) - paso); } }, UI.icono('minus')),
          campo,
          h('button', { type: 'button', class: 'btn-icono btn-icono--grande btn-icono--prim', 'aria-label': 'Más ' + sv.nombre, onclick: function () { poner(n(nueva.cant[sv.id]) + paso); } }, UI.icono('plus'))));
      return fila;
    }));

    /* fotos */
    var fotosEl = h('div', { class: 'fotos' });
    var inCam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, id: 'n_foto_cam' });
    var inGal = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, id: 'n_foto_gal' });
    function pintarFotos() {
      UI.vaciar(fotosEl);
      nueva.fotos.forEach(function (f, i) {
        fotosEl.appendChild(h('div', { class: 'foto' }, h('img', { src: f.url, alt: 'Foto ' + (i + 1) }),
          h('button', { type: 'button', class: 'foto-quitar', 'aria-label': 'Quitar foto ' + (i + 1), onclick: function () { nueva.fotos.splice(i, 1); pintarFotos(); } }, UI.icono('x', 14))));
      });
    }
    function agregarFotos(archivos) {
      Array.prototype.slice.call(archivos || []).forEach(function (a) {
        comprimirFoto(a).then(function (f) {
          if (nueva.fotos.length >= 4) { UI.aviso('Máximo 4 fotos por orden.', 'error'); return; }
          nueva.fotos.push(f); pintarFotos();
        }).catch(function (e) { UI.aviso(e.message, 'error'); });
      });
    }
    inCam.addEventListener('change', function () { agregarFotos(inCam.files); inCam.value = ''; });
    inGal.addEventListener('change', function () { agregarFotos(inGal.files); inGal.value = ''; });
    pintarFotos();

    var inNotas = h('textarea', { class: 'input', id: 'n_notas', rows: '2', placeholder: 'Manchas, prendas delicadas, botones sueltos' });
    inNotas.value = nueva.notas;
    inNotas.addEventListener('input', function () { nueva.notas = inNotas.value; });
    var inFolio = h('input', { class: 'input', id: 'n_folio', type: 'text', inputmode: 'numeric', value: nueva.folio, placeholder: 'Número de la hoja' });
    inFolio.addEventListener('input', function () { nueva.folio = inFolio.value; });
    var inHora = h('input', { class: 'input', id: 'n_hora_libreta', type: 'datetime-local', value: nueva.fechaLibreta, max: UI.diaEc() + 'T23:59' });
    inHora.addEventListener('input', function () { nueva.fechaLibreta = inHora.value; });
    var libreta = h('details', { class: 'libreta' },
      h('summary', null, 'Orden anotada en la libreta (sin internet)'),
      h('div', { class: 'form' },
        h('p', { class: 'campo-ayuda' }, 'Úsalo para pasar al sistema una orden que se anotó en papel. Se guarda con la fecha y hora reales de la libreta.'),
        h('div', { class: 'form form--dos' }, UI.campo('Número de la libreta', inFolio), UI.campo('Fecha y hora en la libreta', inHora))));
    if (nueva.folio || nueva.fechaLibreta) libreta.open = true;

    /* pago */
    var bloquePago = h('div', { class: 'form' });
    var crear = UI.boton('Crear orden', { tipo: 'prim', icono: 'check', onClick: crearOrden });
    crear.classList.add('btn--grande');

    var totalActual = 0, alCambiarTotal = null;
    function pintarResumen() {
      var r = calcular(servicios);
      totalActual = r.total;
      UI.vaciar(resumen);
      if (!r.lineas.length) { resumen.appendChild(h('p', { class: 'suave' }, 'Todavía no elegiste servicios.')); }
      else {
        resumen.appendChild(h('div', { class: 'res-lineas' }, r.lineas.map(function (l) {
          return [h('div', { class: 'res-linea' }, h('span', null, l.sv.nombre + ', ' + UI.cant(l.sv.unidad, l.cant)), h('span', { class: 'num' }, UI.money(l.bruto))),
            l.desc > 0 ? h('div', { class: 'res-linea res-linea--promo' }, h('span', null, 'Promoción ' + l.sv.promo_paga + 'x' + l.sv.promo_lleva), h('span', { class: 'num' }, 'Ahorro ' + UI.money(l.desc))) : null];
        })));
        var entrega = new Date(Date.now() + r.horas * 3600000);
        resumen.appendChild(h('p', { class: 'suave' }, 'Entrega estimada ' + UI.cuando(entrega.toISOString())));
      }
      resumen.appendChild(h('div', { class: 'res-total' }, h('span', null, 'Total'), h('span', { class: 'num' }, UI.money(r.total))));
      if (alCambiarTotal) alCambiarTotal();
    }
    function pintarPago() {
      UI.vaciar(bloquePago);
      alCambiarTotal = null;
      bloquePago.appendChild(UI.campo('Pago', UI.seg([{ valor: 'todo', texto: 'Pagado' }, { valor: 'abono', texto: 'Abono' }, { valor: 'despues', texto: 'Por pagar' }], nueva.modo, function (v) { nueva.modo = v; pintarPago(); }, 'Pago')));
      if (nueva.modo !== 'despues') {
        bloquePago.appendChild(UI.campo('Forma de pago', UI.pastillas(Orden.METODOS, nueva.metodo, function (v) { nueva.metodo = v; pintarPago(); })));
        if (nueva.modo === 'abono') {
          var ab = h('input', { class: 'input', id: 'n_abono', type: 'text', inputmode: 'decimal', value: nueva.abono, placeholder: '0.00' });
          ab.addEventListener('input', function () { nueva.abono = ab.value; });
          bloquePago.appendChild(UI.campo('Monto del abono', ab));
        }
        if (nueva.metodo === 'Efectivo') {
          var rec = h('input', { class: 'input', id: 'n_recibido', type: 'text', inputmode: 'decimal', value: nueva.recibido, placeholder: 'Opcional, para calcular el vuelto' });
          var vuelto = h('p', { class: 'campo-ayuda', 'aria-live': 'polite' });
          function calc() {
            var cobra = nueva.modo === 'abono' ? n(UI.num(nueva.abono)) : totalActual, dado = UI.num(rec.value);
            vuelto.textContent = isFinite(dado) && dado >= cobra && cobra > 0 ? 'Vuelto: ' + UI.money(dado - cobra) : '';
          }
          rec.addEventListener('input', function () { nueva.recibido = rec.value; calc(); });
          bloquePago.appendChild(UI.campo('Efectivo recibido', rec));
          bloquePago.appendChild(vuelto);
          alCambiarTotal = calc;
          calc();
        } else {
          var ref = h('input', { class: 'input', id: 'n_ref', type: 'text', value: nueva.ref, placeholder: 'Número de comprobante (opcional)' });
          ref.addEventListener('input', function () { nueva.ref = ref.value; });
          bloquePago.appendChild(UI.campo('Comprobante', ref));
        }
      }
      bloquePago.appendChild(crear);
    }

    function crearOrden() {
      var r = calcular(servicios);
      if (!r.lineas.length) { UI.aviso('Agrega al menos un servicio.', 'error'); return; }
      if (nueva.fechaLibreta && !nueva.folio.trim()) { UI.aviso('Escribe el número de la libreta.', 'error'); return; }
      crear.disabled = true;
      Promise.all(nueva.fotos.map(function (f) { return f.ruta ? f.ruta : API.subirFoto(f.blob).then(function (ruta) { f.ruta = ruta; return ruta; }); }))
        .then(function (rutas) {
          return API.crearOrden({
            cedula: nueva.cedula, nombre: nueva.nombre, telefono: nueva.telefono, email: nueva.email,
            items: r.lineas.map(function (l) { return { servicio_id: l.sv.id, cant: l.cant }; }),
            notas: nueva.notas, folio: nueva.folio, fotos: rutas,
            fecha_libreta: nueva.fechaLibreta ? new Date(nueva.fechaLibreta + ':00-05:00').toISOString() : null,
            pago: { modo: nueva.modo, metodo: nueva.metodo, ref: nueva.ref, monto: nueva.modo === 'abono' ? UI.num(nueva.abono) : null }
          });
        })
        .then(function (o) {
          nueva = vacia();
          return API.orden(o.id).then(function (ov) { ctx.refrescar(); exito(ov, ctx); });
        })
        .catch(function (e) { crear.disabled = false; UI.aviso(e.message, 'error'); });
    }

    var izq = h('div', { class: 'col' },
      h('section', { class: 'tarjeta' }, h('h2', { class: 'titulo-sec' }, 'Cliente'),
        h('div', { class: 'form' }, UI.campo('Cédula', inCed), estadoCed, conocido, UI.campo('Nombre completo', inNombre),
          h('div', { class: 'form form--dos' }, UI.campo('Celular', inTel), UI.campo('Correo', inEmail)))),
      h('section', { class: 'tarjeta' }, h('h2', { class: 'titulo-sec' }, 'Servicios'), listaSrv),
      h('section', { class: 'tarjeta' }, h('h2', { class: 'titulo-sec' }, 'Detalles'),
        h('div', { class: 'form' },
          h('div', { class: 'campo' }, h('span', { class: 'campo-et' }, 'Fotos de la ropa (opcional)'),
            h('div', { class: 'fila' }, UI.boton('Tomar foto', { icono: 'camera', onClick: function () { inCam.click(); } }), UI.boton('Adjuntar foto', { icono: 'image', onClick: function () { inGal.click(); } }), inCam, inGal),
            fotosEl, h('p', { class: 'campo-ayuda' }, 'Para dejar constancia de manchas o daños. Hasta 4 fotos.')),
          UI.campo('Notas', inNotas),
          libreta)));
    var der = h('div', { class: 'col col--resumen' }, h('section', { class: 'tarjeta tarjeta--resumen' }, h('h2', { class: 'titulo-sec' }, 'Resumen'), resumen, h('hr', { class: 'separador' }), bloquePago));
    cont.appendChild(h('h1', { class: 'titulo-pag' }, 'Nueva orden'));
    cont.appendChild(h('div', { class: 'nuevo' }, izq, der));
    pintarResumen();
    pintarPago();
    if (nueva.cedula) revisarCedula();
    setTimeout(function () { if (!inCed.value) inCed.focus(); }, 40);
  }

  function exito(o, ctx) {
    var pagoTxt = n(o.saldo) <= 0.009 ? 'Pagado completo.' : n(o.pagado) > 0 ? 'Abonó ' + UI.money(o.pagado) + '. Falta ' + UI.money(o.saldo) + '.' : 'Paga al retirar ' + UI.money(o.saldo) + '.';
    UI.modal({
      titulo: 'Orden creada',
      contenido: h('div', { class: 'exito' },
        h('p', { class: 'exito-num' }, o.numero),
        h('p', null, o.cliente_nombre + '. ' + Orden.resumenItems(o) + '.'),
        h('p', { class: 'exito-total' }, 'Total ' + UI.money(o.total)),
        h('p', null, pagoTxt),
        h('p', { class: 'suave' }, 'Entrega estimada ' + UI.cuando(o.prometido) + '. Imprime el ticket: una copia para el cliente y otra para engrapar a la bolsa.')),
      acciones: [
        { texto: 'Ir a órdenes', tipo: 'sec', onClick: function () { ctx.ir('ordenes'); } },
        { texto: 'Nueva orden', tipo: 'sec' },
        { texto: 'Ver ticket', tipo: 'sec', cierra: false, onClick: function () { Orden.ticket(o); return false; } },
        { texto: 'Imprimir 2 copias', tipo: 'prim', icono: 'printer', cierra: false, onClick: function () { Orden.imprimir(o); return false; } }
      ]
    });
  }

  /* =====================================================================
     CAJA: turno, gasto del servicio y cierre
     ===================================================================== */
  V.gastoServicio = function (listo) {
    var cat = h('select', { class: 'input', id: 'gs_cat' });
    var desc = h('input', { class: 'input', id: 'gs_desc', type: 'text', placeholder: 'Ejemplo: 2 galones de detergente' });
    var monto = h('input', { class: 'input', id: 'gs_monto', type: 'text', inputmode: 'decimal', placeholder: '0.00' });
    var error = h('p', { class: 'error', hidden: true });
    API.categorias().then(function (l) { l.forEach(function (c) { cat.appendChild(h('option', { value: c }, c)); }); });
    UI.modal({
      titulo: 'Gasto del servicio',
      contenido: h('div', { class: 'form' }, h('p', { class: 'texto' }, 'Registra lo que se pagó con el efectivo de la caja. Se descuenta al cerrar el turno.'),
        UI.campo('Categoría', cat), UI.campo('Descripción', desc), UI.campo('Monto', monto), error),
      acciones: [
        { texto: 'Cancelar', tipo: 'sec' },
        {
          texto: 'Registrar gasto', tipo: 'prim', icono: 'check', cierra: false, onClick: function (cerrar) {
            API.registrarGasto({ categoria: cat.value, descripcion: desc.value, monto: UI.num(monto.value) })
              .then(function () { cerrar(true); UI.aviso('Gasto registrado', 'ok'); if (listo) listo(); })
              .catch(function (e) { error.hidden = false; error.textContent = e.message; });
            return false;
          }
        }
      ]
    });
  };

  V.caja = function (cont, ctx) {
    cont.appendChild(h('div', { class: 'cab-sec' }, h('h1', { class: 'titulo-pag' }, 'Caja'),
      UI.boton('Gasto del servicio', { icono: 'wallet', onClick: function () { V.gastoServicio(ctx.refrescar); } })));
    var caja = h('div', { class: 'col' }, UI.cargando());
    cont.appendChild(caja);
    API.turno().then(function (t) {
      UI.vaciar(caja);
      if (!t) {
        caja.appendChild(h('section', { class: 'tarjeta tarjeta--formulario' }, h('h2', { class: 'titulo-sec' }, 'No hay turno abierto'),
          h('p', { class: 'texto' }, 'El turno se abre solo con la primera orden o el primer cobro. Empieza con el efectivo que se contó en el último cierre.')));
        return;
      }
      var r = t.resumen;
      var vencido = UI.diaEc(t.abierto) < UI.diaEc();
      if (vencido) caja.appendChild(h('div', { class: 'aviso aviso--bad' }, h('div', null, h('strong', null, 'Este turno es de otro día.'), ' Ciérralo contando la caja para poder seguir registrando.')));
      caja.appendChild(h('section', { class: 'tarjeta' },
        h('h2', { class: 'titulo-sec' }, 'Turno abierto ' + UI.cuando(t.abierto) + ' por ' + API.nombre(t.abierto_por)),
        h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla tabla--chica' }, h('tbody', null,
          h('tr', null, h('td', null, 'Efectivo al empezar'), h('td', { class: 'der num' }, UI.money(r.base))),
          h('tr', null, h('td', null, 'Cobrado en efectivo'), h('td', { class: 'der num' }, UI.money(r.efectivo))),
          h('tr', null, h('td', null, 'Gastos pagados con la caja'), h('td', { class: 'der num' }, (n(r.gastos_caja) > 0 ? 'menos ' : '') + UI.money(r.gastos_caja))),
          h('tr', { class: 'fila-total' }, h('td', null, 'Debe haber en la caja'), h('td', { class: 'der num' }, UI.money(r.esperado)))))),
        h('p', { class: 'suave' }, 'Por transferencia ' + UI.money(r.transferencia) + ' y por Deuna ' + UI.money(r.deuna) + '. Esto no entra a la caja; se revisa en el banco. Órdenes del turno: ' + r.ordenes + '.')));

      var contado = h('input', { class: 'input', id: 'ca_contado', type: 'text', inputmode: 'decimal', placeholder: '0.00' });
      var nota = h('textarea', { class: 'input', id: 'ca_nota', rows: '2', placeholder: 'Solo si no cuadra: explica la diferencia' });
      var dif = h('p', { class: 'dif', 'aria-live': 'polite' });
      var deja = h('input', { class: 'input', id: 'ca_deja', type: 'text', inputmode: 'decimal', value: '20.00' });
      var retiro = h('p', { class: 'campo-ayuda', 'aria-live': 'polite' });
      function calcRetiro() {
        var v = UI.num(contado.value), d = UI.num(deja.value);
        retiro.textContent = isFinite(v) && isFinite(d) && d <= v ? 'Se entrega a Fernando: ' + UI.money(v - d) : '';
      }
      deja.addEventListener('input', calcRetiro);
      contado.addEventListener('input', function () {
        calcRetiro();
        var v = UI.num(contado.value);
        if (!isFinite(v)) { dif.textContent = ''; return; }
        var d = Math.round((v - n(r.esperado)) * 100) / 100;
        dif.className = 'dif ' + (Math.abs(d) < 0.01 ? 'dif--ok' : 'dif--mal');
        dif.textContent = Math.abs(d) < 0.01 ? 'La caja cuadra.' : (d < 0 ? 'Faltan ' : 'Sobran ') + UI.money(d);
      });
      var boton = UI.boton('Cerrar turno', { tipo: 'prim', icono: 'lock', onClick: function () {
        var v = UI.num(contado.value);
        if (!isFinite(v)) { UI.aviso('Escribe cuánto efectivo contaste.', 'error'); return; }
        var d = UI.num(deja.value);
        if (!isFinite(d)) d = Math.min(20, v);
        UI.trabajar(boton, API.cerrarTurno(v, nota.value, Math.min(d, v))).then(function (res) {
          UI.modal({
            titulo: 'Turno cerrado',
            contenido: h('div', { class: 'exito' }, h('p', { class: 'exito-total' }, Math.abs(n(res.diferencia)) < 0.01 ? 'La caja cuadró.' : (n(res.diferencia) < 0 ? 'Faltaron ' : 'Sobraron ') + UI.money(res.diferencia)),
              h('p', null, 'Contado ' + UI.money(res.contado) + ' de ' + UI.money(res.esperado) + ' esperados.'), h('p', null, 'Se entrega a Fernando ' + UI.money(res.retiro) + '.'), h('p', { class: 'suave' }, 'El siguiente turno empieza con ' + UI.money(res.deja) + ' en la caja.')),
            acciones: [{ texto: 'Salir del sistema', tipo: 'prim' }],
            alCerrar: function () { ctx.salir(); }
          });
        }, function () {});
      } });
      caja.appendChild(h('section', { class: 'tarjeta tarjeta--formulario' }, h('h2', { class: 'titulo-sec' }, 'Cerrar turno'),
        h('div', { class: 'form' }, h('p', { class: 'texto' }, 'Cuenta todo el efectivo de la caja y escribe el total.'), UI.campo('Efectivo contado', contado), dif, UI.campo('Se deja en la caja para el siguiente turno', deja), retiro, UI.campo('Nota', nota), boton)));
    }).catch(function (e) { UI.vaciar(caja); caja.appendChild(h('p', { class: 'error' }, e.message)); });
  };
})(window);
