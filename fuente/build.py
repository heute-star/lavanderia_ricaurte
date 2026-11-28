#!/usr/bin/env python3
"""Arma la app publicable en ../sistema (GitHub Pages). Uso: python3 build.py"""
import os, shutil, json
R = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(R, '..', 'sistema')
VERSION = 'ricaurte-v2-5'
def leer(p): return open(os.path.join(R, p), encoding='utf-8').read()
ORDEN = ['js/supabase.js', 'js/config.js', 'js/ui.js', 'js/api.js', 'js/orden.js', 'js/vistas_empleada.js', 'js/vistas_admin.js', 'js/app.js']
js = '\n;\n'.join(leer(p) for p in ORDEN).replace('</script', '<\\/script')
html = leer('index.template.html').replace('/*CSS*/', leer('css/styles.css')).replace('/*JS*/', js)
os.makedirs(os.path.join(D, 'icons'), exist_ok=True)
open(os.path.join(D, 'index.html'), 'w', encoding='utf-8').write(html)
for f in ('icon-192.png', 'icon-512.png'): shutil.copy(os.path.join(R, 'icons', f), os.path.join(D, 'icons', f))
json.dump({"name": "Lavandería Ricaurte", "short_name": "Ricaurte", "start_url": "./", "scope": "./", "display": "standalone",
  "background_color": "#ffffff", "theme_color": "#0a5fbf", "lang": "es",
  "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]},
  open(os.path.join(D, 'manifest.webmanifest'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(os.path.join(D, 'sw.js'), 'w', encoding='utf-8').write("""/* Guarda la app para que abra rapido. Los datos siempre vienen de la base. */
var CACHE = '%s';
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(['./', './index.html', './manifest.webmanifest', './icons/icon-192.png']); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) { var c = r.clone(); caches.open(CACHE).then(function (ca) { ca.put(e.request, c); }); return r; }).catch(function () { return caches.match(e.request).then(function (r) { return r || caches.match('./index.html'); }); }));
});
""" % VERSION)
print('ok', len(html) // 1024, 'KB')
