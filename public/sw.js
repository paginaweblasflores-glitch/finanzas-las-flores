// Service worker: hace instalable la aplicación. No guarda páginas en caché (los datos siempre vienen
// frescos del servidor); si se abre sin internet, muestra un aviso en vez de la página de error del navegador.
// Los borradores de lo que se está llenando se guardan aparte, en el equipo.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

const SIN_CONEXION = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sin conexión · Las Flores</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#151419;color:#fbfbfb;font-family:system-ui,sans-serif;text-align:center;padding:24px">
<div><h1 style="font-size:20px;margin:0 0 8px">Sin conexión a internet</h1><p style="color:#a8a29e;margin:0 0 20px;max-width:340px">Lo que estabas llenando está guardado en este equipo. Vuelve a intentar cuando tengas señal.</p>
<button onclick="location.reload()" style="background:#f56e0f;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-size:15px">Reintentar</button></div></body></html>`

self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return
  e.respondWith(fetch(e.request).catch(() => new Response(SIN_CONEXION, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
})
