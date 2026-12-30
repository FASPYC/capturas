// ================= FASPYC CAPTURAS · pantalla.js =================
// Lo que hace cada pantalla. Todo funciona sin cobertura: se guarda en el móvil y datos.js lo envía.
var ses = lsGet('fc_ses', null);      // la plica escaneada (o los datos escritos a mano)
var act = lsGet('fc_act', null);      // manga que está controlando: { i, sel, enc }
var MEDIDA_AVISO = 45;
var confirmando = null, preguntandoP = null, editando = null, borrando = null;

function el(i) { return document.getElementById(i); }
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function ver(id) { Array.prototype.forEach.call(document.querySelectorAll('.pant'), function (p) { p.style.display = 'none'; }); el(id).style.display = 'block'; window.scrollTo(0, 0); }
function mostrar(caja, clase, txt) { var m = el(caja); m.className = 'msg ' + clase; m.textContent = txt; m.style.display = txt ? 'block' : 'none'; }
function guardarSes() { lsSet('fc_ses', ses); lsSet('fc_act', act); }
function mg() { return ses.m[act.i]; }
function pes() { return mg().p[act.sel] || mg().p[0]; }
function esLago() { return String(ses.e || '').toUpperCase() === 'LAGO'; }
function minima() { return Number(ses.min) || 0; }
function base() {
  return { fase: ses.f || '', manga: mg().m, control: ses.t === 'J' ? 0 : Number(ses.d) || 0, juez: ses.t === 'J' ? (ses.n || '') : '', pescador: Number(pes().d) };
}
function misCaps() {
  var m = mg().m, d = Number(pes().d);
  return caps.filter(function (c) { return c.s === ses.id && c.manga === m && c.d === d && !c.anul; });
}
function medTxt(m) { m = String(m).toUpperCase(); return m === 'P' ? 'P (captura perdida)' : (m === '0' ? 'T (menor de la medida)' : m + ' cm'); }
function medHtml(m) {
  m = String(m).toUpperCase();
  if (m === 'P') return 'P';
  if (m === '0') return 'T';
  if (minima() && Number(m) === minima()) return '<span class="circ">' + esc(m) + '</span>';
  return esc(m);
}

// ================= 1 · INICIO =================
function empezarSesion(p) {
  ses = p;
  ses.id = (p.c || '') + '|' + (p.t === 'J' ? p.n : p.d) + '|' + (p.f || '') + '|' + p.m.map(function (x) { return x.m; }).join('-');
  act = null;
  guardarSes();
  pintarFase();
}
el('bEscMia').addEventListener('click', function () {
  mostrar('mInicio', 'rosa', '');
  escanearQR(function (txt) {
    if (typeof lgActivo === 'function' && lgActivo() && lagoEntrada(lagoDorsalDeQR(txt))) return;   // lago con jueces (lago.js)
    var p = leerPlica(txt);
    if (!p) { mostrar('mInicio', 'rosa', 'Ese QR no es una plica válida. Pruebe otra vez o escriba los datos a mano.'); return; }
    empezarSesion(p);
  });
});
['iDor', 'iCod'].forEach(function (i) {
  el(i).addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); });
});
el('bManual').addEventListener('click', function () {
  var d = el('iDor').value, k = el('iCod').value, b = this;
  if (d && typeof lgActivo === 'function' && lgActivo() && lagoEntrada(d)) return;   // lago con jueces (lago.js)
  if (!d) return mostrar('mInicio', 'rosa', 'Escriba SU DORSAL.');
  if (!/^\d{4}$/.test(k)) return mostrar('mInicio', 'rosa', 'Escriba el CÓDIGO DE SU PLICA (4 cifras).');
  if (!hayPlicas()) {
    bajarPlicas(true);
    return mostrar('mInicio', 'rosa', 'Este móvil todavía no tiene los datos del sorteo.\nAbra la app en un sitio con cobertura y vuelva a intentarlo, o escanee el QR de su plica.');
  }
  mostrar('mInicio', 'rosa', '');
  b.disabled = true; b.textContent = 'COMPROBANDO…';
  abrirPlica(d, k).then(function (p) {
    b.disabled = false; b.textContent = 'CONTINUAR';
    if (!p) return mostrar('mInicio', 'rosa', 'El dorsal o el código no son correctos.\nRevíselos en su plica o escanee el QR.');
    p.via = 'MANUAL';
    empezarSesion(p);
  }, function () {
    b.disabled = false; b.textContent = 'CONTINUAR';
    mostrar('mInicio', 'rosa', 'No se ha podido comprobar. Vuelva a intentarlo o escanee el QR de su plica.');
  });
});

// ================= 2 · LO QUE LE TOCA =================
function pintarFase() {
  ver('pFase');
  el('fTit').textContent = (ses.t === 'J' ? 'JUEZ · ' + (ses.n || '') : 'D. ' + ses.d + (ses.n ? ' · ' + ses.n : '')) + (ses.f ? ' · FASE ' + ses.f : '');
  var hechas = lsGet('fc_hechas', []);
  el('fLista').innerHTML = ses.m.map(function (x, i) {
    if (x.a === 'P') {
      return '<div class="card pes"><b>MANGA ' + esc(x.m) + ' · USTED PESCA</b>' + (x.t ? 'Tramo ' + esc(x.t) + '<br>' : '') +
        '<span class="gris">Aquí no tiene que hacer nada en la app.</span></div>';
    }
    var lista = x.p.map(function (p) { return 'D. ' + esc(p.d) + (p.n ? ' · ' + esc(p.n) : '') + (p.t ? ' · Tramo ' + esc(p.t) : ''); }).join('<br>');
    var hecha = hechas.indexOf(ses.id + '|' + x.m) >= 0;
    var abierta = act && act.i === i;
    var txt = abierta ? 'VOLVER AL REGISTRO DE LA MANGA ' + x.m
      : (!esLago() && x.p.length === 1 ? 'PULSE AQUÍ CUANDO SE PRODUZCA EL ENCUENTRO CON EL PESCADOR' : 'EMPEZAR A CONTROLAR LA MANGA ' + x.m);
    return '<div class="card con"><b>MANGA ' + esc(x.m) + ' · USTED CONTROLA' + (hecha ? ' · TERMINADA' : '') + '</b>' + lista +
      '<button class="azul" data-i="' + i + '" style="padding:18px 4px">' + txt + '</button></div>';
  }).join('');
}
el('fLista').addEventListener('click', function (ev) {
  var b = ev.target.closest('button[data-i]');
  if (!b) return;
  var i = Number(b.getAttribute('data-i'));
  if (!(act && act.i === i)) {
    act = { i: i, sel: 0, enc: null };
    var x = ses.m[i];
    if (!esLago() && x.p.length === 1) {               // río: el encuentro guarda la hora
      var it = encolar(Object.assign(base(), { tipo: 'encuentro', plica: (ses.t === 'M' || ses.via === 'MANUAL') ? 'MANUAL' : 'QR', codigo: ses.k || '' }));
      act.enc = it.ts;
    }
    guardarSes();
  }
  pintarReg();
});
el('bOtra').addEventListener('click', function () {
  ses = null; act = null; guardarSes();
  ['iDor', 'iCod'].forEach(function (i) { el(i).value = ''; });
  mostrar('mInicio', 'rosa', '');
  ver('pInicio');
});

// ================= 3 · REGISTRO DE CAPTURAS =================
function pintarReg() {
  ver('pReg');
  var x = mg();
  el('rFase').textContent = ses.f ? 'FASE ' + ses.f : (esLago() ? 'LAGO' : 'FASE –');
  el('rManga').textContent = 'MANGA ' + x.m;
  el('selPes').innerHTML = x.p.length > 1 ? x.p.map(function (p, i) {
    return '<button data-s="' + i + '" class="' + (i === act.sel ? 'sel' : '') + '">' + (p.t ? 'T' + esc(p.t) + ' · ' : '') + 'D.' + esc(p.d) + '</button>';
  }).join('') : '';
  var p = pes();
  el('rPes').innerHTML = '<b>D. ' + esc(p.d) + (p.n ? ' · ' + esc(p.n) : '') + '</b>' + (p.t ? 'Tramo ' + esc(p.t) : '') +
    (act.enc ? '<br>Encuentro: ' + horaTxt(act.enc) : '');
  el('tTxt').textContent = minima() ? 'Menores de ' + minima() + ' cm · 15 ptos' : 'Menores de la medida mínima · 15 ptos';
  el('bFinManga').style.display = (esLago() && Number(ses.cupo) > 0) ? 'block' : 'none';
  pintarHist();
}
function pintarHist() {
  var p = pes(), l = misCaps();
  el('hist').innerHTML = l.length ? 'CAPTURAS D. ' + esc(p.d) + ': ' + l.map(function (c) { return medHtml(c.m); }).join(' - ') : 'D. ' + esc(p.d) + ': sin capturas';
}
el('selPes').addEventListener('click', function (ev) {
  var b = ev.target.closest('button[data-s]');
  if (!b) return;
  act.sel = Number(b.getAttribute('data-s')); guardarSes(); mostrar('msg', 'verde', ''); pintarReg();
});
function bloquear(si) { ['iMed', 'bEnviar', 'bP', 'bT', 'bFinManga', 'bEditar', 'bInc', 'bFin'].forEach(function (i) { el(i).disabled = si; }); }

function guardarCaptura(medida, ts) {
  var it = encolar(Object.assign(base(), { tipo: 'captura', medida: String(medida), ts: ts }));
  caps.push({ id: it.id, s: ses.id, manga: mg().m, d: Number(pes().d), m: String(medida), ts: it.ts, est: 'PEND' });
  guardarTodo();
  el('iMed').value = '';
  mostrar('msg', 'verde', '✔ GUARDADA · D. ' + pes().d + '\n' + medTxt(medida) + ' · ' + horaTxt(it.ts) + '\n' + (navigator.onLine ? 'Enviando…' : 'Se enviará sola al haber cobertura.'));
  pintarHist();
}
el('iMed').addEventListener('input', function () {
  var v = this.value.toUpperCase().replace(/[^0-9PT]/g, '');
  if (v.indexOf('P') >= 0) v = 'P'; else if (v.indexOf('T') >= 0) v = 'T';
  this.value = v;
});
function enviar() {
  var v = el('iMed').value.trim().toUpperCase();
  if (v === 'P') { el('iMed').value = ''; return el('bP').click(); }
  if (v === 'T') v = '0';
  if (!/^\d{1,2}$/.test(v)) return mostrar('msg', 'rosa', 'Escriba la LONGITUD en cm (0 o T si no llega a la medida mínima, P si se perdió la captura).');
  var ts = Date.now(), n = Number(v);
  if (n > MEDIDA_AVISO) {
    confirmando = { tipo: 'cap', m: v, ts: ts };
    el('confTxt').textContent = '¿Es correcta esta medida?\nLongitud: ' + n + ' cm';
  } else if (minima() && n === minima()) {
    var antes = misCaps().filter(function (c) { return Number(c.m) === minima() && c.m !== 'P'; }).length;
    confirmando = { tipo: 'cap', m: v, ts: ts };
    el('confTxt').textContent = antes ? 'MEDIDA MÍNIMA\nYa ha introducido ' + (antes === 1 ? 'otra captura' : 'otras ' + antes + ' capturas') + ' de ' + minima() + ' cm a este deportista.\n¿Es correcta esta medida?'
      : 'MEDIDA MÍNIMA (' + minima() + ' cm)\n¿Ha comprobado la medida correctamente?';
  } else return guardarCaptura(v, ts);
  el('conf').style.display = 'block'; bloquear(true);
}
el('bEnviar').addEventListener('click', enviar);
el('iMed').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') enviar(); });
el('bSi').addEventListener('click', function () {
  var c = confirmando; confirmando = null; el('conf').style.display = 'none'; bloquear(false);
  if (!c) return;
  if (c.tipo === 'cap') guardarCaptura(c.m, c.ts);
  if (c.tipo === 'fin') {
    encolar(Object.assign(base(), { tipo: 'bonificacion', ts: c.ts }));
    mostrar('msg', 'verde', '✔ FIN DE MANGA · D. ' + pes().d + '\nHora de bonificación: ' + horaTxt(c.ts));
  }
});
el('bNo').addEventListener('click', function () { confirmando = null; el('conf').style.display = 'none'; bloquear(false); el('iMed').focus(); });

// T: se guarda al momento
el('bT').addEventListener('click', function () { guardarCaptura('0', Date.now()); });

// P: primero pregunta a quién se le cayó
el('bP').addEventListener('click', function () {
  preguntandoP = { ts: Date.now() };
  el('pqTxt').textContent = 'CAPTURA PERDIDA · D. ' + pes().d + '\n¿A quién se le cayó?';
  el('pq').style.display = 'block'; bloquear(true);
});
function cerrarP() { preguntandoP = null; el('pq').style.display = 'none'; bloquear(false); }
el('pqControl').addEventListener('click', function () {
  var p = preguntandoP; cerrarP(); if (!p) return;
  guardarCaptura('P', p.ts);
  encolar(Object.assign(base(), { tipo: 'incidencia', ts: p.ts, texto: 'CAPTURA PERDIDA: se le cayó AL CONTROL (anotada como P).' }));
});
el('pqPescador').addEventListener('click', function () {
  var p = preguntandoP; cerrarP(); if (!p) return;
  encolar(Object.assign(base(), { tipo: 'incidencia', ts: p.ts, texto: 'CAPTURA PERDIDA: se le cayó AL PESCADOR (no se anota).' }));
  mostrar('msg', 'amar', 'No se anota. Aviso enviado al director de la prueba.');
});
el('pqCancelar').addEventListener('click', cerrarP);

// FIN DE MANGA (lago con cupo): hora de bonificación
el('bFinManga').addEventListener('click', function () {
  var n = misCaps().filter(function (c) { return c.m !== 'P'; }).length, cupo = Number(ses.cupo);
  if (n < cupo) return mostrar('msg', 'rosa', 'D. ' + pes().d + ' lleva ' + n + ' de ' + cupo + ' capturas. No ha completado el cupo.');
  confirmando = { tipo: 'fin', ts: Date.now() };
  el('confTxt').textContent = '¿D. ' + pes().d + ' ha completado el cupo?\nHora: ' + horaTxt(confirmando.ts);
  el('conf').style.display = 'block'; bloquear(true);
});

// ================= 4 · EDITAR CAPTURAS =================
function pintarEditor() {
  var p = pes();
  el('eSub').textContent = 'D. ' + p.d + ' · Manga ' + mg().m + ' · por orden de registro, las T al final';
  var l = misCaps(), norm = l.filter(function (c) { return c.m !== '0'; }), tes = l.filter(function (c) { return c.m === '0'; });
  var n = 0;
  el('eLista').innerHTML = (norm.concat(tes)).map(function (c) {
    var esT = c.m === '0', num = esT ? 'T' : String(++n);
    if (editando === c.id) {
      return '<div class="ecap' + (esT ? ' t' : '') + '"><span class="n">' + num + '</span><span class="v"><input id="eNuevo" maxlength="2" value="' + (esT ? 'T' : esc(c.m)) + '"> <small>cm, P o T</small></span>' +
        '<button class="bAzul" data-g="' + c.id + '">Guardar</button><button class="blanco" data-x="1">Cancelar</button></div>';
    }
    return '<div class="ecap' + (esT ? ' t' : '') + '"><span class="n">' + num + '</span><span class="v">' + (esT ? 'T' : (c.m === 'P' ? '<b style="color:#8b1e1e">P</b>' : medHtml(c.m) + ' cm')) + ' · ' + horaTxt(c.ts) + '</span>' +
      '<button class="bAzul" data-e="' + c.id + '">✏️</button><button class="' + (borrando === c.id ? 'rojo' : 'blanco') + '" data-b="' + c.id + '">' + (borrando === c.id ? '¿Borrar?' : '🗑') + '</button></div>';
  }).join('') || '<div class="gris" style="padding:14px 0">No hay capturas de este pescador en esta manga.</div>';
  var inp = el('eNuevo'); if (inp) { inp.focus(); inp.select(); }
}
el('bEditar').addEventListener('click', function () { editando = null; borrando = null; mostrar('eMsg', 'verde', ''); ver('pEdit'); pintarEditor(); });
el('bVolverEd').addEventListener('click', function () { pintarReg(); });
el('eLista').addEventListener('click', function (ev) {
  var b = ev.target.closest('button'); if (!b) return;
  var id;
  if ((id = b.getAttribute('data-e'))) { editando = id; borrando = null; return pintarEditor(); }
  if (b.getAttribute('data-x')) { editando = null; return pintarEditor(); }
  if ((id = b.getAttribute('data-g'))) {
    var v = String(el('eNuevo').value || '').trim().toUpperCase();
    if (v === 'T') v = '0';
    if (!/^(\d{1,2}|P)$/.test(v)) return mostrar('eMsg', 'rosa', 'Escriba la medida en cm, P o T.');
    var o = caps.filter(function (c) { return c.id === id; })[0]; if (!o) return;
    var it = encolar(Object.assign(base(), { tipo: 'correccion', corrige: id, medida: v, ts: o.ts }));
    o.anul = true;
    caps.push({ id: it.id, s: o.s, manga: o.manga, d: o.d, m: v, ts: o.ts, est: 'PEND' });
    guardarTodo(); editando = null;
    mostrar('eMsg', 'verde', '✔ Captura cambiada a ' + medTxt(v));
    return pintarEditor();
  }
  if ((id = b.getAttribute('data-b'))) {
    if (borrando !== id) { borrando = id; editando = null; return pintarEditor(); }
    var ob = caps.filter(function (c) { return c.id === id; })[0]; if (!ob) return;
    encolar(Object.assign(base(), { tipo: 'correccion', corrige: id, medida: 'BORRAR', ts: ob.ts }));
    ob.anul = true; guardarTodo(); borrando = null;
    mostrar('eMsg', 'verde', '✔ Captura borrada');
    return pintarEditor();
  }
});

// ================= 5 · INCIDENCIA =================
el('bInc').addEventListener('click', function () {
  el('incTit').textContent = 'INCIDENCIA · D. ' + pes().d; mostrar('incMsg', 'rosa', ''); ver('pInc'); el('incTexto').focus();
});
el('bIncCancelar').addEventListener('click', function () { pintarReg(); });
el('bIncEnviar').addEventListener('click', function () {
  var t = el('incTexto').value.trim();
  if (!t) return mostrar('incMsg', 'rosa', 'Escriba la incidencia.');
  if (!pmIncidencia(Object.assign(base(), { tipo: 'incidencia', texto: t }))) return;      // con su foto, si la lleva (permiso.js)
  el('incTexto').value = '';
  pintarReg();
  mostrar('msg', 'amar', 'Incidencia guardada. ' + (navigator.onLine ? 'Enviando al director…' : 'Se enviará sola al haber cobertura.'));
});

// ================= 6 · RESUMEN FINAL =================
el('bFin').addEventListener('click', function () {
  ver('pRes');
  var x = mg(), html = '', tot = '';
  x.p.forEach(function (p) {
    var l = caps.filter(function (c) { return c.s === ses.id && c.manga === x.m && c.d === Number(p.d) && !c.anul; });
    var med = 0, tes = 0, hayP = false, pts = 0;
    html += '<div><b>D. ' + esc(p.d) + (p.n ? ' · ' + esc(p.n) : '') + '</b></div>';
    l.forEach(function (c, i) {
      if (c.m === 'P') hayP = true; else { pts += puntosDe(c.m); if (c.m === '0') tes++; else med++; }
      html += '<div>' + (i + 1) + '. ' + medTxt(c.m) + ' · ' + horaTxt(c.ts) + '</div>';
    });
    if (!l.length) html += '<div class="gris">Sin capturas.</div>';
    tot += '<b>D. ' + esc(p.d) + '</b>Capturas con medida: ' + med + ' · T: ' + tes + ' · Total: ' + (med + tes) +
      '<br>Puntos: ' + (Math.round(pts * 100) / 100).toFixed(2).replace('.', ',') + (hayP ? ' (falta añadir la captura perdida)' : '') + '<br>';
  });
  el('resLista').innerHTML = html; el('resTot').innerHTML = tot;
  mostrar('resPend', 'rosa', cola.length ? 'Quedan ' + cola.length + ' envíos pendientes. Se enviarán solos al haber cobertura.\nNO borre la app ni sus datos.' : '');
});
el('bResVolver').addEventListener('click', function () { pintarReg(); });
el('bResTerminar').addEventListener('click', function () {
  // Aviso a la hoja de que este control ha finalizado (pinta en verde, como /finalizarfase de Telegram)
  mg().p.forEach(function (p) { encolar(Object.assign(base(), { tipo: 'fin', pescador: Number(p.d) })); });
  var h = lsGet('fc_hechas', []); h.push(ses.id + '|' + mg().m); lsSet('fc_hechas', h.slice(-200));
  act = null; guardarSes(); pintarFase();
});

// ================= ARRANQUE =================
window.alCambiarDatos = function () {
  if (el('pReg').style.display === 'block') pintarHist();
  if (el('pEdit').style.display === 'block' && !editando) pintarEditor();
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
// Plica que abre el director desde su menú (director/): entra en ella como si la hubiera escaneado
if (/^#plica=/.test(location.hash)) {
  var plDir = leerPlica(decodeURIComponent(location.hash.slice(7)));
  try { history.replaceState(null, '', location.pathname); } catch (eH) {}
  if (plDir) { ses = plDir; ses.id = (plDir.c || '') + '|' + plDir.d + '|' + (plDir.f || '') + '|' + plDir.m.map(function (x) { return x.m; }).join('-'); act = null; guardarSes(); }
}
if (ses && act && ses.m[act.i]) pintarReg();
else if (ses) pintarFase();
else ver('pInicio');
