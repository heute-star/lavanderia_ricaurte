/* VISTAS DE ADMINISTRACION: tablero, gastos, cierres de caja y ajustes del sistema (solo Belen). */
(function (global) {
  'use strict';

  var h = UI.h;
  var V = global.Vistas = global.Vistas || {};
  var SVG = 'http://www.w3.org/2000/svg';
  function n(x) { return Number(x) || 0; }
  function tarjeta(titulo, hijos, extra) { return h('section', { class: 'tarjeta' + (extra ? ' ' + extra : '') }, titulo ? h('h2', { class: 'titulo-sec' }, titulo) : null, hijos); }
  function kpi(et, val, sub, tono) {
    return h('div', { class: 'kpi' + (tono ? ' kpi--' + tono : '') }, h('span', { class: 'kpi-et' }, et), h('strong', { class: 'kpi-val num' }, val), sub ? h('span', { class: 'kpi-sub' }, sub) : null);
  }

  /* ---------- fechas en texto AAAA-MM-DD ---------- */
  function aFecha(k) { var p = k.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function aTexto(d) { return d.toISOString().slice(0, 10); }
  function mas(k, dias) { var d = aFecha(k); d.setUTCDate(d.getUTCDate() + dias); return aTexto(d); }
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function etDia(k) { var d = aFecha(k); return DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MESES[d.getUTCMonth()].slice(0, 3); }

  function periodo(tipo, desplazar) {
    var hoy = UI.diaEc(), d = aFecha(hoy), desde, hasta, nombre;
    if (tipo === 'dia') {
      desde = hasta = mas(hoy, desplazar);
      nombre = desplazar === 0 ? 'Hoy' : desplazar === -1 ? 'Ayer' : cap(etDia(desde));
    } else if (tipo === 'semana') {
      var lunes = mas(hoy, -((d.getUTCDay() + 6) % 7) + 7 * desplazar);
      desde = lunes; hasta = mas(lunes, 6);
      nombre = desplazar === 0 ? 'Esta semana' : 'Semana del ' + aFecha(desde).getUTCDate() + ' ' + MESES[aFecha(desde).getUTCMonth()].slice(0, 3) + ' al ' + aFecha(hasta).getUTCDate() + ' ' + MESES[aFecha(hasta).getUTCMonth()].slice(0, 3);
    } else if (tipo === 'mes') {
      var m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + desplazar, 1));
      desde = aTexto(m); hasta = aTexto(new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)));
      nombre = cap(MESES[m.getUTCMonth()]) + ' ' + m.getUTCFullYear();
    } else {
      var a = d.getUTCFullYear() + desplazar;
      desde = a + '-01-01'; hasta = a + '-12-31'; nombre = 'Año ' + a;
    }
    return { desde: desde, hasta: hasta, nombre: nombre };
  }

  function grafico(barras) {
    var W = 680, H = 230, m = { l: 46, r: 8, t: 22, b: 34 };
    var max = Math.max(1, Math.max.apply(null, barras.map(function (b) { return b.v; })));
    var e = Math.pow(10, Math.floor(Math.log10(max))), f = max / e;
    var tope = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
    var iw = W - m.l - m.r, ih = H - m.t - m.b, bw = iw / barras.length;
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'grafico'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Cobrado por período');
    function el(tag, at, txt) { var x = document.createElementNS(SVG, tag); Object.keys(at).forEach(function (k) { x.setAttribute(k, at[k]); }); if (txt != null) x.textContent = txt; return x; }
    var y = function (v) { return m.t + ih - (v / tope) * ih; };
    [0, tope / 2, tope].forEach(function (t) {
      svg.appendChild(el('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: 'g-linea' }));
      svg.appendChild(el('text', { x: m.l - 6, y: y(t) + 4, class: 'g-txt', 'text-anchor': 'end' }, '$' + (Number.isInteger(t) ? t : t.toFixed(1))));
    });
    var cada = barras.length > 16 ? Math.ceil(barras.length / 10) : 1;
    var imax = 0; barras.forEach(function (b, i) { if (b.v > barras[imax].v) imax = i; });
    barras.forEach(function (b, i) {
      var x = m.l + i * bw + bw * 0.15, w = bw * 0.7, alto = (b.v / tope) * ih;
      var g = el('g', {}); g.appendChild(el('title', {}, b.titulo + ': ' + UI.money(b.v)));
      g.appendChild(el('rect', { x: x, y: y(b.v), width: w, height: Math.max(alto, b.v > 0 ? 2 : 0), rx: 3, class: 'g-barra' + (b.marca ? ' g-barra--hoy' : '') }));
      svg.appendChild(g);
      if (i === imax && b.v > 0) svg.appendChild(el('text', { x: x + w / 2, y: y(b.v) - 6, class: 'g-txt g-txt--val', 'text-anchor': 'middle' }, '$' + Math.round(b.v)));
      if (i % cada === 0 || b.marca) svg.appendChild(el('text', { x: x + w / 2, y: H - 12, class: 'g-txt' + (b.marca ? ' g-txt--hoy' : ''), 'text-anchor': 'middle' }, b.et));
    });
    return svg;
  }
  function barrasH(pares, vacio) {
    var d = pares.filter(function (p) { return Math.abs(p.v) > 0.009; }).sort(function (a, b) { return b.v - a.v; });
    if (!d.length) return h('p', { class: 'suave' }, vacio);
    var max = Math.max.apply(null, d.map(function (p) { return p.v; })), tot = d.reduce(function (a, p) { return a + p.v; }, 0);
    return h('ul', { class: 'hbar' }, d.map(function (p) {
      return h('li', null, h('div', { class: 'hbar-et' }, h('span', null, p.et), h('span', { class: 'num' }, UI.money(p.v) + (tot > 0 ? ' (' + Math.round(p.v / tot * 100) + '%)' : ''))),
        h('div', { class: 'hbar-pista' }, h('div', { class: 'hbar-rel', style: { width: Math.max(3, p.v / max * 100) + '%' } })));
    }));
  }

  function verOrdenes(titulo, filtro) {
    var cuerpo = h('div', { class: 'pedidos-grid pedidos-grid--modal' }, UI.cargando());
    UI.modal({ titulo: titulo, contenido: cuerpo, ancho: 'ancho', acciones: [{ texto: 'Cerrar', tipo: 'sec' }] });
    API.ordenes(filtro).then(function (l) {
      UI.vaciar(cuerpo);
      if (!l.length) cuerpo.appendChild(UI.vacio('No hay órdenes.'));
      l.forEach(function (o) { cuerpo.appendChild(Orden.tarjeta(o, function () {})); });
    }).catch(function (e) { UI.vaciar(cuerpo); cuerpo.appendChild(h('p', { class: 'error' }, e.message)); });
  }

  /* =====================================================================
     TABLERO
     ===================================================================== */
  var tab = { tipo: 'dia', desp: 0 };
  V.tablero = function (cont, ctx) {
    var p = periodo(tab.tipo, tab.desp);
    var buscar = h('input', { class: 'input input--buscar', id: 'tb_buscar', type: 'search', placeholder: 'Buscar orden por nombre, cédula o número', autocomplete: 'off' });
    var form = h('form', { class: 'busqueda', onsubmit: function (e) { e.preventDefault(); if (buscar.value.trim()) ctx.ir('ordenes', { q: buscar.value.trim() }); } }, UI.icono('search', 18), buscar, h('button', { type: 'submit', class: 'btn btn--prim' }, 'Buscar'));
    cont.appendChild(h('h1', { class: 'titulo-pag' }, 'Tablero'));
    cont.appendChild(form);
    cont.appendChild(h('div', { class: 'cab-sec' },
      UI.seg([{ valor: 'dia', texto: 'Día' }, { valor: 'semana', texto: 'Semana' }, { valor: 'mes', texto: 'Mes' }, { valor: 'anio', texto: 'Año' }], tab.tipo, function (v) { tab.tipo = v; tab.desp = 0; ctx.refrescar(); }, 'Período'),
      h('div', { class: 'periodo' },
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Período anterior', onclick: function () { tab.desp -= 1; ctx.refrescar(); } }, h('span', { class: 'flecha' }, '‹')),
        h('strong', { class: 'periodo-nombre' }, p.nombre),
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Período siguiente', disabled: tab.desp >= 0, onclick: function () { tab.desp += 1; ctx.refrescar(); } }, h('span', { class: 'flecha' }, '›')))));
    var cuerpo = h('div', { class: 'contenido' }, UI.cargando());
    cont.appendChild(cuerpo);
    var ant = periodo(tab.tipo, tab.desp - 1);
    var NOMBRE_ANT = { dia: 'el día anterior', semana: 'la semana anterior', mes: 'el mes anterior', anio: 'el año anterior' };
    Promise.all([API.resumen(p.desde, p.hasta), API.resumen(ant.desde, ant.hasta)]).then(function (rr) {
      var r = rr[0], ra = rr[1];
      UI.vaciar(cuerpo);
      function comparar(a, b) {
        if (!(b > 0)) return 'Sin datos ' + { dia: 'del día anterior', semana: 'de la semana anterior', mes: 'del mes anterior', anio: 'del año anterior' }[tab.tipo];
        var pct = Math.round((a - b) / b * 100);
        return pct === 0 ? 'Igual que ' + NOMBRE_ANT[tab.tipo] : Math.abs(pct) + '% ' + (pct > 0 ? 'más' : 'menos') + ' que ' + NOMBRE_ANT[tab.tipo];
      }
      var util = n(r.cobrado) - n(r.gastos);
      var largo = tab.tipo === 'mes' || tab.tipo === 'anio';
      var pctSin = r.ordenes > 0 ? Math.round(r.sin_cedula / r.ordenes * 100) : 0;
      cuerpo.appendChild(h('div', { class: 'kpis kpis--tres' },
        kpi('Cobrado', UI.money(r.cobrado), comparar(n(r.cobrado), n(ra.cobrado))),
        largo ? kpi('Gastos', UI.money(r.gastos), 'Registrados en el período') : kpi('Órdenes recibidas', String(r.ordenes), comparar(n(r.ordenes), n(ra.ordenes))),
        largo ? kpi(util < 0 ? 'Pérdida' : 'Utilidad', UI.money(util), 'Cobrado menos gastos', util < 0 ? 'mal' : 'ok')
          : kpi('Sin cédula', pctSin + '%', r.sin_cedula + ' de ' + r.ordenes + ' órdenes', pctSin > 30 ? 'mal' : null)));
      if (!largo) cuerpo.appendChild(h('p', { class: 'suave pequeno' }, 'La utilidad se ve en Mes y Año, porque gastos como el arriendo o los sueldos se pagan una vez al mes.'));
      var cfg = API.cfg || { dias_sin_retirar: 7 };
      cuerpo.appendChild(h('div', { class: 'atenciones' },
        h('button', { type: 'button', class: 'atencion atencion--info', onclick: function () { verOrdenes('Por cobrar', { porCobrar: true, limite: 100 }); } },
          h('span', { class: 'atencion-et' }, 'Por cobrar'), h('strong', { class: 'atencion-val num' }, UI.money(r.por_cobrar)), h('span', { class: 'atencion-sub' }, r.por_cobrar_n + (r.por_cobrar_n === 1 ? ' orden sin pagar completa' : ' órdenes sin pagar completas'))),
        h('button', { type: 'button', class: 'atencion atencion--aviso', onclick: function () { verOrdenes('Ropa lista sin retirar', { sinRetirar: cfg.dias_sin_retirar, limite: 100 }); } },
          h('span', { class: 'atencion-et' }, 'Ropa lista sin retirar'), h('strong', { class: 'atencion-val num' }, String(r.sin_retirar_n)), h('span', { class: 'atencion-sub' }, 'Hace más de ' + cfg.dias_sin_retirar + ' días'))));
      if (tab.tipo !== 'dia') {
        var mapa = {}; (r.serie || []).forEach(function (s) { mapa[s.k] = n(s.v); });
        var barras = [], hoy = UI.diaEc();
        if (tab.tipo === 'anio') {
          var anio = p.desde.slice(0, 4);
          for (var i = 0; i < 12; i++) { var k = anio + '-' + String(i + 1).padStart(2, '0'); barras.push({ v: mapa[k] || 0, et: MESES[i].slice(0, 3), titulo: cap(MESES[i]), marca: k === hoy.slice(0, 7) }); }
        } else {
          for (var dk = p.desde; dk <= p.hasta; dk = mas(dk, 1)) { var dd = aFecha(dk); barras.push({ v: mapa[dk] || 0, et: tab.tipo === 'semana' ? DIAS[dd.getUTCDay()] : String(dd.getUTCDate()), titulo: etDia(dk), marca: dk === hoy }); }
        }
        cuerpo.appendChild(tarjeta('Cobrado por ' + (tab.tipo === 'anio' ? 'mes' : 'día'), grafico(barras)));
      }
      if ((r.por_empleada || []).length) cuerpo.appendChild(tarjeta('Por persona', h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', null, 'Nombre'), h('th', { class: 'der' }, 'Órdenes recibidas'), h('th', { class: 'der' }, 'Cobrado'))),
        h('tbody', null, r.por_empleada.map(function (e) { return h('tr', null, h('td', null, e.nombre), h('td', { class: 'der num' }, String(e.ordenes)), h('td', { class: 'der num' }, UI.money(e.cobrado))); }))))));
      cuerpo.appendChild(h('div', { class: 'dos-col' },
        tarjeta('Cómo pagan los clientes', barrasH(Object.keys(r.por_metodo || {}).map(function (k) { return { et: k, v: n(r.por_metodo[k]) }; }), 'Sin cobros en este período.')),
        tarjeta('En qué se gastó', barrasH(Object.keys(r.por_categoria || {}).map(function (k) { return { et: k, v: n(r.por_categoria[k]) }; }), 'Sin gastos en este período.'))));
    }).catch(function (e) { UI.vaciar(cuerpo); cuerpo.appendChild(h('p', { class: 'error' }, e.message)); });
  };

  /* =====================================================================
     GASTOS
     ===================================================================== */
  var mesGastos = 0;
  V.gastos = function (cont, ctx) {
    var p = periodo('mes', mesGastos);
    var cat = h('select', { class: 'input', id: 'g_cat' });
    var desc = h('input', { class: 'input', id: 'g_desc', type: 'text', placeholder: 'Ejemplo: planilla de luz de noviembre' });
    var monto = h('input', { class: 'input', id: 'g_monto', type: 'text', inputmode: 'decimal', placeholder: '0.00' });
    var fecha = h('input', { class: 'input', id: 'g_fecha', type: 'date', value: UI.diaEc(), max: UI.diaEc() });
    var metodo = h('select', { class: 'input', id: 'g_metodo' }, Orden.METODOS.map(function (m) { return h('option', { value: m }, m); }));
    metodo.value = 'Transferencia';
    var error = h('p', { class: 'error', hidden: true });
    API.categorias().then(function (l) { l.forEach(function (c) { cat.appendChild(h('option', { value: c }, c)); }); });
    var guardar = UI.boton('Guardar gasto', { tipo: 'prim', icono: 'check', onClick: function () {
      error.hidden = true;
      UI.trabajar(guardar, API.registrarGasto({ categoria: cat.value, descripcion: desc.value, monto: UI.num(monto.value), metodo: metodo.value, fecha: fecha.value }), 'Gasto registrado')
        .then(function () { ctx.refrescar(); }, function (e) { error.hidden = false; error.textContent = e.message; });
    } });
    cont.appendChild(h('h1', { class: 'titulo-pag' }, 'Gastos'));
    cont.appendChild(tarjeta('Registrar un gasto', h('div', { class: 'form' },
      h('div', { class: 'form form--dos' }, UI.campo('Categoría', cat), UI.campo('Fecha', fecha)),
      UI.campo('Descripción', desc),
      h('div', { class: 'form form--dos' }, UI.campo('Monto', monto), UI.campo('Forma de pago', metodo)), error, guardar), 'tarjeta--formulario'));
    var lista = h('div', null, UI.cargando());
    cont.appendChild(tarjeta(null, h('div', { class: 'col' },
      h('div', { class: 'periodo' },
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Mes anterior', onclick: function () { mesGastos -= 1; ctx.refrescar(); } }, h('span', { class: 'flecha' }, '‹')),
        h('strong', { class: 'periodo-nombre' }, 'Gastos de ' + p.nombre.toLowerCase()),
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Mes siguiente', disabled: mesGastos >= 0, onclick: function () { mesGastos += 1; ctx.refrescar(); } }, h('span', { class: 'flecha' }, '›'))),
      lista)));
    API.gastos(p.desde, p.hasta).then(function (l) {
      UI.vaciar(lista);
      if (!l.length) { lista.appendChild(UI.vacio('No hay gastos en este mes.')); return; }
      var tot = l.reduce(function (a, g) { return a + n(g.monto); }, 0);
      lista.appendChild(h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', null, 'Fecha'), h('th', null, 'Categoría'), h('th', null, 'Descripción'), h('th', null, 'Registró'), h('th', { class: 'der' }, 'Monto'))),
        h('tbody', null, l.map(function (g) {
          return h('tr', null, h('td', null, UI.diaCorto(g.fecha + 'T12:00:00Z')), h('td', null, g.categoria), h('td', null, g.descripcion, g.de_caja ? h('span', { class: 'chip chip--info' }, 'De la caja') : null), h('td', null, API.nombre(g.por)), h('td', { class: 'der num' }, UI.money(g.monto)));
        }), h('tr', { class: 'fila-total' }, h('td', { colspan: '4' }, 'Total'), h('td', { class: 'der num' }, UI.money(tot)))))));
    }).catch(function (e) { UI.vaciar(lista); lista.appendChild(h('p', { class: 'error' }, e.message)); });
  };

  /* =====================================================================
     CIERRES DE CAJA
     ===================================================================== */
  V.cierres = function (cont) {
    cont.appendChild(h('div', null, h('h1', { class: 'titulo-pag' }, 'Cierres de caja'), h('p', { class: 'suave' }, 'Lo que debía haber en la caja, lo que se contó y la diferencia.')));
    var caja = tarjeta(null, UI.cargando());
    cont.appendChild(caja);
    API.turnos(60).then(function (l) {
      UI.vaciar(caja);
      if (!l.length) { caja.appendChild(UI.vacio('Todavía no hay turnos.')); return; }
      caja.appendChild(h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', null, 'Turno'), h('th', null, 'Abrió y cerró'), h('th', { class: 'der' }, 'Esperado'), h('th', { class: 'der' }, 'Contado'), h('th', { class: 'der' }, 'Retirado'), h('th', null, 'Resultado'), h('th', null, 'Nota'))),
        h('tbody', null, l.map(function (t) {
          var c = t.cerrado != null;
          return h('tr', null,
            h('td', null, UI.dia(t.abierto) + ' ' + UI.hora(t.abierto)),
            h('td', null, API.nombre(t.abierto_por) + (c ? ' y ' + API.nombre(t.cerrado_por) : '')),
            h('td', { class: 'der num' }, c ? UI.money(t.esperado) : ''),
            h('td', { class: 'der num' }, c ? UI.money(t.contado) : ''),
            h('td', { class: 'der num' }, c && t.deja != null ? UI.money(n(t.contado) - n(t.deja)) : ''),
            h('td', null, !c ? h('span', { class: 'chip chip--info' }, 'Abierto') : Math.abs(n(t.diferencia)) < 0.01 ? h('span', { class: 'chip chip--ok' }, 'Cuadra') : h('span', { class: 'chip ' + (n(t.diferencia) < 0 ? 'chip--bad' : 'chip--warn') }, (n(t.diferencia) < 0 ? 'Faltan ' : 'Sobran ') + UI.money(t.diferencia))),
            h('td', { class: 'nota-celda' }, t.nota || ''));
        })))));
    }).catch(function (e) { UI.vaciar(caja); caja.appendChild(h('p', { class: 'error' }, e.message)); });
  };

  /* =====================================================================
     AJUSTES (solo Belen)
     ===================================================================== */
  var subAj = 'usuarios';
  V.ajustes = function (cont, ctx) {
    cont.appendChild(h('div', { class: 'cab-sec' }, h('h1', { class: 'titulo-pag' }, 'Ajustes'),
      UI.seg([{ valor: 'usuarios', texto: 'Usuarios' }, { valor: 'servicios', texto: 'Servicios y precios' }, { valor: 'negocio', texto: 'Negocio' }, { valor: 'respaldo', texto: 'Respaldo' }], subAj, function (v) { subAj = v; ctx.refrescar(); }, 'Ajustes')));
    var caja = h('div', { class: 'contenido' });
    cont.appendChild(caja);
    if (subAj === 'servicios') servicios(caja, ctx);
    else if (subAj === 'negocio') negocio(caja, ctx);
    else if (subAj === 'respaldo') respaldo(caja);
    else usuarios(caja, ctx);
  };

  function rolTexto(p) { return p.sistema ? 'Administrador del sistema' : p.rol === 'admin' ? 'Administrador' : 'Empleada'; }
  function usuarios(caja, ctx) {
    caja.appendChild(h('div', { class: 'cab-sec' }, h('p', { class: 'suave' }, 'Cada persona entra con su usuario y contraseña. Lo que hace queda registrado con su nombre.'),
      UI.boton('Agregar usuario', { tipo: 'prim', icono: 'plus', onClick: function () { dialogoUsuario(null, ctx); } })));
    var t = tarjeta(null, UI.cargando());
    caja.appendChild(t);
    API.perfiles().then(function (l) {
      UI.vaciar(t);
      t.appendChild(h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', null, 'Nombre'), h('th', null, 'Usuario'), h('th', null, 'Tipo'), h('th', null, 'Estado'), h('th', null, ''))),
        h('tbody', null, l.map(function (p) {
          return h('tr', { class: p.activo ? '' : 'fila-apagada' },
            h('td', null, h('strong', null, p.nombre)), h('td', null, p.usuario), h('td', null, rolTexto(p)),
            h('td', null, h('span', { class: 'chip ' + (p.activo ? 'chip--ok' : 'chip--mute') }, p.activo ? 'Activo' : 'Sin acceso')),
            h('td', { class: 'acciones-fila' },
              UI.boton('Editar', { chico: true, icono: 'edit', onClick: function () { dialogoUsuario(p, ctx); } }),
              UI.boton('Contraseña', { chico: true, icono: 'key', onClick: function () { dialogoClaveDe(p); } })));
        })))));
    }).catch(function (e) { UI.vaciar(t); t.appendChild(h('p', { class: 'error' }, e.message)); });
  }
  function dialogoUsuario(p, ctx) {
    var nuevo = !p;
    var usuario = h('input', { class: 'input', id: 'us_usuario', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Ejemplo: ana', value: p ? p.usuario : '', disabled: !nuevo });
    var nombre = h('input', { class: 'input', id: 'us_nombre', type: 'text', value: p ? p.nombre : '', placeholder: 'Nombre y apellido' });
    var rol = h('select', { class: 'input', id: 'us_rol', disabled: p && p.sistema }, h('option', { value: 'empleada' }, 'Empleada'), h('option', { value: 'admin' }, 'Administrador (solo mira y controla)'));
    rol.value = p ? p.rol : 'empleada';
    var clave = h('input', { class: 'input', id: 'us_clave', type: 'text', autocomplete: 'off', placeholder: 'Al menos 6 caracteres' });
    var activo = h('input', { type: 'checkbox', id: 'us_activo', checked: p ? p.activo : true, disabled: p && p.sistema });
    var error = h('p', { class: 'error', hidden: true });
    UI.modal({
      titulo: nuevo ? 'Agregar usuario' : 'Editar ' + p.nombre,
      contenido: h('div', { class: 'form' },
        UI.campo('Usuario para entrar', usuario, nuevo ? 'Solo letras minúsculas y números, sin espacios ni tildes.' : 'El usuario no se puede cambiar.'),
        UI.campo('Nombre', nombre), UI.campo('Tipo de cuenta', rol),
        nuevo ? UI.campo('Contraseña', clave, 'Entrégasela a la persona. Ella puede cambiarla después desde el botón de la llave.') : null,
        !nuevo ? h('label', { class: 'check', for: 'us_activo' }, activo, h('span', null, 'Puede entrar al sistema')) : null, error),
      acciones: [
        { texto: 'Cancelar', tipo: 'sec' },
        {
          texto: nuevo ? 'Crear usuario' : 'Guardar', tipo: 'prim', icono: 'check', cierra: false, onClick: function (cerrar) {
            error.hidden = true;
            var pr = nuevo ? API.crearUsuario(usuario.value.trim().toLowerCase(), nombre.value.trim(), rol.value, clave.value) : API.configurarUsuario(p.id, nombre.value.trim(), rol.value, activo.checked);
            pr.then(function () { cerrar(true); UI.aviso(nuevo ? 'Usuario creado' : 'Cambios guardados', 'ok'); API.cargarNombres(); ctx.refrescar(); })
              .catch(function (e) { error.hidden = false; error.textContent = e.message; });
            return false;
          }
        }
      ]
    });
  }
  function dialogoClaveDe(p) {
    var clave = h('input', { class: 'input', id: 'uc_clave', type: 'text', autocomplete: 'off', placeholder: 'Al menos 6 caracteres' });
    var error = h('p', { class: 'error', hidden: true });
    UI.modal({
      titulo: 'Nueva contraseña para ' + p.nombre,
      contenido: h('div', { class: 'form' }, UI.campo('Contraseña nueva', clave, 'Úsalo si la persona olvidó su contraseña.'), error),
      acciones: [{ texto: 'Cancelar', tipo: 'sec' }, {
        texto: 'Guardar', tipo: 'prim', cierra: false, onClick: function (cerrar) {
          API.cambiarClaveUsuario(p.id, clave.value).then(function () { cerrar(true); UI.aviso('Contraseña cambiada', 'ok'); }).catch(function (e) { error.hidden = false; error.textContent = e.message; });
          return false;
        }
      }]
    });
  }

  function servicios(caja, ctx) {
    caja.appendChild(h('div', { class: 'cab-sec' }, h('p', { class: 'suave' }, 'Cambiar un precio no modifica las órdenes ya registradas. Un servicio desactivado deja de aparecer en Nueva orden.'),
      UI.boton('Nuevo servicio', { tipo: 'prim', icono: 'plus', onClick: function () { dialogoServicio(null, ctx); } })));
    var t = tarjeta(null, UI.cargando());
    caja.appendChild(t);
    API.servicios(true).then(function (l) {
      UI.vaciar(t);
      t.appendChild(h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', null, 'Servicio'), h('th', null, 'Cobro'), h('th', { class: 'der' }, 'Precio'), h('th', { class: 'der' }, 'Entrega'), h('th', null, 'Promoción'), h('th', null, 'Estado'), h('th', null, ''))),
        h('tbody', null, l.map(function (sv) {
          return h('tr', { class: sv.activo ? '' : 'fila-apagada' },
            h('td', null, h('strong', null, sv.nombre)), h('td', null, UI.porUnidad(sv.unidad)), h('td', { class: 'der num' }, UI.money(sv.precio)), h('td', { class: 'der' }, sv.horas + ' h'),
            h('td', null, sv.promo_lleva ? h('span', { class: 'chip chip--promo' }, sv.promo_paga + 'x' + sv.promo_lleva) : h('span', { class: 'suave' }, 'Sin promoción')),
            h('td', null, h('span', { class: 'chip ' + (sv.activo ? 'chip--ok' : 'chip--mute') }, sv.activo ? 'Activo' : 'Desactivado')),
            h('td', { class: 'der' }, UI.boton('Editar', { chico: true, icono: 'edit', onClick: function () { dialogoServicio(sv, ctx); } })));
        })))));
    }).catch(function (e) { UI.vaciar(t); t.appendChild(h('p', { class: 'error' }, e.message)); });
  }
  function dialogoServicio(sv, ctx) {
    var nuevo = !sv;
    sv = sv || { nombre: '', unidad: 'kg', precio: 0, horas: 24, activo: true, promo_lleva: null, promo_paga: null, orden: 99 };
    var nombre = h('input', { class: 'input', id: 'sv_n', type: 'text', value: sv.nombre, placeholder: 'Ejemplo: Planchado' });
    var unidad = h('select', { class: 'input', id: 'sv_u' }, h('option', { value: 'kg' }, 'Por kilo'), h('option', { value: 'prenda' }, 'Por prenda'), h('option', { value: 'unidad' }, 'Por unidad'));
    unidad.value = sv.unidad;
    var precio = h('input', { class: 'input', id: 'sv_p', type: 'text', inputmode: 'decimal', value: nuevo ? '' : n(sv.precio).toFixed(2) });
    var horas = h('input', { class: 'input', id: 'sv_h', type: 'text', inputmode: 'numeric', value: String(sv.horas) });
    var tienePromo = h('input', { type: 'checkbox', id: 'sv_tp', checked: !!sv.promo_lleva });
    var lleva = h('input', { class: 'input', id: 'sv_ll', type: 'text', inputmode: 'numeric', value: String(sv.promo_lleva || 3) });
    var paga = h('input', { class: 'input', id: 'sv_pg', type: 'text', inputmode: 'numeric', value: String(sv.promo_paga || 2) });
    var bloque = h('div', { class: 'form form--dos', hidden: !sv.promo_lleva }, UI.campo('El cliente lleva', lleva), UI.campo('Paga solo', paga));
    tienePromo.addEventListener('change', function () { bloque.hidden = !tienePromo.checked; });
    var activo = h('input', { type: 'checkbox', id: 'sv_a', checked: sv.activo });
    var error = h('p', { class: 'error', hidden: true });
    UI.modal({
      titulo: nuevo ? 'Nuevo servicio' : 'Editar ' + sv.nombre,
      contenido: h('div', { class: 'form' }, UI.campo('Nombre', nombre),
        h('div', { class: 'form form--dos' }, UI.campo('Cómo se cobra', unidad), UI.campo('Precio en dólares', precio)),
        UI.campo('Horas para entregar', horas),
        h('label', { class: 'check', for: 'sv_tp' }, tienePromo, h('span', null, 'Promoción de llevar más y pagar menos (no aplica por kilo)')), bloque,
        h('label', { class: 'check', for: 'sv_a' }, activo, h('span', null, 'Disponible en Nueva orden')), error),
      acciones: [{ texto: 'Cancelar', tipo: 'sec' }, {
        texto: 'Guardar', tipo: 'prim', icono: 'check', cierra: false, onClick: function (cerrar) {
          var pr = UI.num(precio.value), hr = parseInt(horas.value, 10), ll = parseInt(lleva.value, 10), pg = parseInt(paga.value, 10);
          function mal(t) { error.hidden = false; error.textContent = t; return false; }
          if (nombre.value.trim().length < 2) return mal('Escribe el nombre del servicio.');
          if (!(pr >= 0)) return mal('Escribe el precio.');
          if (!(hr >= 1 && hr <= 720)) return mal('Las horas deben estar entre 1 y 720.');
          if (tienePromo.checked && !(ll >= 2 && pg >= 1 && pg < ll)) return mal('En la promoción, lo que paga debe ser menor que lo que lleva.');
          API.guardarServicio({ id: sv.id, nombre: nombre.value.trim(), unidad: unidad.value, precio: pr, horas: hr, activo: activo.checked, orden: sv.orden,
            promo_lleva: tienePromo.checked ? ll : null, promo_paga: tienePromo.checked ? pg : null })
            .then(function () { cerrar(true); UI.aviso('Servicio guardado', 'ok'); ctx.refrescar(); }).catch(function (e) { mal(e.message); });
          return false;
        }
      }]
    });
  }

  function negocio(caja, ctx) {
    var t = tarjeta('Datos del negocio y del ticket', UI.cargando(), 'tarjeta--formulario');
    caja.appendChild(t);
    API.config().then(function (c) {
      UI.vaciar(t);
      t.appendChild(h('h2', { class: 'titulo-sec' }, 'Datos del negocio y del ticket'));
      var campos = {};
      function inp(k, et, ayuda) { campos[k] = h('input', { class: 'input', id: 'cf_' + k, type: 'text', value: c[k] == null ? '' : String(c[k]) }); return UI.campo(et, campos[k], ayuda); }
      var error = h('p', { class: 'error', hidden: true });
      var guardar = UI.boton('Guardar', { tipo: 'prim', icono: 'check', onClick: function () {
        var dias = parseInt(campos.dias_sin_retirar.value, 10);
        if (!(dias >= 1 && dias <= 60)) { error.hidden = false; error.textContent = 'Los días deben estar entre 1 y 60.'; return; }
        var patch = {}; Object.keys(campos).forEach(function (k) { patch[k] = campos[k].value.trim(); });
        patch.dias_sin_retirar = dias;
        UI.trabajar(guardar, API.guardarConfig(patch), 'Datos guardados').then(function () { ctx.refrescar(); }, function () {});
      } });
      t.appendChild(h('div', { class: 'form' }, inp('negocio', 'Nombre'), inp('direccion', 'Dirección'),
        h('div', { class: 'form form--dos' }, inp('telefono', 'Teléfono'), inp('whatsapp', 'WhatsApp')),
        h('div', { class: 'form form--dos' }, inp('horario', 'Horario'), inp('hora_cierre', 'Hora de cierre', 'Va en el mensaje de ropa lista.')),
        inp('pie_ticket', 'Mensaje al pie del ticket', 'Es un comprobante interno. Para facturas, consulten con su contador.'),
        inp('dias_sin_retirar', 'Días para avisar ropa sin retirar'), error, guardar));
    }).catch(function (e) { UI.vaciar(t); t.appendChild(h('p', { class: 'error' }, e.message)); });
  }

  function respaldo(caja) {
    var estado = h('p', { class: 'suave', 'aria-live': 'polite' });
    var boton = UI.boton('Descargar respaldo', { tipo: 'prim', onClick: function () {
      estado.textContent = 'Preparando el respaldo...';
      UI.trabajar(boton, API.respaldo()).then(function (d) {
        var blob = new Blob([JSON.stringify(d)], { type: 'application/json' });
        var a = h('a', { href: URL.createObjectURL(blob), download: 'respaldo_lavanderia_' + UI.diaEc().replace(/\D/g, '') + '.json' });
        document.body.appendChild(a); a.click(); a.remove();
        estado.textContent = 'Listo: ' + d.ordenes.length + ' órdenes, ' + d.clientes.length + ' clientes, ' + d.pagos.length + ' pagos y ' + d.gastos.length + ' gastos.';
      }, function () { estado.textContent = ''; });
    } });
    caja.appendChild(tarjeta('Respaldo de los datos', h('div', { class: 'form' },
      h('p', null, 'Descarga una copia completa de la base: órdenes, pagos, clientes, gastos, cierres de caja, servicios y usuarios. Las fotos no se incluyen.'),
      h('p', { class: 'suave' }, 'Hazlo una vez por semana y guarda el archivo en tu Drive. El plan gratis de Supabase no guarda respaldos que puedas descargar.'),
      boton, estado), 'tarjeta--formulario'));
  }

  /* ---------- mi contrasena (todos) ---------- */
  V.miClave = function () {
    var a = h('input', { class: 'input', id: 'mc_a', type: 'password', autocomplete: 'new-password', placeholder: 'Al menos 6 caracteres' });
    var b = h('input', { class: 'input', id: 'mc_b', type: 'password', autocomplete: 'new-password', placeholder: 'Repite la contraseña' });
    var error = h('p', { class: 'error', hidden: true });
    UI.modal({
      titulo: 'Cambiar mi contraseña',
      contenido: h('div', { class: 'form' }, UI.campo('Contraseña nueva', a), UI.campo('Repítela', b), error),
      acciones: [{ texto: 'Cancelar', tipo: 'sec' }, {
        texto: 'Guardar', tipo: 'prim', icono: 'check', cierra: false, onClick: function (cerrar) {
          if (a.value !== b.value) { error.hidden = false; error.textContent = 'Las dos contraseñas no coinciden.'; return false; }
          if (a.value.length < 6) { error.hidden = false; error.textContent = 'Usa al menos 6 caracteres.'; return false; }
          API.cambiarMiClave(a.value).then(function () { cerrar(true); UI.aviso('Contraseña cambiada', 'ok'); }).catch(function (e) { error.hidden = false; error.textContent = e.message; });
          return false;
        }
      }]
    });
  };
})(window);
