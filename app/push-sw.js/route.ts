// ─── Service Worker für Web-Push (18.12., Vision Control als Handy-App) ─────────────────────────────────────────────────────────────
// Bewusst MINIMAL: nur `push` (Hinweis zeigen) und `notificationclick` (den Pfad in der App öffnen). KEIN Offline-Cache und KEIN `fetch`-
// Handler — der Worker fängt keine Anfrage ab, also bleiben Build-Kennung (BauWache), Sitzung und ETags genau wie ohne ihn.
// Ausgeliefert als Route (nicht aus public/): feste Köpfe, nie aus einem Zwischenspeicher. Liegt hinter der Sitzung wie jede Seite — der
// Browser lädt und aktualisiert ihn mit dem Sitzungs-Cookie; ohne Sitzung bleibt schlicht der installierte Stand (er trägt keine Daten).
// Der Inhalt eines Hinweises kommt verschlüsselt vom Server (fester neutraler Satz + Pfad, lib/push/regeln.ts); geöffnet wird NUR ein
// Pfad unter /os auf der eigenen Adresse — alles andere führt auf /os.

export const dynamic = 'force-dynamic';

const WORKER = `'use strict';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
function pfad(l) { return typeof l === 'string' && /^\\/os(?:[\\/?#]|$)/.test(l) && l.indexOf('//') < 0 ? l : '/os'; }
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  var titel = typeof d.titel === 'string' && d.titel ? d.titel.slice(0, 60) : 'MAKE OS';
  var text = typeof d.text === 'string' ? d.text.slice(0, 160) : '';
  e.waitUntil(self.registration.showNotification(titel, { body: text, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'make-os', renotify: true, data: { link: pfad(d.link) } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var ziel = pfad(e.notification.data && e.notification.data.link);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (fenster) {
    for (var i = 0; i < fenster.length; i++) {
      var f = fenster[i];
      if (new URL(f.url).origin === self.location.origin && 'focus' in f) { if ('navigate' in f) { f.navigate(ziel); } return f.focus(); }
    }
    return self.clients.openWindow(ziel);
  }));
});
`;

export function GET() {
  return new Response(WORKER, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Service-Worker-Allowed': '/',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
