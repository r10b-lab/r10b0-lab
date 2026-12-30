/* Service worker PROPIO del laboratorio (alcance: esta carpeta). Sólo guarda la página y los archivos locales (incluido el runtime de ONNX) para probar el modo sin conexión.
   No guarda modelos (están en IndexedDB) ni fotos. No tiene relación con el sw.js del sitio. */
var V="r10b0-v6",SHELL=["./","index.html","lab.js","worker.js","clasico.js","sha256.js","modelos.json"];
self.addEventListener("install",function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(SHELL);}).then(function(){return self.skipWaiting();}));});
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n.indexOf("r10b0-")===0&&n!==V;}).map(function(n){return caches.delete(n);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener("fetch",function(e){
  var u=new URL(e.request.url);if(e.request.method!=="GET")return;
  if(u.hostname==="huggingface.co"||u.hostname.indexOf("hf.co")>=0||u.hostname.indexOf("xethub")>=0)return;/* modelos: nunca por aquí */
  var propio=u.origin===location.origin;
  if(!propio)return;/* el runtime ahora es local (mismo origen): ya no se guarda nada de otros dominios */
  e.respondWith(caches.open(V).then(function(c){return c.match(e.request,{ignoreSearch:true}).then(function(hit){
    var net=fetch(e.request).then(function(r){/* sólo respuestas propias, correctas y sin redirección: una redirección al login de Access (otro origen) llega como "opaque"/"redirected" y NO debe pisar el archivo bueno */if(r&&r.ok&&r.type==="basic"&&!r.redirected&&e.request.headers.get("range")==null)c.put(e.request,r.clone());return r;}).catch(function(){return hit;});
    return hit&&propio?(net,hit):(hit||net);});}));});
