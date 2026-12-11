// ================= FASPYC CAPTURAS · datos.js =================
// Guarda en el móvil, envía al receptor cuando hay cobertura, sin perder ni duplicar nada,
// y comprueba el reloj del móvil con la hora oficial.
var RECEPTOR = 'https://script.google.com/macros/s/AKfycbzrvAjLz6q9Umw0Y03xGbNZ5GCRxcLoS79uUqGBshqr8DjWvLS7HtJJ6TAWsiGTSwiTQQ/exec';

// ---------- Almacén del móvil ----------
function lsGet(k, def) { try { var t = localStorage.getItem(k); return t ? JSON.parse(t) : def; } catch (e) { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function nuevoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function p2(x) { return (x < 10 ? '0' : '') + x; }
function horaTxt(ts) { var d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
function puntosDe(m) { var n = Number(m); return n === 0 ? 15 : (n * n * n) / 100 + 300; }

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
  cola.push(item);
  guardarTodo();
  pintarEstado();
  enviarCola();
  return item;
}

// ---------- Envío ----------
function llamar(cuerpo, alAcabar) {
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var tiempo = setTimeout(function () { if (ctrl) ctrl.abort(); }, 30000);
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
  var lote = cola.slice(0, 40);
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
      if (!res.ok) {
        var it = lote.filter(function (x) { return x.id === res.id; })[0] || {};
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
  llamar({ accion: 'hora' }, function (r) { hayRed = !!(r && r.ok); pintarEstado(); });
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

// ---------- Arranque ----------
window.addEventListener('online', function () { hayRed = true; pintarEstado(); enviarCola(); comprobarReloj(); });
window.addEventListener('offline', function () { hayRed = false; pintarEstado(); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) { enviarCola(); comprobarReloj(); } });
setInterval(function () { if (cola.length) enviarCola(); else comprobarReloj(); }, 60000);
document.addEventListener('DOMContentLoaded', function () {
  var re = document.getElementById('rech');
  if (re) re.addEventListener('click', function () { rechazadas = []; guardarTodo(); pintarEstado(); });
  pintarEstado();
  if (cola.length) enviarCola(); else comprobarReloj();
});
