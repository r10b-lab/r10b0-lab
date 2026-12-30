/* Service worker PROPIO del laboratorio (alcance: esta carpeta). Guarda la página y los archivos locales (incluido el runtime de ONNX) para probar el modo sin conexión.
   No guarda modelos (están en IndexedDB) ni fotos. No tiene relación con el sw.js del sitio. */
var V="r10b0-v7",SHELL=["./","index.html","lab.js","worker.js","clasico.js","sha256.js","modelos.json"];
/* Runtime de ONNX (versión fija en la ruta): se PRECARGA al instalar. Si una descarga falla NO se aborta la instalación (el laboratorio sigue funcionando), pero el fallo queda REGISTRADO (ver INFORME). */
var ORT=["ort/1.22.0/ort.wasm.min.js","ort/1.22.0/ort-wasm-simd-threaded.mjs","ort/1.22.0/ort-wasm-simd-threaded.wasm"];
/* Informe de la precarga: se guarda en una caché APARTE (su nombre no empieza con «r10b0-», así que el borrado de versiones viejas no la toca) y se puede leer con fetch("lab-sw-estado.json") desde la página, o en la consola del service worker. */
var EST="lab-r10b0-estado",CLAVE="lab-sw-estado.json";
function nada(){}
function json(o,status){return new Response(JSON.stringify(o,null,1),{status:status||200,headers:{"Content-Type":"application/json; charset=utf-8"}});}
function sinConexion(){return new Response("Sin conexión y sin copia en caché",{status:504,statusText:"Sin conexion y sin copia en cache",headers:{"Content-Type":"text/plain; charset=utf-8"}});}
function guardarInforme(rep){return caches.open(EST).then(function(c){return c.put(CLAVE,json(rep));});}
function leerInforme(){return caches.open(EST).then(function(c){return c.match(CLAVE);}).then(function(r){return r||json({error:"sin informe de precarga"},404);}).catch(function(){return json({error:"sin informe de precarga"},404);});}
self.addEventListener("install",function(e){
  var rep={cache:V,fecha:new Date().toISOString(),shell:SHELL.length,descargados:[],fallidos:[],completo:false};
  e.waitUntil(caches.open(V).then(function(c){
    return c.addAll(SHELL).then(function(){
      return Promise.all(ORT.map(function(u){return c.add(u).then(function(){rep.descargados.push(u);},function(err){var m=String(err&&err.message||err);rep.fallidos.push({archivo:u,error:m});console.warn("[lab-sw "+V+"] PRECARGA FALLIDA: "+u+" · "+m);});}));
    });
  }).then(function(){
    rep.completo=rep.fallidos.length===0;
    console[rep.completo?"log":"warn"]("[lab-sw "+V+"] precarga ORT: "+rep.descargados.length+" descargados, "+rep.fallidos.length+" fallidos"+(rep.completo?"":" → el runtime se guardará la primera vez que se use con conexión"));
    return guardarInforme(rep).catch(function(err){console.warn("[lab-sw "+V+"] no se pudo guardar el informe: "+(err&&err.message||err));});
  }).then(function(){return self.skipWaiting();}));});
function avisar(){/* avisa a las páginas abiertas (el laboratorio puede ignorarlo; no depende de esto) */
  return leerInforme().then(function(r){return r.json();}).then(function(rep){return self.clients.matchAll({includeUncontrolled:true}).then(function(l){l.forEach(function(cl){cl.postMessage({tipo:"lab-sw-precarga",informe:rep});});});}).catch(nada);}
self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n.indexOf("r10b0-")===0&&n!==V;}).map(function(n){return caches.delete(n);}));}).then(function(){return self.clients.claim();}).then(avisar));});
self.addEventListener("fetch",function(e){
  var u=new URL(e.request.url);if(e.request.method!=="GET")return;
  if(u.hostname==="huggingface.co"||u.hostname.indexOf("hf.co")>=0||u.hostname.indexOf("xethub")>=0)return;/* modelos: nunca por aquí */
  if(u.origin!==location.origin)return;/* el runtime es local (mismo origen): no se guarda nada de otros dominios */
  if(u.pathname.slice(-CLAVE.length-1)==="/"+CLAVE){e.respondWith(leerInforme());return;}/* informe de la precarga */
  var ort=u.pathname.indexOf("/ort/")>=0;
  var fondo=Promise.resolve();/* trabajo en segundo plano (guardar/revalidar); se completa dentro de la cadena de abajo */
  var resp=caches.open(V).then(function(c){return c.match(e.request,{ignoreSearch:true}).then(function(hit){
    if(hit&&ort)return hit;/* runtime versionado: primero la caché, sin volver a bajar 11 MB; la página verifica su SHA-256 */
    var net=fetch(e.request);
    /* sólo respuestas propias, correctas, completas y sin redirección */
    fondo=net.then(function(r){if(r&&r.ok&&r.type==="basic"&&!r.redirected&&e.request.headers.get("range")==null)return c.put(e.request,r.clone());}).catch(nada);
    if(hit)return hit;/* con copia: se responde ya y se revalida detrás */
    return net.catch(sinConexion);/* sin copia y sin red: SIEMPRE una Response válida (504), nunca undefined */
  });});
  /* Las DOS llamadas se hacen aquí, de forma SÍNCRONA, mientras el evento está activo (antes de cualquier operación asíncrona). waitUntil mantiene vivo el service worker hasta que termine el guardado en segundo plano. */
  e.respondWith(resp);
  e.waitUntil(resp.then(function(){return fondo;}).catch(nada));
});
