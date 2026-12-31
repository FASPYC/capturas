// ================= FASPYC CAPTURAS · permiso.js =================
// RÍO, FASE CERRADA: corregir o borrar necesita permiso del director y una FOTO DE LA PLICA.
// Lo que llega tarde (capturas y encuentros) queda en espera de su permiso. Aquí se ve cómo va cada cosa.
var permisos = lsGet('fc_permisos', []);   // { id, tipo, est: 'FOTO' | 'ESP' | 'SI' | 'NO', corrige, medida, de, ts, fase, manga, control, pescador }
var fotoLista = null;                      // { id, foto } hecha y sin enviar

(function () {
  var caja = document.createElement('div');
  caja.id = 'permisos';
  var re = document.getElementById('rech');
  re.parentNode.insertBefore(caja, re.nextSibling);
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'pmFoto'; inp.style.display = 'none';
  inp.setAttribute('capture', 'environment');
  document.body.appendChild(inp);
  caja.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var p = pmDe(b.getAttribute('data-id')), q = b.getAttribute('data-q');
    if (q === 'vistos') { permisos = permisos.filter(function (x) { return x.est === 'FOTO' || x.est === 'ESP'; }); return pmGuardar(); }
    if (!p) return;
    if (q === 'foto') { inp.value = ''; inp.setAttribute('data-id', p.id); inp.click(); }
    if (q === 'enviar' && fotoLista && fotoLista.id === p.id) pmEnviar(p);
    if (q === 'dejar') { pmDeshacer(p); permisos = permisos.filter(function (x) { return x !== p; }); fotoLista = null; pmGuardar(); }
  });
  inp.addEventListener('change', function () {
    var f = inp.files[0], id = inp.getAttribute('data-id');
    if (!f) return;
    pmReducir(f).then(function (foto) { fotoLista = { id: id, foto: foto }; pmPintar(); },
      function () { alert('No se ha podido leer la foto. Hágala otra vez.'); });
  });
  pmPintar();
})();

function pmDe(id) { return permisos.filter(function (x) { return x.id === id; })[0]; }
function pmGuardar() { lsSet('fc_permisos', permisos); pmPintar(); }

// Foto en JPEG legible y ligera (como mucho 220.000 letras)
function pmReducir(archivo) {
  return new Promise(function (ok, mal) {
    var img = new Image(), url = URL.createObjectURL(archivo);
    img.onerror = mal;
    img.onload = function () {
      var lado = 1400, cal = 0.75, t = '';
      for (var i = 0; i < 8; i++) {
        var k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        t = c.toDataURL('image/jpeg', cal).split(',')[1];
        if (t.length <= 220000) break;
        lado = Math.round(lado * 0.85); cal = Math.max(0.5, cal - 0.07);
      }
      URL.revokeObjectURL(url);
      if (t.length > 220000) mal(); else ok(t);
    };
    img.src = url;
  });
}

function pmEnviar(p) {
  if (!pmGuardaFoto(p.id, fotoLista.foto)) { alert('No queda sitio en el móvil para otra foto. Espere a tener cobertura y que se envíe la anterior.'); return; }
  p.est = 'ESP'; fotoLista = null; pmGuardar();
  encolar({ id: p.id, tipo: 'solicitud', corrige: p.corrige, medida: p.medida, ts: p.ts, fase: p.fase, manga: p.manga, control: p.control, pescador: p.pescador });
}

// La captura vuelve a verse como estaba
function pmDeshacer(p) {
  caps.forEach(function (c) { if (c.id === p.corrige) c.anul = false; if (c.id === p.id) c.anul = true; });
  guardarTodo();
  if (typeof alCambiarDatos === 'function') alCambiarDatos();
}

// ---------- Lo llama datos.js ----------
// Lote a enviar: cada foto va sola. Las incidencias con foto, al final: nunca retrasan una captura
function pmLote() {
  var cola = window.cola.filter(function (x) { return !x.conFoto; });
  if (!cola.length) { var f = window.cola[0]; return [Object.assign({}, f, { foto: lsGet('fc_foto_' + f.id, '') })]; }
  if (cola[0].tipo === 'solicitud') return [Object.assign({}, cola[0], { foto: lsGet('fc_foto_' + cola[0].id, '') })];
  var l = [];
  for (var i = 0; i < cola.length && l.length < 40 && cola[i].tipo !== 'solicitud'; i++) l.push(cola[i]);
  return l;
}
// true si la respuesta es de las que piden permiso
function pmRespuesta(res, it) {
  if (it.tipo === 'solicitud' || it.conFoto) { try { localStorage.removeItem('fc_foto_' + it.id); } catch (e) {} }
  if (it.tipo === 'correccion' && res.ok) {        // la captura aún estaba en espera (o la fase abierta): se ha cambiado sin más
    permisos = permisos.filter(function (x) { return x.id !== it.corrige; });
    if (res.espera) it = Object.assign({}, it, { tipo: 'captura', corrige: '' });
    pmGuardar();
  }
  if (it.tipo === 'correccion' && !res.ok && !res.foto) {
    var q = pmDe(it.corrige);
    if (q && q.est === 'FOTO') {                   // corrige otra vez algo que aún no tiene foto: es la misma petición, con la última medida
      if (fotoLista && fotoLista.id === q.id) fotoLista.id = it.id;
      q.id = it.id; q.medida = it.medida;
      pmGuardar();
      return true;
    }
    if (it.fase) pmDeshacer(it);                   // rechazada: en el móvil se sigue viendo lo que hay en la hoja
    return false;
  }
  var p = pmDe(it.id);
  if (!res.ok && !res.foto) { if (p) { pmDeshacer(p); permisos = permisos.filter(function (x) { return x !== p; }); pmGuardar(); } return false; }
  if (!res.foto && !res.espera) return false;
  if (!p) {
    var o = caps.filter(function (c) { return c.id === it.corrige; })[0];
    p = { id: it.id, tipo: it.tipo === 'solicitud' ? 'correccion' : it.tipo, corrige: it.corrige || '', medida: it.medida, de: o ? o.m : '', ts: it.ts,
          fase: it.fase, manga: it.manga, control: it.control, pescador: it.pescador };
    permisos.push(p);
  }
  p.est = res.foto ? 'FOTO' : 'ESP';
  if (res.seguidas) p.seg = true;
  if (res.fuera) p.fuera = true;
  pmGuardar();
  return true;
}
function pmEnEspera() { return permisos.filter(function (p) { return p.est === 'ESP'; }).map(function (p) { return p.id; }); }
function pmDecididas(d) {
  var hay = false;
  Object.keys(d || {}).forEach(function (id) {
    var p = pmDe(id); if (!p || p.est !== 'ESP') return;
    p.est = d[id]; hay = true;
    if (p.est === 'NO' && p.corrige) pmDeshacer(p);
  });
  if (hay) pmGuardar();
}

// ---------- Lo que ve el control ----------
function pmPintar() {
  var c = document.getElementById('permisos'); if (!c) return;
  var h = '', txt = function (m) { m = String(m).toUpperCase(); return m === '0' ? 'T' : (m === 'P' ? 'P' : m + ' cm'); };
  var que = function (p) {
    return 'D. ' + p.pescador + ' · fase ' + p.fase + ' · ' + horaTxt(p.ts) + ' · ' +
      (p.tipo === 'encuentro' ? 'encuentro' : !p.corrige ? txt(p.medida) : String(p.medida).toUpperCase() === 'BORRAR' ? 'borrar ' + txt(p.de) : txt(p.de) + ' → ' + txt(p.medida));
  };
  permisos.forEach(function (p) {
    if (p.est !== 'FOTO') return;
    var mia = fotoLista && fotoLista.id === p.id;
    h += '<div class="msg rosa" style="display:block"><b>FASE CERRADA · CORRECCIÓN SIN HACER</b>\n' + que(p) + '\nNecesita el permiso del director. Haga una foto de la plica en la que se lea bien esa captura.' +
      (mia ? '<img src="data:image/jpeg;base64,' + fotoLista.foto + '" style="width:100%;border-radius:8px;margin-top:6px">' +
             '<button data-q="enviar" data-id="' + p.id + '" style="background:#38761d">SE LEE BIEN · PEDIR PERMISO</button>' : '') +
      '<button data-q="foto" data-id="' + p.id + '" class="' + (mia ? 'blanco' : 'azul2') + '">📷 ' + (mia ? 'REPETIR LA FOTO' : 'FOTO DE LA PLICA') + '</button>' +
      '<button data-q="dejar" data-id="' + p.id + '" class="blanco">DEJAR LA CAPTURA COMO ESTABA</button></div>';
  });
  var grupo = function (est, clase, titulo, seg) {
    var l = permisos.filter(function (p) { return p.est === est && (est !== 'ESP' || (p.fuera ? 'F' : p.seg ? 'S' : '') === (seg || '')); });
    if (!l.length) return;
    h += '<div class="msg ' + clase + '" style="display:block"><b>' + titulo + '</b>\n' + l.map(que).join('\n') + '</div>';
  };
  grupo('ESP', 'rosa', '3 CAPTURAS EN 1 MINUTO · NO REGISTRADAS</b>\nNecesitan el permiso del director. Ya se le ha pedido:<b>', 'S');
  grupo('ESP', 'rosa', 'LA MANGA HA TERMINADO · NO REGISTRADAS</b>\nLas capturas grabadas no se registrarán sin la comunicación de la incidencia y permiso del director.\nPulse «✍ ESCRIBIR INCIDENCIA». El permiso ya se le ha pedido:<b>', 'F');
  grupo('ESP', 'amar', 'EN ESPERA DEL PERMISO DEL DIRECTOR');
  grupo('SI', 'verde', '✔ AUTORIZADO POR EL DIRECTOR');
  grupo('NO', 'rosa', '✖ EL DIRECTOR NO LO HA AUTORIZADO');
  if (permisos.some(function (p) { return p.est === 'SI' || p.est === 'NO'; })) h += '<button data-q="vistos" class="blanco">ENTENDIDO</button>';
  c.innerHTML = h;
}

// ================= FOTO EN LAS INCIDENCIAS (río y lago) =================
var fotoInc = '';                          // foto de la incidencia que se está escribiendo

// Guarda una foto dejando siempre sitio en el móvil para las capturas
function pmGuardaFoto(id, foto) {
  var ok = lsSet('fc_foto_' + id, foto) && lsSet('fc_hueco', new Array(300001).join('x'));
  try { localStorage.removeItem('fc_hueco'); if (!ok) localStorage.removeItem('fc_foto_' + id); } catch (e) {}
  return ok;
}
function pmIncPintar() {
  document.querySelectorAll('.incF').forEach(function (c) {
    c.innerHTML = (fotoInc ? '<img src="data:image/jpeg;base64,' + fotoInc + '" style="width:100%;border-radius:10px;margin-top:8px">' : '') +
      '<button data-q="poner" class="azul2">📷 ' + (fotoInc ? 'CAMBIAR LA FOTO' : 'AÑADIR FOTO') + '</button>' +
      (fotoInc ? '<button data-q="quitar" class="blanco">QUITAR LA FOTO</button>' : '');
  });
}
// Pone la incidencia en la cola, con su foto si la lleva. false si no cabe la foto (no se envía nada)
function pmIncidencia(item) {
  if (fotoInc) {
    item.id = nuevoId();
    if (!pmGuardaFoto(item.id, fotoInc)) { alert('No queda sitio en el móvil para la foto. Quítela y envíe solo el texto, o espere a tener cobertura.'); return false; }
    item.conFoto = true;
  }
  encolar(item);
  fotoInc = ''; pmIncPintar();
  return true;
}
(function () {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'incArch'; inp.style.display = 'none';
  document.body.appendChild(inp);
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.incF button') : null; if (!b) return;
    if (b.getAttribute('data-q') === 'quitar') { fotoInc = ''; pmIncPintar(); } else { inp.value = ''; inp.click(); }
  });
  inp.addEventListener('change', function () {
    if (!inp.files[0]) return;
    pmReducir(inp.files[0]).then(function (f) { fotoInc = f; pmIncPintar(); }, function () { alert('No se ha podido leer la foto. Hágala otra vez.'); });
  });
  pmIncPintar();
})();