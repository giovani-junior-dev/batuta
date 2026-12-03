// Service worker do portal: mostra os avisos do vigia e, no toque, abre o projeto. Não guarda nada e não intercepta a rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// O endereço vem só do nome do projeto, sempre nesta origem e sem token: o portal já sabe abrir com o token que tem.
const caminho = (projeto) => (/^[a-z0-9][a-z0-9-]{0,40}$/.test(projeto || '') ? `/?abrir=${projeto}` : '/');

self.addEventListener('push', (e) => {
  let m = null;
  try { m = e.data.json(); } catch (x) { m = null; }
  if (!m || m.v !== 1) m = { titulo: 'Batuta', texto: '', projeto: null };
  e.waitUntil(self.registration.showNotification(String(m.titulo || 'Batuta'), {
    body: String(m.texto || ''), icon: '/marcas/batuta.svg', tag: m.id, data: { projeto: m.projeto },
    requireInteraction: m.gravidade === 'erro',
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(caminho(e.notification.data && e.notification.data.projeto), self.location.origin).href;
  e.waitUntil(self.clients.openWindow(url));
});
