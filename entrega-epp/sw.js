/* Entrega de EPP — app sin señal: guarda la app en el teléfono para que abra sin internet.
   Solo maneja los archivos de su carpeta (y las 2 librerías de cdnjs); las llamadas a Google pasan directo. */
var V="2ffa13d0a8",C="epp-app-"+V;
var FILES=["./","index.html","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png"];
var EXT=["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js","https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"];
var SCOPE=new URL("./",self.location).href;
self.addEventListener("install",function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(FILES.map(function(f){return new Request(f,{cache:"reload"})})).then(function(){return Promise.all(EXT.map(function(u){return fetch(u,{mode:"cors",cache:"reload"}).then(function(r){if(r.ok)return c.put(u,r)}).catch(function(){})}))})}).then(function(){return self.skipWaiting()}))});
/* la primera vez en cada teléfono: si el Bloc de notas (raíz del sitio) abrió esta dirección por error, se recarga una vez.
   Nuestra página contesta «epp-app» y no se recarga; una página que no contesta, sí. */
var WHO={};self.addEventListener("message",function(e){if(e.data==="epp-app"&&e.source)WHO[e.source.id]=1});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(ks){var first=ks.indexOf("eppmarca")<0;return Promise.all(ks.filter(function(k){return k.indexOf("epp-app-")===0&&k!==C}).map(function(k){return caches.delete(k)})).then(function(){return self.clients.claim()}).then(function(){if(!first)return;return caches.open("eppmarca").then(function(){return self.clients.matchAll({type:"window",includeUncontrolled:true})}).then(function(cs){cs=cs.filter(function(c){return c.url.indexOf(SCOPE)===0});cs.forEach(function(c){try{c.postMessage("epp-who")}catch(x){}});return new Promise(function(r){setTimeout(r,2500)}).then(function(){cs.forEach(function(c){if(!WHO[c.id]&&c.navigate)c.navigate(c.url).catch(function(){})})})})})}))});
self.addEventListener("fetch",function(e){var r=e.request;if(r.method!=="GET")return;var u=r.url;
if(u.indexOf(SCOPE)===0){e.respondWith(caches.open(C).then(function(c){return c.match(r.mode==="navigate"?"./":r,{ignoreSearch:true}).then(function(m){return m||fetch(r).catch(function(){return c.match("./")})})}));return}
if(EXT.indexOf(u)>=0)e.respondWith(caches.open(C).then(function(c){return c.match(u).then(function(m){return m||fetch(r)})}))});
