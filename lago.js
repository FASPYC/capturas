// ================= FASPYC CAPTURAS · lago.js =================
// LAGO con jueces (pestaña JUECES LAGO): el juez escanea la plica de un deportista (o escribe su dorsal),
// mete SU código de acceso (sus iniciales) y le salen los deportistas de sus tramos en cada manga abierta.
// Capturas por medidas (contador + / − o total), medidas al milímetro (con máximo), P, hora del cupo y editar.
// SIN jueces (pestaña JUECES LAGO vacía) controlan los propios deportistas: el que descansa escanea el bloque gris
// de su plica (o escribe su dorsal y el CÓDIGO DE CONTROL de ese bloque) y le salen los deportistas de sus tramos,
// SOLO en esa manga (no puede cambiar de manga). Si la manga se cierra, puede seguir enviando incidencias.
// Cada captura se guarda en el móvil y se envía sola (datos.js). En río todo sigue como antes.
var LG = lsGet('fc_lago', null);          // paquete de lago del receptor (configuración, sorteo y jueces)
var LGS = lsGet('fc_lgs', null);          // sesión: { juez:{n,t}, manga, d, aviso:{manga:n}, fija: manga del control (solo deportistas) }
var lgQR = null;                           // código de control leído del último QR escaneado { c, m }
var bajandoLago = false;

function lgGuardar() { lsSet('fc_lgs', LGS); }
function lgHayJueces() { return !!(LG && LG.jueces && LG.jueces.length); }
function lgActivo() { return !!(LG && LG.lago && (lgHayJueces() || (LG.controles && LG.controles.length))); }

function bajarLago(forzar) {
  if (bajandoLago) return;
  if (!forzar && LG && Date.now() - (LG.cuando || 0) < 5 * 60000) return;
  bajandoLago = true;
  llamar({ accion: 'lago' }, function (r) {
    bajandoLago = false;
    if (!r || !r.ok) return;                 // sin cobertura: se queda con lo que tenía
    r.cuando = Date.now();
    LG = r; lsSet('fc_lago', LG); lgInicio();
    if (LGS && el('pLago').style.display === 'block') lgPintar();
  });
}

// ---------- datos del sorteo ----------
function lgAbiertas() {
  var a = LG && LG.mangasAbiertas;
  var out = [];
  if (!a) return out;
  for (var m = a.desde; m <= a.hasta; m++) out.push(m);
  return out;
}
function lgTramoTxt(t) {
  if (!t || t === 'C') return '';
  var s = (LG.sorteo && LG.sorteo.sec) || [];
  for (var i = 0; i < s.length; i++) if (t >= s[i].a && t <= s[i].b) return s[i].l + t;
  return String(t);
}
// Deportistas que pescan en los tramos del juez en esa manga, ordenados por tramo
function lgDeps(m) {
  var dep = (LG.sorteo && LG.sorteo.dep) || [], tr = LGS.juez.t, out = [];
  dep.forEach(function (x) {
    var t = x.t[m - 1];
    if (typeof t === 'number' && t > 0 && tr.indexOf(t) >= 0) out.push({ d: x.d, n: x.n, t: t });
  });
  return out.sort(function (a, b) { return a.t - b.t; });
}
function lgMangasJuez() {
  if (LGS.fija) return [LGS.fija];                    // deportista que controla: solo la manga de su bloque gris
  return lgAbiertas().filter(function (m) { return lgDeps(m).length; });
}
function lgCerrada() { return lgAbiertas().indexOf(LGS.manga) < 0; }
function lgTramosTxt(t) {
  t = (t || []).slice().sort(function (a, b) { return a - b; });
  var seguidos = t.length > 1 && t[t.length - 1] - t[0] === t.length - 1;
  return seguidos ? t[0] + ' a ' + t[t.length - 1] : t.join(', ');
}
function lgDep() {
  var l = lgDeps(LGS.manga);
  for (var i = 0; i < l.length; i++) if (l[i].d === LGS.d) return l[i];
  return l[0] || null;
}

// ---------- capturas de este móvil ----------
function lgSes() { return 'LAGO|' + LGS.juez.n; }
function lgCaps(d) {
  return caps.filter(function (c) { return c.s === lgSes() && c.manga === LGS.manga && c.d === d && !c.anul; });
}
function lgNum(m) { return Number(String(m).replace(',', '.')); }
function lgEnviar(d, medida, mm) {
  var it = encolar({ tipo: 'captura', manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: d, medida: String(medida) });
  caps.push({ id: it.id, s: lgSes(), manga: LGS.manga, d: d, m: String(medida), mm: !!mm, ts: it.ts, est: 'PEND' });
  LGS.aviso = LGS.aviso || {}; LGS.aviso[LGS.manga] = (LGS.aviso[LGS.manga] || 0) + 1; lgGuardar();
  guardarTodo();
}
function lgBorrar(c) {
  encolar({ tipo: 'correccion', corrige: c.id, medida: 'BORRAR', manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: c.d, ts: c.ts });
  c.anul = true; guardarTodo();
}

// ---------- ENTRADA ----------
// La llama pantalla.js al escanear una plica o escribir un dorsal. Devuelve true si es lago (con jueces o con controles).
// Con jueces: plica del deportista + código del juez. Sin jueces: bloque gris del que controla + su código de control.
function lagoEntrada(dorsal) {
  if (!lgActivo()) return false;
  dorsal = Number(dorsal);
  var qr = lgQR; lgQR = null;
  if (!(dorsal > 0)) return false;
  if (!lgHayJueces()) {
    var cod = qr ? qr.c : String(el('iCod').value || '').trim();
    if (/^\d{4}$/.test(cod)) { lgEntrarControl(dorsal, cod, function (e) { if (e) lgPedirCodigo(dorsal, e); }); return true; }
  }
  lgPedirCodigo(dorsal, '');
  return true;
}
function lgPedirCodigo(dorsal, error) {
  LGS = { pendiente: dorsal }; lgGuardar();
  var jz = lgHayJueces();
  el('lcTit').textContent = (jz ? 'PLICA D. ' : 'CONTROL · D. ') + dorsal + ' · LAGO';
  document.querySelector('#pLagoCod label').textContent = jz ? 'CÓDIGO DE ACCESO DEL JUEZ' : 'CÓDIGO DE CONTROL (bloque gris de su plica)';
  el('lcAyuda').textContent = jz ? 'Solo el juez que controla el tramo de este deportista.' : 'Escriba las 4 cifras del bloque gris de la manga en la que controla.';
  el('lcCod').value = ''; mostrar('lcMsg', 'rosa', error || '');
  ver('pLagoCod'); setTimeout(function () { el('lcCod').focus(); }, 200);
}
// Deportista que controla: comprueba su código (cifrado) y entra en SU manga con SUS tramos
function lgEntrarControl(dorsal, cod, alFallar) {
  sha(utf8(cod + '|' + LG.sal)).then(function (h) {
    h = lgHex(h);
    var ctl = null;
    (LG.controles || []).forEach(function (x) { if (x.d === dorsal && x.h === h) ctl = x; });
    if (!ctl) return alFallar('Código de control incorrecto para el D. ' + dorsal + '.\nMire el bloque gris de la manga en la que controla.');
    if (!ctl.t.length) return alFallar('En su plica no constan los tramos que controla. Avise al director.');
    LGS = { juez: { n: 'CONTROL D' + dorsal, t: ctl.t, d: dorsal }, fija: ctl.m, manga: ctl.m, d: 0, aviso: {} };
    lgGuardar(); lgPintar();
    if (lgCerrada()) lgMsg('rosa', 'La MANGA ' + ctl.m + ' no está abierta.\nSolo puede enviar incidencias.');
  }, function () { alFallar('No se ha podido comprobar el código. Inténtelo otra vez.'); });
}
function lagoDorsalDeQR(txt) {
  lgQR = null;
  try { var p = JSON.parse(txt); if (p && p.d) { if (p.c) lgQR = { c: String(p.c), m: Number(p.m) }; return Number(p.d); } } catch (e) {}
  var m = String(txt).match(/(\d{1,3})/);
  return m ? Number(m[1]) : 0;
}
function lgHex(b) { return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

el('lcEntrar').addEventListener('click', function () {
  var cod = String(el('lcCod').value || '').trim().toUpperCase(), b = this;
  if (!lgHayJueces()) {                              // deportista que controla
    if (!/^\d{4}$/.test(cod)) return mostrar('lcMsg', 'rosa', 'Escriba las 4 cifras del CÓDIGO DE CONTROL.');
    b.disabled = true;
    return lgEntrarControl(LGS.pendiente, cod, function (e) { b.disabled = false; mostrar('lcMsg', 'rosa', e); });
  }
  if (!cod) return mostrar('lcMsg', 'rosa', 'Escriba su código de acceso de juez.');
  b.disabled = true;
  sha(utf8(cod + '|' + LG.sal)).then(function (h) {
    b.disabled = false;
    h = lgHex(h);
    var juez = null;
    LG.jueces.forEach(function (j) { if (j.h === h) juez = j; });
    if (!juez) return mostrar('lcMsg', 'rosa', 'Código de acceso incorrecto.\nSolo el juez que controla este deportista puede registrar sus capturas.');
    var d = LGS.pendiente;
    LGS = { juez: { n: juez.n, t: juez.t }, manga: 0, d: d, aviso: {} };
    var mj = lgMangasJuez();
    if (!lgAbiertas().length) { lgGuardar(); return mostrar('lcMsg', 'rosa', 'El director todavía no ha abierto ninguna manga.\nVuelva a intentarlo cuando las abra (necesita cobertura una vez).'); }
    var suya = mj.filter(function (m) { return lgDeps(m).some(function (x) { return x.d === d; }); });
    if (!suya.length) { LGS = null; lgGuardar(); return mostrar('lcMsg', 'rosa', 'El D. ' + d + ' no pesca en sus tramos en las mangas abiertas.\nCompruebe la plica.'); }
    LGS.manga = suya[0]; lgGuardar();
    lgPintar();
  }, function () { b.disabled = false; mostrar('lcMsg', 'rosa', 'No se ha podido comprobar el código. Inténtelo otra vez.'); });
});
el('lcVolver').addEventListener('click', function () { LGS = null; lgGuardar(); ver('pInicio'); });

// ---------- PANTALLA DE REGISTRO ----------
var lgConf = null;
function lgPintar() {
  ver('pLago');
  el('lcEntrar').disabled = false;
  var mj = lgMangasJuez();
  if (!LGS.fija) {
    if (mj.indexOf(LGS.manga) < 0 && mj.length) LGS.manga = mj[0];
    if (!mj.length && LGS.manga) mj = [LGS.manga];    // se cerraron sus mangas: se queda en la última (solo incidencias)
  }
  var cerrada = lgCerrada();
  el('lgManga').innerHTML = mj.map(function (m) { return '<option value="' + m + '"' + (m === LGS.manga ? ' selected' : '') + '>MANGA ' + m + '</option>'; }).join('') ||
    '<option>SIN MANGAS ABIERTAS</option>';
  el('lgManga').disabled = !!LGS.fija || mj.length < 2;
  var a = LG.mangasAbiertas;
  el('lgAb').textContent = cerrada ? 'MANGA CERRADA · solo incidencias' : (a ? 'abiertas ' + a.desde + '-' + a.hasta : 'ninguna abierta');
  var deps = lgDeps(LGS.manga), dp = lgDep();
  if (dp) LGS.d = dp.d;
  lgGuardar();
  el('lgDep').innerHTML = deps.map(function (x) {
    return '<option value="' + x.d + '"' + (x.d === LGS.d ? ' selected' : '') + '>' + esc(lgTramoTxt(x.t) + ' · ' + x.n + ' · ' + lgCaps(x.d).length) + '</option>';
  }).join('');
  el('lgCab').innerHTML = cerrada ? 'MANGA ' + LGS.manga + ' CERRADA<br>Solo puede enviar incidencias' :
    (dp ? 'MANGA ' + LGS.manga + '<br>' + esc(dp.n) + '<br>TRAMO ' + esc(lgTramoTxt(dp.t)) : 'Sin deportistas en sus tramos');
  el('lgJuez').textContent = LGS.fija ? 'CONTROL · D. ' + LGS.juez.d + ' · TRAMOS ' + lgTramosTxt(LGS.juez.t) : 'JUEZ · ' + LGS.juez.n;
  // medidas
  var meds = LG.medidas || [];
  var selAnt = el('lgMed').value;
  el('lgMed').innerHTML = meds.map(function (x, i) { return '<option value="' + i + '"' + (String(i) === selAnt ? ' selected' : '') + '>' + esc(x.nombre + ' · ' + String(x.cm).replace('.', ',') + ' cm') + '</option>'; }).join('');
  el('lgCont').style.display = meds.length && !cerrada ? 'block' : 'none';
  // medir al milímetro
  var mx = Number(LG.medirMM) || 0;
  el('lgMM').style.display = mx && !cerrada ? 'block' : 'none';
  // hora del cupo
  el('lgCupo').style.display = Number(LG.cupo) > 0 && !cerrada ? 'block' : 'none';
  // manga cerrada: solo la incidencia
  ['lgRes', 'lgP', 'lgEditar'].forEach(function (i) { el(i).style.display = cerrada ? 'none' : ''; });
  if (cerrada) { el('lgEd').style.display = 'none'; return; }
  lgPintarCuenta();
}
function lgPintarCuenta() {
  var dp = lgDep(); if (!dp) return;
  var l = lgCaps(dp.d), meds = LG.medidas || [], med = meds[Number(el('lgMed').value) || 0];
  var n = med ? l.filter(function (c) { return !c.mm && lgNum(c.m) === med.cm; }).length : 0;
  el('lgN').textContent = n; el('lgTot').value = '';
  var res = meds.map(function (x) { return esc(x.nombre) + ': <strong>' + l.filter(function (c) { return !c.mm && lgNum(c.m) === x.cm; }).length + '</strong>'; });
  var nmm = l.filter(function (c) { return c.mm; }), np = l.filter(function (c) { return c.m === 'P'; }).length;
  if (LG.medirMM) res.push('medidas: <strong>' + nmm.length + '</strong>' + (nmm.length ? ' (' + nmm.map(function (c) { return esc(String(c.m).replace('.', ',')); }).join(' · ') + ')' : ''));
  if (np) res.push('P: <strong>' + np + '</strong>');
  el('lgRes').innerHTML = res.join(' · ') + '<br><strong style="font-size:18px">TOTAL ' + l.length + (l.length === 1 ? ' captura' : ' capturas') + '</strong>';
  var mx = Number(LG.medirMM) || 0;
  el('lgBMM').disabled = nmm.length >= mx;
  el('lgBMM').textContent = nmm.length >= mx ? 'MEDIR CAPTURA (' + mx + ' de ' + mx + ' · completo)' : 'MEDIR CAPTURA (' + (nmm.length + 1) + ' de ' + mx + ')';
  // estado del deportista en el desplegable
  var op = el('lgDep').querySelector('option[value="' + dp.d + '"]');
  if (op) op.textContent = lgTramoTxt(dp.t) + ' · ' + dp.n + ' · ' + l.length;
}
function lgMsg(clase, t) { mostrar('lgMsg', clase, t); }

// Recordatorio de manga en las dos primeras capturas de cada manga
function lgConfirmar(texto, fn) {
  var dp = lgDep();
  var n = (LGS.aviso && LGS.aviso[LGS.manga]) || 0;
  if (n >= 2 && !texto.force) return fn();
  lgConf = fn;
  el('lgConfTxt').textContent = '⚠ ESTÁ INTRODUCIENDO CAPTURAS DE LA MANGA ' + LGS.manga + '\nD. ' + dp.n + '\n' + (texto.t || texto);
  el('lgConf').style.display = 'block';
}
el('lgSi').addEventListener('click', function () { el('lgConf').style.display = 'none'; var f = lgConf; lgConf = null; if (f) f(); });
el('lgNo').addEventListener('click', function () { el('lgConf').style.display = 'none'; lgConf = null; });

el('lgManga').addEventListener('change', function () {
  LGS.manga = Number(this.value); LGS.d = 0; lgGuardar(); lgPintar();
  lgMsg('amar', 'Ahora está en la MANGA ' + LGS.manga);
});
el('lgDep').addEventListener('change', function () {
  LGS.d = Number(this.value); lgGuardar(); lgPintar();
  var dp = lgDep(); lgMsg('amar', 'Ahora está registrando a D. ' + dp.n);
});
el('lgMed').addEventListener('change', lgPintarCuenta);

// + una captura de esa medida
el('lgMas').addEventListener('click', function () {
  var dp = lgDep(), med = (LG.medidas || [])[Number(el('lgMed').value) || 0]; if (!dp || !med) return;
  lgConfirmar('+1 captura de ' + med.nombre, function () {
    lgEnviar(dp.d, med.cm, false); lgPintarCuenta();
    lgMsg('verde', '✔ +1 · ' + med.nombre + ' · D. ' + dp.d + ' · ' + horaTxt(Date.now()));
  });
});
// − quita la última de esa medida
el('lgMenos').addEventListener('click', function () {
  var dp = lgDep(), med = (LG.medidas || [])[Number(el('lgMed').value) || 0]; if (!dp || !med) return;
  var l = lgCaps(dp.d).filter(function (c) { return !c.mm && lgNum(c.m) === med.cm; });
  if (!l.length) return lgMsg('rosa', 'No hay capturas de ' + med.nombre + ' que quitar.');
  lgBorrar(l[l.length - 1]); lgPintarCuenta();
  lgMsg('amar', '−1 · ' + med.nombre + ' · D. ' + dp.d);
});
// total escrito: añade o quita las que falten
el('lgPonTot').addEventListener('click', function () {
  var dp = lgDep(), med = (LG.medidas || [])[Number(el('lgMed').value) || 0]; if (!dp || !med) return;
  var v = String(el('lgTot').value).trim();
  if (!/^\d{1,3}$/.test(v)) return lgMsg('rosa', 'Escriba el total de capturas de ' + med.nombre + '.');
  var l = lgCaps(dp.d).filter(function (c) { return !c.mm && lgNum(c.m) === med.cm; });
  var dif = Number(v) - l.length;
  if (!dif) return lgMsg('verde', 'Ya tenía ' + v + ' de ' + med.nombre + '.');
  lgConfirmar({ t: (dif > 0 ? 'Añadir ' + dif : 'Quitar ' + (-dif)) + ' captura(s) de ' + med.nombre + '\nTotal: ' + v, force: true }, function () {
    if (dif > 0) for (var i = 0; i < dif; i++) lgEnviar(dp.d, med.cm, false);
    else for (var k = 0; k < -dif; k++) lgBorrar(l[l.length - 1 - k]);
    lgPintarCuenta();
    lgMsg('verde', '✔ ' + med.nombre + ': ' + v + ' · D. ' + dp.d);
  });
});
// medir al milímetro
el('lgBMM').addEventListener('click', function () { el('lgMMcaja').style.display = 'block'; el('lgMMv').value = ''; el('lgMMv').focus(); });
el('lgMMno').addEventListener('click', function () { el('lgMMcaja').style.display = 'none'; });
el('lgMMsi').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  var v = String(el('lgMMv').value).trim().replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(v) || !(Number(v) > 0)) return lgMsg('rosa', 'Escriba la medida en cm (por ejemplo 32,4).');
  var mx = Number(LG.medirMM) || 0;
  if (lgCaps(dp.d).filter(function (c) { return c.mm; }).length >= mx) return lgMsg('rosa', 'Ya están medidas las ' + mx + ' capturas de esta manga.');
  lgConfirmar('Captura medida: ' + v.replace('.', ',') + ' cm', function () {
    lgEnviar(dp.d, v, true); el('lgMMcaja').style.display = 'none'; lgPintarCuenta();
    lgMsg('verde', '✔ Medida ' + v.replace('.', ',') + ' cm · D. ' + dp.d);
  });
});
// P: captura perdida
el('lgP').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  lgConfirmar({ t: 'CAPTURA PERDIDA (P)', force: true }, function () {
    lgEnviar(dp.d, 'P', false); lgPintarCuenta(); lgMsg('amar', 'P anotada · D. ' + dp.d);
  });
});
// hora del cupo escrita a mano
el('lgCupoOk').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  var h = String(el('lgCupoH').value).trim();
  if (!/^\d{1,2}:\d{2}$/.test(h)) return lgMsg('rosa', 'Escriba la hora del cupo como 10:40.');
  encolar({ tipo: 'bonificacion', hora: h, manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: dp.d });
  lgMsg('verde', '✔ Hora del cupo ' + h + ' · D. ' + dp.d);
});
// editar: lista de capturas del deportista para borrar
el('lgEditar').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  var l = lgCaps(dp.d);
  el('lgEdLista').innerHTML = l.length ? l.map(function (c) {
    return '<div class="ecap"><span class="v">' + esc(String(c.m).replace('.', ',')) + (c.m === 'P' ? '' : ' cm') + (c.mm ? ' (medida)' : '') + ' · ' + horaTxt(c.ts) + '</span>' +
      '<button class="rojo" data-b="' + c.id + '">🗑</button></div>';
  }).join('') : '<div class="gris">Sin capturas.</div>';
  el('lgEd').style.display = el('lgEd').style.display === 'block' ? 'none' : 'block';
});
el('lgEdLista').addEventListener('click', function (ev) {
  var b = ev.target.closest('button[data-b]'); if (!b) return;
  var c = caps.filter(function (x) { return x.id === b.getAttribute('data-b'); })[0]; if (!c) return;
  lgBorrar(c); b.parentNode.remove(); lgPintarCuenta(); lgMsg('amar', 'Captura borrada.');
});
// incidencia
el('lgInc').addEventListener('click', function () {
  var t = String(el('lgIncT').value).trim(), dp = lgDep();
  if (!t) return lgMsg('rosa', 'Escriba la incidencia.');
  encolar({ tipo: 'incidencia', texto: t, manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: dp ? dp.d : 0 });
  el('lgIncT').value = ''; lgMsg('amar', 'Incidencia enviada al director.');
});
el('lgSalir').addEventListener('click', function () { LGS = null; lgGuardar(); ver('pInicio'); });

// ---------- arranque ----------
var alCambiarBase = window.alCambiarDatos;
window.alCambiarDatos = function () { if (alCambiarBase) alCambiarBase(); if (LGS && LGS.juez && el('pLago').style.display === 'block' && !lgCerrada()) lgPintarCuenta(); };
window.addEventListener('online', function () { bajarLago(true); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) bajarLago(false); });
bajarLago(true);
if (LGS && LGS.juez && LG) lgPintar();

// En la pantalla de inicio de lago: con jueces hablan de la plica del deportista; sin jueces, del bloque gris del que controla
function lgInicio() {
  if (!lgActivo()) return;
  var jz = lgHayJueces(), lb = document.querySelectorAll('#pInicio label');
  el('bEscMia').textContent = jz ? '📷 ESCANEAR LA PLICA DEL DEPORTISTA' : '📷 ESCANEAR EL BLOQUE GRIS DE SU PLICA';
  if (lb[0]) lb[0].textContent = jz ? 'DORSAL DEL DEPORTISTA' : 'SU DORSAL';
  if (lb[1]) lb[1].textContent = jz ? 'CÓDIGO (no hace falta en lago)' : 'CÓDIGO DE CONTROL (bloque gris)';
}
lgInicio();
