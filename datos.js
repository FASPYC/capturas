// ================= FASPYC CAPTURAS · datos.js =================
// Guarda en el móvil, envía al receptor cuando hay cobertura, sin perder ni duplicar nada,
// y comprueba el reloj del móvil con la hora oficial.
var RECEPTOR = 'https://script.google.com/macros/s/AKfycbxpoXrTc3w7z704OfIYN96cKWFWS-6ygJf38vIv11rHIrRFhisT33e6V3ksPtqx6geN/exec';   // RECEPTOR SALMONIDOS (SALMONIDOS MANGAS)

// ---------- Almacén del móvil ----------
function lsGet(k, def) { try { var t = localStorage.getItem(k); return t ? JSON.parse(t) : def; } catch (e) { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function nuevoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function p2(x) { return (x < 10 ? '0' : '') + x; }
function horaTxt(ts) { var d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
function puntosDe(m) { var n = Number(m); return n === 0 ? 15 : (n * n * n) / 100 + 300; }

// Marca propia de este móvil (una plica solo puede usarse en un móvil)
var MOVIL = lsGet('fc_movil', '');
if (!MOVIL) { MOVIL = 'M' + nuevoId(); lsSet('fc_movil', MOVIL); }

var cola = lsGet('fc_cola', []);          // pendientes de enviar, en orden
var caps = lsGet('fc_caps', []);          // capturas de este móvil (para el historial, editar y el resumen)
var rechazadas = lsGet('fc_rech', []);    // envíos que el receptor no aceptó (con su motivo)
var enviando = false, hayRed = navigator.onLine, reintento = null;

function guardarTodo() { lsSet('fc_cola', cola); lsSet('fc_caps', caps); lsSet('fc_rech', rechazadas); }

// ---------- Reloj ----------
function desfaseActual() {
  var r = lsGet('fc_reloj', null);
  return (r && r.des !== null && Date.now() - r.cuando < 48 * 3600 * 1000) ? r.des : null;
}
function fijarReloj(horaOficial, t0, t1) {
  if (!horaOficial || t1 - t0 > 10000) return;          // si la respuesta tardó mucho, no es fiable
  lsSet('fc_reloj', { des: Math.round(horaOficial - (t0 + t1) / 2), cuando: Date.now() });
}

// ---------- Añadir a la cola (captura, encuentro, corrección, bonificación, incidencia) ----------
function encolar(item) {
  item.id = item.id || nuevoId();
  item.ts = item.ts || Date.now();          // HORA DEL MÓVIL en el momento de pulsar
  item.desfase = desfaseActual();
  item.movil = MOVIL;
  item.cuando = Date.now();                 // cuándo se hace (en una corrección, «ts» es la hora de la captura)
  cola.push(item);
  guardarTodo();
  pintarEstado();
  enviarCola();
  return item;
}

// ---------- Envío ----------
function llamar(cuerpo, alAcabar) {
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var tiempo = setTimeout(function () { if (ctrl) ctrl.abort(); }, (cuerpo.items && cuerpo.items[0] && cuerpo.items[0].foto) ? 60000 : 30000);
  var t0 = Date.now();
  fetch(RECEPTOR, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(cuerpo), signal: ctrl ? ctrl.signal : undefined
  }).then(function (r) { return r.json(); })
    .then(function (r) { clearTimeout(tiempo); fijarReloj(r.hora, t0, Date.now()); alAcabar(r); })
    .catch(function () { clearTimeout(tiempo); alAcabar(null); });
}

function enviarCola() {
  if (enviando || !cola.length) return;
  enviando = true;
  var lote = pmLote();                                               // permiso.js: cada foto va sola
  var des = desfaseActual();
  lote.forEach(function (it) { if (it.desfase === null && des !== null) it.desfase = des; });
  llamar({ accion: 'lote', items: lote }, function (r) {
    enviando = false;
    if (!r || !r.ok || !r.resultados) {
      hayRed = false; pintarEstado();
      clearTimeout(reintento); reintento = setTimeout(enviarCola, 15000);
      return;
    }
    hayRed = true;
    r.resultados.forEach(function (res) {
      if (!res.ok && res.reintentar) return;                         // se queda en la cola
      cola = cola.filter(function (c) { return c.id !== res.id; });
      caps.forEach(function (c) { if (c.id === res.id) c.est = res.ok ? 'OK' : 'NO'; });
      var it = lote.filter(function (x) { return x.id === res.id; })[0] || {};
      if (pmRespuesta(res, it)) return;                              // fase cerrada: necesita permiso del director
      if (!res.ok) {
        rechazadas.push(horaTxt(it.ts || Date.now()) + ' · dorsal ' + (it.pescador || '') + ' · ' + (it.medida !== undefined ? it.medida : it.tipo) + ' → ' + (res.texto || 'no aceptado'));
      }
    });
    guardarTodo();
    pintarEstado();
    if (typeof alCambiarDatos === 'function') alCambiarDatos();
    if (cola.length) setTimeout(enviarCola, 300);
  });
}

function comprobarReloj() {
  if (enviando || cola.length) return;
  llamar({ accion: 'hora', espera: pmEnEspera() }, function (r) { hayRed = !!(r && r.ok); pintarEstado(); if (r) pmDecididas(r.decididas); });
}

// ---------- Barra de estado ----------
function pintarEstado() {
  var red = document.getElementById('eRed'), pend = document.getElementById('ePend'), rel = document.getElementById('eReloj'), re = document.getElementById('rech');
  if (!red) return;
  var conRed = navigator.onLine && hayRed;
  red.className = conRed ? 'verde' : 'rosa';
  red.textContent = conRed ? 'CON COBERTURA' : 'SIN COBERTURA';
  pend.className = cola.length ? 'amar' : 'verde';
  pend.textContent = 'PENDIENTES DE ENVIAR: ' + cola.length;
  var des = desfaseActual();
  if (des === null) { rel.className = 'amar'; rel.textContent = 'Reloj del móvil sin comprobar (se comprobará solo al haber cobertura)'; }
  else if (Math.abs(des) < 60000) { rel.className = 'verde'; rel.textContent = 'Reloj del móvil comprobado'; }
  else { rel.className = 'amar'; rel.textContent = 'Reloj del móvil desfasado ' + Math.round(Math.abs(des) / 60000) + ' min (la hora se corrige sola)'; }
  if (rechazadas.length) {
    re.style.display = 'block';
    re.textContent = 'NO REGISTRADAS (avise al responsable):\n' + rechazadas.join('\n') + '\n(toque aquí para ocultar)';
  } else re.style.display = 'none';
}

// ---------- Plicas del campeonato (cifradas: cada una solo se abre con su dorsal y su código) ----------
var plicasApp = lsGet('fc_plicas', { version: '', lista: [], cuando: 0 });
var bajandoPlicas = false;

function bajarPlicas(forzar) {
  if (bajandoPlicas) return;
  if (!forzar && Date.now() - (plicasApp.cuando || 0) < 10 * 60000) return;   // como mucho cada 10 minutos
  bajandoPlicas = true;
  llamar({ accion: 'plicas' }, function (r) {
    bajandoPlicas = false;
    if (!r || !r.ok || !r.plicas) return;                                   // sin cobertura: se queda con lo que ya tenía
    hayRed = true;
    if (r.plicas.length || !plicasApp.lista.length) plicasApp = { version: r.version || '', lista: r.plicas, cuando: Date.now() };
    else plicasApp.cuando = Date.now();
    lsSet('fc_plicas', plicasApp);
    pintarEstado();
  });
}

function utf8(t) { return new TextEncoder().encode(t); }
function sha(bytes) { return crypto.subtle.digest('SHA-256', bytes).then(function (b) { return new Uint8Array(b); }); }
function unir(a, b) { var r = new Uint8Array(a.length + b.length); r.set(a, 0); r.set(b, a.length); return r; }

// Misma clave que en la hoja: SHA-256 repetido 300 veces sobre "código|sal"
function claveDe(codigo, sal) {
  var p = Promise.resolve(utf8(codigo + '|' + sal));
  for (var i = 0; i < 300; i++) p = p.then(sha);
  return p;
}

function descifrar(x, codigo, sal) {
  var datos = Uint8Array.from(atob(x), function (c) { return c.charCodeAt(0); });
  return claveDe(codigo, sal).then(function (k) {
    var bloques = [];
    for (var blk = 0; blk * 32 < datos.length; blk++) bloques.push(sha(unir(k, utf8(String(blk)))));
    return Promise.all(bloques);
  }).then(function (bl) {
    var out = new Uint8Array(datos.length);
    for (var i = 0; i < datos.length; i++) out[i] = datos[i] ^ bl[Math.floor(i / 32)][i % 32];
    return JSON.parse(new TextDecoder().decode(out));
  });
}

// Busca la plica de ese dorsal que se abre con ese código. Devuelve la plica o null.
function abrirPlica(dorsal, codigo) {
  var mias = plicasApp.lista.filter(function (p) { return Number(p.d) === Number(dorsal); });
  var i = 0;
  function siguiente() {
    if (i >= mias.length) return Promise.resolve(null);
    var p = mias[i++];
    return descifrar(p.x, String(codigo), p.s).then(function (pl) {
      return (pl && Number(pl.d) === Number(dorsal) && String(pl.k) === String(codigo)) ? pl : siguiente();
    }, siguiente);
  }
  return siguiente();
}
function hayPlicas() { return plicasApp.lista.length > 0; }

// ---------- Arranque ----------
window.addEventListener('online', function () { hayRed = true; pintarEstado(); enviarCola(); comprobarReloj(); bajarPlicas(true); });
window.addEventListener('offline', function () { hayRed = false; pintarEstado(); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) { enviarCola(); comprobarReloj(); bajarPlicas(false); } });
setInterval(function () { if (cola.length) enviarCola(); else comprobarReloj(); }, 60000);
document.addEventListener('DOMContentLoaded', function () {
  var re = document.getElementById('rech');
  if (re) re.addEventListener('click', function () { rechazadas = []; guardarTodo(); pintarEstado(); });
  pintarEstado();
  if (cola.length) enviarCola(); else comprobarReloj();
  bajarPlicas(true);
});
