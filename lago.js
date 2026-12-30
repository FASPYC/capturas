// ================= FASPYC CAPTURAS · lago.js =================
// LAGO con jueces (pestaña JUECES LAGO): el juez escribe SU DNI y le salen los deportistas de sus tramos en cada manga abierta.
// No escanea nada. El DNI lo comprueba el receptor (la primera vez hace falta cobertura); en el móvil no se guarda: queda un «pase».
// Los tramos pueden cambiar en una manga (cambio de bloque entre jueces): la app se actualiza sola con cobertura, sin volver a entrar.
// Capturas por medidas (contador + / − o total), medidas al milímetro (con máximo), P, hora del cupo y editar.
// SIN jueces (pestaña JUECES LAGO vacía) controlan los propios deportistas: el que descansa escanea el bloque gris
// de su plica (o escribe su dorsal y el CÓDIGO DE CONTROL de ese bloque) y le salen los deportistas de sus tramos,
// SOLO en esa manga (no puede cambiar de manga). Si la manga se cierra, puede seguir enviando incidencias.
// Cada captura se guarda en el móvil y se envía sola (datos.js). En río todo sigue como antes.
var LG = lsGet('fc_lago', null);          // paquete de lago del receptor (configuración, sorteo y jueces)
var LGS = lsGet('fc_lgs', null);          // sesión: { juez:{n,t,c:{manga:tramos},pase,act}, manga, d, aviso:{manga:n}, fija: manga del control (solo deportistas) }
var LGJ = lsGet('fc_lgj', null);          // último juez que entró en este móvil: puede continuar sin cobertura tras pulsar SALIR
var lgQR = null;                           // código de control leído del último QR escaneado { c, m }
var bajandoLago = false;

function lgGuardar() { lsSet('fc_lgs', LGS); if (LGS && LGS.juez && LGS.juez.pase) { LGJ = LGS; lsSet('fc_lgj', LGJ); } }
function lgHayJueces() { return !!(LG && LG.jueces && LG.jueces.length); }
function lgActivo() { return !!(LG && LG.lago && (lgHayJueces() || (LG.controles && LG.controles.length))); }

function bajarLago(forzar) {
  if (bajandoLago) return;
  if (!forzar && LG && Date.now() - (LG.cuando || 0) < 5 * 60000) return;
  bajandoLago = true;
  var pase = (LGS && LGS.juez && LGS.juez.pase) || '';
  llamar(pase ? { accion: 'lago', pase: pase } : { accion: 'lago' }, function (r) {
    bajandoLago = false;
    if (!r || !r.ok) return;                 // sin cobertura: se queda con lo que tenía
    var antes = lgFirma(LG), cambiado = false, sigue = !!(pase && LGS && LGS.juez && LGS.juez.pase === pase);
    if (sigue && r.lago) cambiado = lgPonJuez(r);
    lgPonPaquete(r);
    if (LGS && LGS.juez && el('pLago').style.display === 'block') {
      if (cambiado || lgFirma(LG) !== antes) lgPintar(); else lgPintarJuez();
      if (cambiado) lgMsg('rosa', cambiado);
    }
  });
}
function lgPonPaquete(r) { delete r.juez; delete r.texto; r.cuando = Date.now(); LG = r; lsSet('fc_lago', LG); lgInicio(); }
function lgFirma(p) { return p ? JSON.stringify([p.lago, p.cto, p.mangasAbiertas, p.cupo, p.medirMM, p.medidas, p.jueces, p.controles, p.sorteo]) : ''; }
// Tramos del juez en una manga (contando los cambios de bloque)
function lgTr(m) { var j = LGS.juez; return (j.c && j.c[m]) || j.t || []; }
// Pone los tramos que acaba de mandar el receptor. Devuelve el aviso si han cambiado los de la manga que tiene en pantalla.
function lgPonJuez(r) {
  var antes = JSON.stringify(lgTr(LGS.manga)), j = r.juez;
  if (j) LGS.juez = { n: LGS.juez.n, t: j.t, c: j.c || {}, pase: j.pase, act: Date.now() };
  else { LGS.juez.t = []; LGS.juez.c = {}; LGS.juez.act = Date.now(); }     // ya no está en la lista: no puede registrar
  var cambia = LGS.manga && JSON.stringify(lgTr(LGS.manga)) !== antes;
  if (cambia) { LGS.d = 0; lgConf = null; el('lgConf').style.display = 'none'; el('lgMMcaja').style.display = 'none'; el('lgEd').style.display = 'none'; }
  lgGuardar();
  if (!j) return r.texto || 'Ya no está en la lista de jueces. Avise al director.';
  return cambia ? '⚠ EL DIRECTOR HA CAMBIADO SUS TRAMOS EN LA MANGA ' + LGS.manga + '\nAhora controla los tramos ' + lgTramosTxt(lgTr(LGS.manga)) + '. Compruebe el deportista antes de anotar.' : false;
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
  var dep = (LG.sorteo && LG.sorteo.dep) || [], tr = lgTr(m), out = [];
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
// Cada campeonato lleva su marca (la pone NUEVO CAMPEONATO): así no se cuentan las capturas del campeonato anterior
function lgSes() { return 'LAGO|' + (LG && LG.cto ? LG.cto + '|' : '') + LGS.juez.n; }
function lgCaps(d) {
  return caps.filter(function (c) { return c.s === lgSes() && c.manga === LGS.manga && c.d === d && !c.anul; });
}
// Cupo: cuántas capturas le quedan al deportista en esta manga (sin cupo, sin límite). La P también cuenta.
function lgQuedan(d) { var q = Number(LG.cupo) || 0; return q > 0 ? Math.max(0, q - lgCaps(d).length) : Infinity; }
function lgHoraCupo(d) {      // la escrita a mano o la de su última captura
  var h = LGS.hc && LGS.hc[LGS.manga + '|' + d];
  return h || horaTxt(Math.max.apply(null, lgCaps(d).map(function (c) { return c.ts; })));
}
function lgLleno(d) {         // cupo completo: avisa y no deja anotar
  if (lgQuedan(d) > 0) return false;
  lgMsg('rosa', 'CUPO COMPLETO · D. ' + d + ' · ' + lgHoraCupo(d) + '\nNo admite más capturas. Si hay un error, bórrela en VER / BORRAR CAPTURAS.');
  return true;
}
function lgHecho(d, t) { if (lgQuedan(d) > 0) lgMsg('verde', t); else lgMsg('verde', '✔ CUPO COMPLETO · D. ' + d + '\nHora de finalización: ' + lgHoraCupo(d)); }
function lgNum(m) { return Number(String(m).replace(',', '.')); }
function lgEnviar(d, medida, mm) {
  var it = encolar({ tipo: 'captura', manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: d, medida: String(medida) });
  caps.push({ id: it.id, s: lgSes(), manga: LGS.manga, d: d, m: String(medida), mm: !!mm, ts: it.ts, est: 'PEND' });
  LGS.aviso = LGS.aviso || {}; LGS.aviso[LGS.manga] = (LGS.aviso[LGS.manga] || 0) + 1; lgGuardar();
  guardarTodo();
}
function lgBorrar(c) {
  encolar({ tipo: 'correccion', corrige: c.id, medida: 'BORRAR', manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: c.d, ts: c.ts });
  if (LGS.hc) delete LGS.hc[LGS.manga + '|' + c.d];
  c.anul = true; guardarTodo();
}

// ---------- ENTRADA ----------
// Con jueces: en la pantalla de inicio solo está la casilla del DNI (lgInicio y lgEntrarJuez).
// Sin jueces: la llama pantalla.js al escanear el bloque gris del que controla o escribir su dorsal y su código de control. Devuelve true si es lago.
function lagoEntrada(dorsal) {
  if (!lgActivo()) return false;
  dorsal = Number(dorsal);
  var qr = lgQR; lgQR = null;
  if (!(dorsal > 0)) return false;
  if (lgHayJueces()) { ver('pInicio'); return true; }
  var cod = qr ? qr.c : String(el('iCod').value || '').trim();
  if (/^\d{4}$/.test(cod)) { lgEntrarControl(dorsal, cod, function (e) { if (e) lgPedirCodigo(dorsal, e); }); return true; }
  lgPedirCodigo(dorsal, '');
  return true;
}
function lgPedirCodigo(dorsal, error) {
  LGS = { pendiente: dorsal }; lgGuardar();
  el('lcTit').textContent = 'CONTROL · D. ' + dorsal + ' · LAGO';
  document.querySelector('#pLagoCod label').textContent = 'CÓDIGO DE CONTROL (bloque gris de su plica)';
  el('lcAyuda').textContent = 'Escriba las 4 cifras del bloque gris de la manga en la que controla.';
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
  var cod = String(el('lcCod').value || '').trim(), b = this;
  if (!/^\d{4}$/.test(cod)) return mostrar('lcMsg', 'rosa', 'Escriba las 4 cifras del CÓDIGO DE CONTROL.');
  b.disabled = true;
  lgEntrarControl(LGS.pendiente, cod, function (e) { b.disabled = false; mostrar('lcMsg', 'rosa', e); });
});

// Juez externo: escribe su DNI, el receptor dice quién es y qué tramos lleva
function lgEntrarJuez() {
  var dni = String(el('ljDni').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), b = el('ljEntrar');
  if (b.disabled) return;
  if (!/^[XYZ]?\d{6,8}[A-Z]$/.test(dni)) return mostrar('ljMsg', 'rosa', 'Escriba su DNI completo, con la letra.');
  b.disabled = true; b.textContent = 'COMPROBANDO…'; mostrar('ljMsg', 'rosa', '');
  llamar({ accion: 'lago', dni: dni, movil: MOVIL }, function (r) {
    b.disabled = false; b.textContent = 'ENTRAR';
    if (!r || !r.ok) return mostrar('ljMsg', 'rosa', 'No hay cobertura o el sistema no contesta.\nPara entrar hace falta cobertura una vez; después puede anotar sin ella.');
    var j = r.juez, motivo = r.texto;
    lgPonPaquete(r);
    if (!j) return mostrar('ljMsg', 'rosa', lgActivo() ? (motivo || 'Ese DNI no está en la lista de jueces.') : 'Ahora mismo no hay un campeonato de lago con jueces.');
    el('ljDni').value = '';
    LGS = { juez: { n: j.n, t: j.t, c: j.c || {}, pase: j.pase, act: Date.now() }, manga: 0, d: 0, aviso: {} };
    lgGuardar(); lgPintar(); lgMsg('verde', '');
  });
}
el('ljEntrar').addEventListener('click', lgEntrarJuez);
el('ljDni').addEventListener('keydown', function (e) { if (e.key === 'Enter') lgEntrarJuez(); });
el('ljSeguir').addEventListener('click', function () { if (!LGJ) return; LGS = LGJ; lgGuardar(); lgPintar(); lgMsg('verde', ''); bajarLago(true); });
el('lcVolver').addEventListener('click', function () { LGS = null; lgGuardar(); lgInicio(); ver('pInicio'); });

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
  el('lgAb').textContent = cerrada && LGS.manga ? 'MANGA CERRADA · solo incidencias' : (a ? 'abiertas ' + a.desde + '-' + a.hasta : 'ninguna abierta');
  var deps = lgDeps(LGS.manga), dp = lgDep();
  if (dp) LGS.d = dp.d;
  lgGuardar();
  el('lgDep').innerHTML = deps.map(function (x) {
    return '<option value="' + x.d + '"' + (x.d === LGS.d ? ' selected' : '') + '>' + esc(lgTramoTxt(x.t) + ' · ' + x.n + ' · ' + lgCaps(x.d).length) + '</option>';
  }).join('');
  el('lgCab').innerHTML = !LGS.manga ? 'Todavía no hay mangas abiertas para sus tramos.<br>Con cobertura se actualiza solo.' : cerrada ? 'MANGA ' + LGS.manga + ' CERRADA<br>Solo puede enviar incidencias' :
    (dp ? 'MANGA ' + LGS.manga + '<br>' + esc(dp.n) + '<br>TRAMO ' + esc(lgTramoTxt(dp.t)) : 'Sin deportistas en sus tramos');
  lgPintarJuez();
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
function lgPintarJuez() {
  var j = LGS.juez;
  if (LGS.fija) { el('lgJuez').textContent = 'CONTROL · D. ' + j.d + ' · TRAMOS ' + lgTramosTxt(j.t); return; }
  el('lgJuez').innerHTML = 'JUEZ · ' + esc(j.n) + (LGS.manga ? '<br>MANGA ' + LGS.manga + ' · TRAMOS ' + (esc(lgTramosTxt(lgTr(LGS.manga))) || 'ninguno') : '') +
    (j.act ? ' · actualizado a las ' + horaTxt(j.act).slice(0, 5) : '');
}
function lgPintarCuenta() {
  var dp = lgDep(); if (!dp) return;
  var l = lgCaps(dp.d), meds = LG.medidas || [], med = meds[Number(el('lgMed').value) || 0];
  var n = med ? l.filter(function (c) { return !c.mm && lgNum(c.m) === med.cm; }).length : 0;
  el('lgN').textContent = n; el('lgTot').value = '';
  var res = meds.map(function (x) { return esc(x.nombre) + ': <strong>' + l.filter(function (c) { return !c.mm && lgNum(c.m) === x.cm; }).length + '</strong>'; });
  var nmm = l.filter(function (c) { return c.mm; }), np = l.filter(function (c) { return c.m === 'P'; }).length;
  if (LG.medirMM) res.push('medidas: <strong>' + nmm.length + '</strong>' + (nmm.length ? ' (' + nmm.map(function (c) { return lgMm(c.m); }).join(' · ') + ')' : ''));
  if (np) res.push('P: <strong>' + np + '</strong>');
  el('lgRes').innerHTML = res.join(' · ') + '<br><strong style="font-size:18px">TOTAL ' + l.length + (l.length === 1 ? ' captura' : ' capturas') + '</strong>';
  var mx = Number(LG.medirMM) || 0;
  var lleno = lgQuedan(dp.d) <= 0;
  if (Number(LG.cupo) > 0) el('lgRes').innerHTML += lleno ? '<div style="background:#38761d;color:#fff;border-radius:8px;padding:10px;margin-top:8px;font-weight:bold;font-size:18px">CUPO COMPLETO<br>Hora de finalización: ' + esc(lgHoraCupo(dp.d)) + '</div>' : '<br>Cupo: ' + l.length + ' de ' + LG.cupo;
  ['lgMas', 'lgP'].forEach(function (i) { el(i).disabled = lleno; });
  if (lleno) el('lgMMcaja').style.display = 'none';
  el('lgBMM').disabled = lleno || nmm.length >= mx;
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
  if (lgLleno(dp.d)) return;
  lgConfirmar('+1 captura de ' + med.nombre, function () {
    lgEnviar(dp.d, med.cm, false); lgPintarCuenta();
    lgHecho(dp.d, '✔ +1 · ' + med.nombre + ' · D. ' + dp.d + ' · ' + horaTxt(Date.now()));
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
  if (dif > lgQuedan(dp.d)) return lgMsg('rosa', 'El cupo es de ' + LG.cupo + ' capturas. A D. ' + dp.d + ' le quedan ' + lgQuedan(dp.d) + '.');
  lgConfirmar({ t: (dif > 0 ? 'Añadir ' + dif : 'Quitar ' + (-dif)) + ' captura(s) de ' + med.nombre + '\nTotal: ' + v, force: true }, function () {
    if (dif > 0) for (var i = 0; i < dif; i++) lgEnviar(dp.d, med.cm, false);
    else for (var k = 0; k < -dif; k++) lgBorrar(l[l.length - 1 - k]);
    lgPintarCuenta();
    lgHecho(dp.d, '✔ ' + med.nombre + ': ' + v + ' · D. ' + dp.d);
  });
});
// medir al milímetro: el juez escribe milímetros (324); se guarda y se envía en cm (32.4), que es con lo que puntúa la clasificación
function lgMm(cm) { return Math.round(lgNum(cm) * 10) + ' mm'; }
el('lgBMM').addEventListener('click', function () { el('lgMMcaja').style.display = 'block'; el('lgMMv').value = ''; el('lgMMv').focus(); });
el('lgMMno').addEventListener('click', function () { el('lgMMcaja').style.display = 'none'; });
el('lgMMsi').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  var v = String(el('lgMMv').value).trim();
  if (!/^[1-9]\d\d$/.test(v)) return lgMsg('rosa', 'Escriba la medida en MILÍMETROS, con 3 cifras (32,4 cm son 324).');
  v = String(Number(v) / 10);
  var mx = Number(LG.medirMM) || 0;
  if (lgCaps(dp.d).filter(function (c) { return c.mm; }).length >= mx) return lgMsg('rosa', 'Ya están medidas las ' + mx + ' capturas de esta manga.');
  if (lgLleno(dp.d)) return;
  lgConfirmar('Captura medida: ' + lgMm(v), function () {
    lgEnviar(dp.d, v, true); el('lgMMcaja').style.display = 'none'; lgPintarCuenta();
    lgHecho(dp.d, '✔ Medida ' + lgMm(v) + ' · D. ' + dp.d);
  });
});
// P: captura perdida
el('lgP').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  if (lgLleno(dp.d)) return;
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
  LGS.hc = LGS.hc || {}; LGS.hc[LGS.manga + '|' + dp.d] = h; lgGuardar(); lgPintarCuenta();
  lgMsg('verde', '✔ Hora del cupo ' + h + ' · D. ' + dp.d);
});
// editar: lista de capturas del deportista para borrar
el('lgEditar').addEventListener('click', function () {
  var dp = lgDep(); if (!dp) return;
  var l = lgCaps(dp.d);
  el('lgEdLista').innerHTML = l.length ? l.map(function (c) {
    return '<div class="ecap"><span class="v">' + (c.mm ? lgMm(c.m) + ' (medida)' : esc(String(c.m).replace('.', ',')) + (c.m === 'P' ? '' : ' cm')) + ' · ' + horaTxt(c.ts) + '</span>' +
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
  if (!pmIncidencia({ tipo: 'incidencia', texto: t, manga: LGS.manga, control: 0, juez: LGS.juez.n, pescador: dp ? dp.d : 0 })) return;
  el('lgIncT').value = ''; lgMsg('amar', 'Incidencia enviada al director.');
});
el('lgSalir').addEventListener('click', function () { LGS = null; lgGuardar(); lgInicio(); ver('pInicio'); });

// ---------- arranque ----------
var alCambiarBase = window.alCambiarDatos;
window.alCambiarDatos = function () { if (alCambiarBase) alCambiarBase(); if (LGS && LGS.juez && el('pLago').style.display === 'block' && !lgCerrada()) lgPintarCuenta(); };
window.addEventListener('online', function () { bajarLago(true); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) bajarLago(false); });
setInterval(function () { if (!document.hidden && LGS && LGS.juez && LGS.juez.pase) bajarLago(false); }, 60000);   // como mucho baja cada 5 minutos
if (LGS && LGS.juez && !LGS.fija && !LGS.juez.pase) { LGS = null; lgGuardar(); }   // sesión de antes de entrar con DNI
bajarLago(true);
if (LGS && LGS.juez && LG) lgPintar();

// Pantalla de inicio: con jueces, solo la casilla del DNI; sin jueces, el bloque gris del que controla. En río, como siempre.
function lgInicio() {
  var jz = lgActivo() && lgHayJueces();
  Array.prototype.forEach.call(el('pInicio').children, function (x) {
    if (x.tagName === 'H1' || x.id === 'mInicio') return;
    x.style.display = (x.id === 'pInicioJuez') === jz ? '' : 'none';
  });
  el('ljSeguir').style.display = LGJ && LGJ.juez ? '' : 'none';
  if (LGJ && LGJ.juez) el('ljSeguir').textContent = '▶ CONTINUAR COMO ' + LGJ.juez.n;
  if (!lgActivo() || jz) return;
  var lb = document.querySelectorAll('#pInicio .fila label');
  el('bEscMia').textContent = '📷 ESCANEAR EL BLOQUE GRIS DE SU PLICA';
  if (lb[0]) lb[0].textContent = 'SU DORSAL';
  if (lb[1]) lb[1].textContent = 'CÓDIGO DE CONTROL (bloque gris)';
}
lgInicio();
