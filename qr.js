// ================= FASPYC CAPTURAS · qr.js =================
// Lector de QR con la cámara (funciona sin cobertura) y lectura de la plica.
var escActivo = false, escStream = null;

function escanearQR(alLeer) {
  var esc = document.getElementById('escaner'), vid = document.getElementById('vid');
  var cv = document.getElementById('cv'), msg = document.getElementById('escMsg');
  esc.style.display = 'block';
  msg.textContent = 'Apunte la cámara al QR de la plica';
  if (typeof jsQR === 'undefined') {
    msg.textContent = 'El lector de QR no está cargado todavía.\nAbra la app una vez con cobertura, o escriba los datos a mano.';
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    msg.textContent = 'Este móvil no permite usar la cámara aquí.\nEscriba los datos a mano.';
    return;
  }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    .then(function (s) {
      escStream = s; vid.srcObject = s; vid.setAttribute('playsinline', 'true'); vid.play();
      escActivo = true;
      var ctx = cv.getContext('2d', { willReadFrequently: true });
      (function buscar() {
        if (!escActivo) return;
        if (vid.readyState === vid.HAVE_ENOUGH_DATA) {
          var f = Math.min(1, 640 / vid.videoWidth);
          cv.width = Math.round(vid.videoWidth * f); cv.height = Math.round(vid.videoHeight * f);
          ctx.drawImage(vid, 0, 0, cv.width, cv.height);
          var img = ctx.getImageData(0, 0, cv.width, cv.height);
          var code = jsQR(img.data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
          if (code && code.data) { cerrarEscaner(); if (navigator.vibrate) navigator.vibrate(150); alLeer(code.data); return; }
        }
        requestAnimationFrame(buscar);
      })();
    })
    .catch(function () {
      msg.textContent = 'No se pudo abrir la cámara.\nPermita el uso de la cámara a esta app, o escriba los datos a mano.';
    });
}

function cerrarEscaner() {
  escActivo = false;
  if (escStream) { escStream.getTracks().forEach(function (t) { t.stop(); }); escStream = null; }
  document.getElementById('escaner').style.display = 'none';
}

// Lee el texto del QR y devuelve la plica (o null si no es una plica válida)
function leerPlica(texto) {
  try {
    var p = JSON.parse(texto);
    if (p && (p.t === 'P' || p.t === 'J') && Array.isArray(p.m) && p.m.length) return p;
  } catch (e) {}
  return null;
}

document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('bEscCancelar').addEventListener('click', cerrarEscaner);
});
