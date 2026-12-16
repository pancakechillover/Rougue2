/// <reference lib="webworker" />
import { precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';

// `declare let` only promises a type at compile time; it creates no binding at
// runtime, so every `_self` below would throw "ReferenceError: _self is not
// defined" as soon as the worker evaluates. Alias the real global instead.
const _self = self as unknown as ServiceWorkerGlobalScope;

// Workbox injects the precache manifest by replacing the literal text
// `self.__WB_MANIFEST`, with no notion of variable boundaries. Because the rest
// of this file refers to the global as `_self`, that replacement matches the
// tail of `_self.__WB_MANIFEST` and leaves the leading underscore behind,
// emitting `_[...]` -- a subscript on an undeclared `_`. The script then throws
// a ReferenceError while it is being evaluated, the worker goes straight from
// new to redundant, and nothing is ever installed: no precache, no offline
// shell, no push. Read the manifest through the real global so the placeholder
// survives injection intact.
const precacheManifest = (
  self as unknown as { __WB_MANIFEST: Array<string | PrecacheEntry> }
).__WB_MANIFEST;

precacheAndRoute(precacheManifest);

_self.addEventListener('install', () => {
  _self.skipWaiting();
});

_self.addEventListener('activate', (event) => {
  event.waitUntil(_self.clients.claim());
});

_self.addEventListener('push', (event) => {
  if (event.data) {
    try {
      const data = event.data.json();
      
      const options = {
        body: data.body || "New update from Scholar's Dungeon",
        icon: '/pwa-icon.svg',
        badge: '/pwa-icon.svg',
        vibrate: [100, 50, 100],
        data: data.data,
        tag: 'dungeon-notification', // Group notifications
        renotify: true,
        actions: [
          { action: 'open', title: 'Back to Dungeon' }
        ]
      };

      event.waitUntil(
        _self.registration.showNotification(data.title || 'Dungeon Alert', options)
          .catch(err => console.error('[Service Worker] Failed to show notification:', err))
      );
    } catch (e) {
      console.error('[Service Worker] Error parsing push data:', e);
      // Fallback for non-JSON data
      const text = event.data.text();
      event.waitUntil(
        _self.registration.showNotification('Dungeon Alert', { body: text })
      );
    }
  } else {
    console.warn('[Service Worker] Push event but no data.');
  }
});

_self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    _self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (clientList.length > 0) {
        return clientList[0].focus();
      }
      return _self.clients.openWindow('/');
    })
  );
});

_self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    _self.skipWaiting();
    return;
  }
  if (event.data && event.data.type === 'TEST_NOTIFICATION_SW') {
    _self.registration.showNotification('Scholar\'s Dungeon', {
      body: 'Service Worker thread notification test successful!',
      icon: '/pwa-icon.svg',
      tag: 'test-thread'
    });
  }
});
