/* App del capataz: abre sin internet. Versión v30 */
var V="ro-app-v30",SHELL=["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable.png"],
LIBS=["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js","https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js"];
self.addEventListener("install",function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(SHELL).then(function(){return Promise.all(LIBS.map(function(u){return fetch(u,{mode:"cors"}).then(function(r){if(r.ok)return c.put(u,r)}).catch(function(){})}))})}).then(function(){return self.skipWaiting()}))});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf("ro-app-")===0&&k!==V}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
function guarda(k,r){if(r&&(r.ok||r.type==="opaque")){var c=r.clone();caches.open(V).then(function(x){x.put(k,c)})}return r}
self.addEventListener("fetch",function(e){var r=e.request;if(r.method!=="GET")return;var u=new URL(r.url);if(u.origin===location.origin&&/^\/prevencion(\/|$)/.test(u.pathname))return;if(u.origin===location.origin&&/^\/hidrojet-(operador|supervisor)(\/|$)/.test(u.pathname))return;if(u.origin===location.origin&&/^\/entrega-epp(\/|$)/.test(u.pathname))return;/* Prevención, Hidrojet y Entrega de EPP tienen su propio service worker: no tocarlas (ver CLAUDE.md) */
if(u.origin===location.origin){
if(r.mode==="navigate"){e.respondWith(caches.match("index.html").then(function(c){var red=fetch(r,{cache:"no-store"}).then(function(n){if(n.ok&&/text\/html/.test(n.headers.get("content-type")||""))guarda("index.html",n);return n});if(c){red.catch(function(){});return c}return red}));return}
e.respondWith(caches.match(r,{ignoreSearch:true}).then(function(c){return c||fetch(r).then(function(n){return guarda(r,n)})}));return}
if(/(^|\.)cdnjs\.cloudflare\.com$|(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))e.respondWith(caches.match(r.url).then(function(c){return c||fetch(r).then(function(n){return guarda(r.url,n)})}))});
