/* Laboratorio R10-B.0 · quitafondos universal. Página independiente. Las fotos NUNCA salen del dispositivo. */
"use strict";
var LAB_VERSION="R10-B.0 · 2026-12-29";
var Q=new URLSearchParams(location.search);
var CATS=[
  {id:"pers",n:"Personas y cabello"},{id:"anim",n:"Animales y pelaje"},{id:"prod",n:"Productos y objetos"},
  {id:"plan",n:"Plantas y comida"},{id:"mult",n:"Varios sujetos"},{id:"fond",n:"Fondos complejos, parecidos o de bajo contraste"}];
var MANIFEST=null,DB=null,ENV=null,EVENTS=[],ABORT=false,CUR_WORKER=null,DLCTRL={};
var TIEMPOS={init:60000,load:600000,run:600000,probe:60000,dispose:30000};/* límites (ms) por tipo de mensaje al worker */
var MEMRE=/memory|alloc|OOM|out of|bad_alloc/i;
var PROTO=1;/* versión del protocolo página<->worker: debe coincidir con PROTO de worker.js */
document.addEventListener("securitypolicyviolation",function(e){log("csp",{directiva:e.violatedDirective,bloqueado:e.blockedURI,archivo:e.sourceFile,linea:e.lineNumber});});
var $=function(s,r){return (r||document).querySelector(s);};
function h(tag,attrs){var e=document.createElement(tag);if(attrs)for(var k in attrs){if(k==="class")e.className=attrs[k];else if(k==="html")e.innerHTML=attrs[k];else if(k.slice(0,2)==="on")e[k]=attrs[k];else e.setAttribute(k,attrs[k]);}
  (function add(list){for(var i=0;i<list.length;i++){var c=list[i];if(c==null)continue;if(Array.isArray(c)){add(c);continue;}e.appendChild(typeof c==="string"||typeof c==="number"?document.createTextNode(c):c);}})([].slice.call(arguments,2));return e;}
function fmtMB(b){return b==null?"?":(b/1048576).toFixed(1).replace(".",",")+" MB";}
function fmtMs(ms){return ms==null?"–":ms>=1000?(ms/1000).toFixed(2).replace(".",",")+" s":Math.round(ms)+" ms";}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function nextFrame(){return new Promise(function(r){requestAnimationFrame(function(){setTimeout(r,0);});});}
function isIOS(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);}

/* ---------- IndexedDB propia (r10b_lab): no toca ninguna otra base ---------- */
function openDb(){return new Promise(function(ok,ko){var r=indexedDB.open("r10b_lab",1);
  r.onupgradeneeded=function(){var d=r.result;d.createObjectStore("fotos",{keyPath:"slot"});d.createObjectStore("parts",{keyPath:"key"});d.createObjectStore("meta",{keyPath:"id"});d.createObjectStore("runs",{keyPath:"id"});d.createObjectStore("events",{autoIncrement:true});};
  r.onsuccess=function(){ok(r.result);};r.onerror=function(){ko(r.error);};});}
function idb(store,mode,fn){return new Promise(function(ok,ko){var t=DB.transaction(store,mode),s=t.objectStore(store),rq=fn(s);t.oncomplete=function(){ok(rq&&rq.result);};t.onerror=function(){ko(t.error);};t.onabort=function(){ko(t.error);};});}
var dbGet=function(s,k){return idb(s,"readonly",function(o){return o.get(k);});};
var dbPut=function(s,v){return idb(s,"readwrite",function(o){return o.put(v);});};
var dbDel=function(s,k){return idb(s,"readwrite",function(o){return o.delete(k);});};
var dbAll=function(s){return idb(s,"readonly",function(o){return o.getAll();});};
function dbDelRange(s,a,b){return idb(s,"readwrite",function(o){return o.delete(IDBKeyRange.bound(a,b));});}
function log(type,data){var e={t:Date.now(),type:type,data:data||null};EVENTS.push(e);try{idb("events","readwrite",function(o){return o.add(e);});}catch(x){}renderLog();}

/* ---------- diagnóstico del entorno ---------- */
async function probeGpu(){
  var r={navigatorGpu:!!navigator.gpu,adapter:null,nota:"La presencia de navigator.gpu NO se toma como compatibilidad: la prueba real es crear una sesión de ONNX Runtime."};
  if(navigator.gpu){try{var a=await navigator.gpu.requestAdapter();if(a){var info=a.info||(a.requestAdapterInfo?await a.requestAdapterInfo():{});
    r.adapter={vendor:info.vendor||"",architecture:info.architecture||"",device:info.device||"",description:info.description||"",isFallback:!!a.isFallbackAdapter,
      maxBufferSize:a.limits&&a.limits.maxBufferSize,maxStorageBufferBindingSize:a.limits&&a.limits.maxStorageBufferBindingSize,f16:a.features&&a.features.has&&a.features.has("shader-f16")};}else r.adapter="requestAdapter devolvió null";}catch(e){r.adapter="error: "+e.message;}}
  return r;}
async function entorno(){
  var e={fecha:new Date().toISOString(),lab:LAB_VERSION,userAgent:navigator.userAgent,plataforma:navigator.platform,idioma:navigator.language,ios:isIOS(),
    nucleos:navigator.hardwareConcurrency||null,memoriaDispositivoGB:navigator.deviceMemory||null,pantalla:screen.width+"x"+screen.height+"@"+(window.devicePixelRatio||1),
    contextoSeguro:!!window.isSecureContext,aisladoCOOP_COEP:!!self.crossOriginIsolated,sharedArrayBuffer:typeof SharedArrayBuffer!=="undefined",
    wasm:typeof WebAssembly==="object",webgl2:!!document.createElement("canvas").getContext("webgl2"),enLinea:navigator.onLine,
    memoriaJS:performance.memory?{usado:performance.memory.usedJSHeapSize,limite:performance.memory.jsHeapSizeLimit}:"no disponible en este navegador",
    sw:"serviceWorker" in navigator,url:location.origin+location.pathname};
  e.gpu=await probeGpu();
  try{var st=await navigator.storage.estimate();e.almacenamiento={cuota:st.quota,usado:st.usage};}catch(x){e.almacenamiento="no disponible";}
  try{e.almacenamientoPersistente=await navigator.storage.persisted();}catch(x){e.almacenamientoPersistente=null;}
  return e;}

/* ---------- fotos ---------- */
function slots(){var a=[];CATS.forEach(function(c){for(var i=1;i<=3;i++)a.push({slot:c.id+"-"+i,cat:c.id,catN:c.n,n:i});});return a;}
async function cargarFoto(slot,file){
  var bmp;try{bmp=await createImageBitmap(file,{imageOrientation:"from-image"});}catch(e){bmp=null;}
  var w=bmp?bmp.width:0,hh=bmp?bmp.height:0;if(bmp&&bmp.close)bmp.close();
  var rec={slot:slot,cat:slot.split("-")[0],name:file.name,type:file.type,size:file.size,w:w,h:hh,blob:file,addedAt:Date.now()};
  await dbPut("fotos",rec);log("foto",{slot:slot,name:file.name,size:file.size,w:w,h:hh});return rec;}
var PREP={slot:null,data:null};
async function preparar(slot){
  if(PREP.slot===slot&&PREP.data)return PREP.data;
  var rec=await dbGet("fotos",slot);if(!rec)throw new Error("sin foto");
  var t0=performance.now(),bmp;try{bmp=await createImageBitmap(rec.blob,{imageOrientation:"from-image"});}catch(e){bmp=await new Promise(function(ok,ko){var im=new Image();im.onload=function(){ok(im);};im.onerror=ko;im.src=URL.createObjectURL(rec.blob);});}
  var ow=bmp.width,oh=bmp.height,k=Math.min(1,1400/Math.max(ow,oh)),w=Math.max(1,Math.round(ow*k)),hh=Math.max(1,Math.round(oh*k));
  var c=document.createElement("canvas");c.width=w;c.height=hh;var g=c.getContext("2d",{willReadFrequently:true});g.drawImage(bmp,0,0,w,hh);if(bmp.close)bmp.close();
  var id=g.getImageData(0,0,w,hh);
  PREP={slot:slot,data:{w:w,h:hh,ow:ow,oh:oh,canvas:c,rgba:id.data,msDecode:performance.now()-t0}};return PREP.data;}

/* ---------- modelos: descarga bajo demanda, reanudable, con SHA-256 ---------- */
function modelo(id){return MANIFEST.modelos.filter(function(m){return m.id===id;})[0];}
function pkey(id,i){return id+"|"+("00000"+i).slice(-5);}
async function partesDe(id){var all=await idb("parts","readonly",function(o){return o.getAll(IDBKeyRange.bound(id+"|",id+"|\uffff"));});all.sort(function(a,b){return a.idx-b.idx;});return all;}
function registro(){try{return JSON.parse(localStorage.getItem("r10b_registro")||"{}");}catch(e){return {};}}
function regSet(id,v){var r=registro();if(v)r[id]=v;else delete r[id];try{localStorage.setItem("r10b_registro",JSON.stringify(r));}catch(e){}}
async function metaDe(id){return (await dbGet("meta",id))||{id:id,state:"ninguno",got:0,total:null};}
async function setMeta(m){await dbPut("meta",m);renderModelos();}
async function verificarSha(id,onProg){
  var ps=await partesDe(id),s=new Sha256(),t0=performance.now(),tot=0;
  for(var i=0;i<ps.length;i++){var ab=await ps[i].blob.arrayBuffer();s.update(new Uint8Array(ab));tot+=ab.byteLength;if(onProg)onProg(tot);await nextFrame();}
  return {sha:s.hex(),bytes:tot,ms:performance.now()-t0};}
/* ---- bloqueo: sin SHA-256 de referencia válido, sin revisión inmutable o sin verificación sobre el archivo descargado, el modelo NO se descarga ni se ejecuta ---- */
function revisionDeUrl(M){var r=/\/resolve\/([0-9a-f]{40})\//.exec(M.url||"");return r?r[1]:null;}
function bloqueoModelo(M){
  if(typeof M.sha256!=="string"||!/^[0-9a-f]{64}$/.test(M.sha256))return "sin SHA-256 de referencia válido (64 caracteres hex)";
  var rv=revisionDeUrl(M);if(!rv)return "revisión no fijada: la URL no apunta a un commit inmutable";
  if(M.revision&&M.revision!==rv)return "la revisión del manifiesto no coincide con la de la URL";
  return null;}
function puedeEjecutar(M,meta){
  var b=bloqueoModelo(M);if(b)return b;
  if(meta.state!=="verificado"||meta.shaOk!==true||meta.shaCalculado!==M.sha256)return "integridad NO verificada sobre el archivo descargado ("+meta.state+")";
  return null;}
async function descargar(id){
  var M=modelo(id),meta=await metaDe(id);
  var blq=bloqueoModelo(M);if(blq){log("bloqueo",{id:id,razon:blq});alert("Modelo BLOQUEADO: "+blq+".\nNo se descarga ni se ejecuta.");return;}
  if(DLCTRL[id])return;
  if(!navigator.onLine){alert("Sin conexión: la descarga necesita internet.");return;}
  var ps=await partesDe(id),got=0;ps.forEach(function(p){got+=p.blob.size;});
  var tam=M.bytes?fmtMB(M.bytes):"aprox. "+M.mbAprox+" MB";
  var msg="Se va a descargar «"+M.nombre+"» ("+tam+") desde Hugging Face.\n\n"+(got?"Ya hay "+fmtMB(got)+" guardados: se reanuda desde ahí.\n\n":"")+"Recomendado: Wi-Fi. Podés cancelar cuando quieras y retomar después.\nLas fotos NO se envían: sólo se pide el archivo del modelo.";
  if(!confirm(msg))return;
  var ctrl=new AbortController();DLCTRL[id]=ctrl;
  meta.state="descargando";meta.error=null;meta.t=meta.t||{resumes:0,msDownload:0};if(got)meta.t.resumes++;meta.startedAt=Date.now();await setMeta(meta);
  var t0=performance.now(),buf=[],bufN=0,idx=ps.length,nuevos=0;
  async function flush(){if(!bufN)return;var b=new Blob(buf);await dbPut("parts",{key:pkey(id,idx),modelId:id,idx:idx,off:got,blob:b});got+=b.size;idx++;buf=[];bufN=0;}
  try{
    var resp;
    try{resp=await fetch(M.url,{headers:got?{Range:"bytes="+got+"-"}:{},signal:ctrl.signal,mode:"cors"});}
    catch(e0){ if(got&&e0.name!=="AbortError"&&navigator.onLine){ /* algunos CDN rechazan Range por CORS: se reinicia sin Range y se deja constancia */
        log("descarga",{id:id,aviso:"Range rechazado ("+e0.message+"): reanudación no disponible en este alojamiento; se reinicia desde cero"});await dbDelRange("parts",id+"|",id+"|\uffff");got=0;idx=0;meta.t.reanudacionNoSoportada=true;
        resp=await fetch(M.url,{signal:ctrl.signal,mode:"cors"});} else throw e0; }
    meta.http={status:resp.status,finalUrl:resp.url,acceptRanges:resp.headers.get("accept-ranges"),contentRange:resp.headers.get("content-range"),contentLength:resp.headers.get("content-length"),
      etag:resp.headers.get("etag"),repoCommit:resp.headers.get("x-repo-commit"),linkedEtag:resp.headers.get("x-linked-etag")};
    if(!resp.ok&&resp.status!==206)throw new Error("HTTP "+resp.status);
    if(got&&resp.status!==206){await dbDelRange("parts",id+"|",id+"|\uffff");got=0;idx=0;log("descarga",{id:id,aviso:"el servidor ignoró Range: se reinicia"});}
    var cr=resp.headers.get("content-range"),cl=+resp.headers.get("content-length")||0;
    meta.total=cr?+cr.split("/")[1]:(cl?got+cl:(M.bytes||null));
    var rd=resp.body.getReader(),last=0;
    while(true){var r=await rd.read();if(r.done)break;buf.push(r.value);bufN+=r.value.length;nuevos+=r.value.length;
      if(bufN>=4194304)await flush();
      var now=performance.now();if(now-last>250){last=now;meta.got=got+bufN;renderProg(id,meta.got,meta.total);}}
    await flush();
    meta.got=got;meta.t.msDownload+=performance.now()-t0;meta.t.mbpsUltima=(nuevos*8/1e6)/((performance.now()-t0)/1000);
    meta.state="verificando";await setMeta(meta);
    var v=await verificarSha(id,function(n){renderProg(id,n,meta.total,"Verificando SHA-256…");});
    meta.shaCalculado=v.sha;meta.msVerificar=v.ms;meta.bytesGuardados=v.bytes;
    if(M.bytes&&v.bytes!==M.bytes){meta.state="error";meta.error="tamaño distinto: "+v.bytes+" ≠ "+M.bytes;}
    else if(M.sha256&&v.sha===M.sha256){meta.state="verificado";meta.shaOk=true;}
    else if(M.sha256){meta.state="hash_incorrecto";meta.shaOk=false;meta.error="El SHA-256 no coincide con la referencia. Se descarta el archivo.";await dbDelRange("parts",id+"|",id+"|\uffff");meta.got=0;}
    else{meta.state="sin_referencia";meta.shaOk=null;}
    meta.descargadoEn=Date.now();
    if(meta.state==="verificado"||meta.state==="sin_referencia")regSet(id,{en:meta.descargadoEn,sha:v.sha,bytes:v.bytes});
    log("descarga",{id:id,estado:meta.state,sha:v.sha,bytes:v.bytes,ms:meta.t.msDownload,mbps:meta.t.mbpsUltima,http:meta.http});
  }catch(e){
    try{await flush();}catch(x){}meta.got=got;
    if(e.name==="AbortError"){meta.state="pausada";meta.error=null;meta.t.msDownload+=performance.now()-t0;log("descarga",{id:id,estado:"cancelada",guardado:got});}
    else{meta.state="error";meta.error=e.message+(e.message==="Failed to fetch"?" (¿sin conexión o CORS?)":"");log("descarga",{id:id,estado:"error",error:e.message});}
  }
  delete DLCTRL[id];await setMeta(meta);}
async function borrarModelo(id){if(!confirm("¿Borrar del laboratorio el modelo descargado? (Los demás datos no se tocan.)"))return;
  await dbDelRange("parts",id+"|",id+"|\uffff");regSet(id,null);await setMeta({id:id,state:"ninguno",got:0,total:null});log("modelo",{id:id,borrado:true});}
async function simularExpulsion(id){await dbDelRange("parts",id+"|",id+"|\uffff");log("prueba",{id:id,accion:"simulada la expulsión del modelo por el sistema (se borró SOLO la copia; el registro queda)"});await reconciliar();}
async function reconciliar(){
  var reg=registro(),out=[];
  for(var i=0;i<MANIFEST.modelos.length;i++){var M=MANIFEST.modelos[i],meta=await metaDe(M.id),ps=await partesDe(M.id),tot=0;ps.forEach(function(p){tot+=p.blob.size;});
    if(reg[M.id]&&(!ps.length||tot!==reg[M.id].bytes)){
      out.push(M.id);meta.state="expulsado";meta.error="El navegador/sistema eliminó o dañó este modelo ("+fmtMB(tot)+" de "+fmtMB(reg[M.id].bytes)+"). Hay que descargarlo de nuevo.";meta.got=0;
      await dbDelRange("parts",M.id+"|",M.id+"|\uffff");regSet(M.id,null);await dbPut("meta",meta);log("eviccion",{id:M.id,esperado:reg[M.id].bytes,encontrado:tot,descargadoEn:reg[M.id].en});}
    else if(meta.state==="descargando"){meta.state="pausada";meta.got=tot;await dbPut("meta",meta);}
    else if(meta.state==="verificando"){meta.state="pausada";meta.got=tot;await dbPut("meta",meta);}}
  renderModelos();return out;}

/* ---------- motores ---------- */
function motores(){
  var L=[{key:"clasico|js",engine:"clasico",ep:"js",nombre:"Clásico R9 (JS)",modelId:null}];
  MANIFEST.modelos.forEach(function(m){if(!m.habilitado)return;
    L.push({key:m.id+"|wasm",engine:m.id,ep:"wasm",nombre:m.nombre+" · WASM/CPU",modelId:m.id});
    L.push({key:m.id+"|webgpu",engine:m.id,ep:"webgpu",nombre:m.nombre+" · WebGPU (experimental)",modelId:m.id,exp:true});});
  return L;}
function ortVer(){var sel=$("#ortSel");return sel?sel.value:MANIFEST.ort.porDefecto;}
var ORTCACHE={};
/* Runtime LOCAL: se leen los archivos del propio origen, se calcula su SHA-256 y sólo si coincide con el manifiesto se pasan al worker (como blob: con esos mismos bytes). Nada se pide a un CDN. */
async function prepararRuntime(ep){
  var o=MANIFEST.ort.versiones.filter(function(x){return x.v===ortVer();})[0];
  if(!o)throw new Error("Runtime bloqueado: versión desconocida «"+ortVer()+"»");
  var lista=(o.archivos||{})[ep==="webgpu"?"webgpu":"wasm"];
  if(!lista||!lista.length)throw new Error("Runtime bloqueado: el manifiesto no lista archivos para "+ep);
  var key=o.v+"|"+ep;if(ORTCACHE[key])return ORTCACHE[key];
  var base=new URL(o.base,location.href);
  if(base.origin!==location.origin)throw new Error("Runtime bloqueado: la base debe ser del mismo origen del laboratorio");
  var out={verificados:[]};
  for(var i=0;i<lista.length;i++){var f=lista[i];
    if(typeof f.sha256!=="string"||!/^[0-9a-f]{64}$/.test(f.sha256))throw new Error("Runtime bloqueado: falta el SHA-256 de «"+f.nombre+"» en el manifiesto");
    var r;try{r=await fetch(new URL(f.nombre,base).href,{cache:"no-store"});}catch(e){throw new Error("Runtime bloqueado: no se pudo leer «"+f.nombre+"»: "+e.message);}
    if(!r.ok)throw new Error("Runtime bloqueado: falta el archivo local «"+f.nombre+"» (HTTP "+r.status+")");
    var buf=await r.arrayBuffer(),s=new Sha256();s.update(new Uint8Array(buf));var hx=s.hex();
    if(f.bytes&&buf.byteLength!==f.bytes)throw new Error("Runtime bloqueado: tamaño de «"+f.nombre+"» distinto ("+buf.byteLength+" ≠ "+f.bytes+")");
    if(hx!==f.sha256)throw new Error("Runtime bloqueado: SHA-256 de «"+f.nombre+"» NO coincide (calculado "+hx+")");
    out[f.rol]=URL.createObjectURL(new Blob([buf],{type:f.rol==="wasm"?"application/wasm":"text/javascript"}));
    out.verificados.push({nombre:f.nombre,sha256:hx,bytes:buf.byteLength});}
  ORTCACHE[key]=out;return out;}
function crearWorker(){return new Worker("worker.js");}
/* Termina el worker y RECHAZA toda llamada pendiente (terminate() por sí solo no avisa a nadie). */
function matarWorker(w,razon){if(!w)return;var p=(w._pend||[]).slice();w._muerto=true;w._pend=[];try{w.terminate();}catch(e){}p.forEach(function(r){r(razon||"detenido");});}
function llamar(w,msg,transfer){return new Promise(function(ok,ko){
  if(w._muerto){ko(Object.assign(new Error("El worker ya no está disponible"),{info:{name:"WorkerMuerto",message:"worker terminado",muerto:true}}));return;}
  var lim=TIEMPOS[msg.t]||120000,tm=null;w._pend=w._pend||[];msg.proto=PROTO;
  var fin=function(){clearTimeout(tm);w.removeEventListener("message",f);w.removeEventListener("error",fe);w.removeEventListener("messageerror",fm);var i=w._pend.indexOf(rej);if(i>=0)w._pend.splice(i,1);};
  var rej=function(razon){fin();var det=w._detalle||razon,txt=razon==="detenido"?"Detenido por el usuario":razon==="timeout"?"Tiempo agotado esperando «"+msg.t+"» ("+(+(lim/1000).toFixed(1))+" s)":"Falla del worker: "+det;
    ko(Object.assign(new Error(txt),{info:{name:"Worker_"+razon,message:txt,detenido:razon==="detenido",timeout:razon==="timeout",workerError:razon==="error"}}));};
  var f=function(ev){var d=ev.data;if(!d||d.t!==msg.t)return;fin();
    if(d.proto!==PROTO){var rec=d.proto==null?"anterior, sin protocolo":d.proto;matarWorker(w);ko(Object.assign(new Error("Versión de protocolo incompatible entre lab.js ("+PROTO+") y worker.js ("+rec+"). Recargá la página dos veces o borrá los datos del sitio: probablemente el service worker sirvió archivos de versiones distintas."),{info:{name:"ProtocoloIncompatible",protocolo:true,esperado:PROTO,recibido:d.proto==null?null:d.proto}}));return;}
    if(d.ok)ok(d);else ko(Object.assign(new Error(d.error&&d.error.message||"error"),{info:d.error}));};
  var fe=function(ev){w._detalle=(ev&&ev.message)||"el worker no pudo cargarse o falló";matarWorker(w,"error");};
  var fm=function(){w._detalle="mensaje del worker ilegible";matarWorker(w,"error");};
  w._pend.push(rej);w.addEventListener("message",f);w.addEventListener("error",fe);w.addEventListener("messageerror",fm);
  tm=setTimeout(function(){matarWorker(w,"timeout");},lim);
  try{w.postMessage(msg,transfer||[]);}catch(e){fin();ko(e);}});}
async function comprobarRuntime(ep){
  var out=$("#rtOut");out.textContent="Probando runtime "+ortVer()+" · "+ep+"…";var w=crearWorker(),r={ep:ep,ort:ortVer(),t:Date.now()};
  try{var thr=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
    var rt=await prepararRuntime(ep);r.archivosVerificados=rt.verificados;
    var a=await llamar(w,{t:"init",js:rt.js,mjs:rt.mjs,wasm:rt.wasm,ep:ep,threads:thr});r.init=a;var b=await llamar(w,{t:"probe",ep:ep});r.probe=b;r.ok=b.out&&b.out.join()==="0,2,0,4";}
  catch(e){r.ok=false;r.error=e.message;r.info=e.info;}
  matarWorker(w);log("runtime",r);out.textContent=(r.ok?"OK · ":"FALLÓ · ")+JSON.stringify(r,null,1);return r;}

function tensorEntrada(prep,M){
  var S=M.entrada.size,c=document.createElement("canvas");c.width=c.height=S;var g=c.getContext("2d",{willReadFrequently:true});g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";
  g.drawImage(prep.canvas,0,0,S,S);var d=g.getImageData(0,0,S,S).data,n=S*S,out=new Float32Array(3*n),nm=M.entrada.norm,i,mean=[.485,.456,.406],std=[.229,.224,.225];
  for(i=0;i<n;i++){for(var ch=0;ch<3;ch++){var v=d[i*4+ch];out[ch*n+i]=nm.tipo==="imagenet"?(v/255-mean[ch])/std[ch]:(v-nm.sub)/nm.div;}}
  return out;}
function subirMascara(f,S,W,H){
  var c=document.createElement("canvas");c.width=c.height=S;var g=c.getContext("2d"),id=g.createImageData(S,S),i;
  for(i=0;i<S*S;i++){var v=f[i]<0?0:f[i]>1?1:f[i];id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=255;id.data[i*4+3]=Math.round(v*255);}
  g.putImageData(id,0,0);var c2=document.createElement("canvas");c2.width=W;c2.height=H;var g2=c2.getContext("2d",{willReadFrequently:true});g2.imageSmoothingEnabled=true;g2.imageSmoothingQuality="high";g2.drawImage(c,0,0,W,H);
  var d=g2.getImageData(0,0,W,H).data,M=new Uint8Array(W*H);for(i=0;i<W*H;i++)M[i]=d[i*4+3];return M;}

/* ---------- refinamiento: filtro guiado (ajusta bordes de lo YA detectado; no recupera lo que el modelo no vio) ---------- */
function boxMean(src,W,H,r){
  var tmp=new Float32Array(W*H),out=new Float32Array(W*H),P=new Float64Array(Math.max(W,H)+1),x,y;
  for(y=0;y<H;y++){P[0]=0;for(x=0;x<W;x++)P[x+1]=P[x]+src[y*W+x];for(x=0;x<W;x++){var a=Math.max(0,x-r),b=Math.min(W,x+r+1);tmp[y*W+x]=(P[b]-P[a])/(b-a);}}
  for(x=0;x<W;x++){P[0]=0;for(y=0;y<H;y++)P[y+1]=P[y]+tmp[y*W+x];for(y=0;y<H;y++){var a2=Math.max(0,y-r),b2=Math.min(H,y+r+1);out[y*W+x]=(P[b2]-P[a2])/(b2-a2);}}
  return out;}
function filtroGuiado(M,rgba,W,H,r,eps){
  var n=W*H,I=new Float32Array(n),p=new Float32Array(n),i;
  for(i=0;i<n;i++){I[i]=(rgba[i*4]*.299+rgba[i*4+1]*.587+rgba[i*4+2]*.114)/255;p[i]=M[i]/255;}
  var mI=boxMean(I,W,H,r),mp=boxMean(p,W,H,r),II=new Float32Array(n),Ip=new Float32Array(n);
  for(i=0;i<n;i++){II[i]=I[i]*I[i];Ip[i]=I[i]*p[i];}
  var mII=boxMean(II,W,H,r),mIp=boxMean(Ip,W,H,r),A=II,B=Ip;
  for(i=0;i<n;i++){var v=mII[i]-mI[i]*mI[i],c=mIp[i]-mI[i]*mp[i],a=c/(v+eps);A[i]=a;B[i]=mp[i]-a*mI[i];}
  var mA=boxMean(A,W,H,r),mB=boxMean(B,W,H,r),O=new Uint8Array(n);
  for(i=0;i<n;i++){var q=mA[i]*I[i]+mB[i];O[i]=q<=0?0:q>=1?255:Math.round(q*255);}
  return O;}

/* ---------- métricas objetivas (sin verdad de referencia) ---------- */
function statsMascara(M,W,H){
  var n=W*H,fg=0,semi=0,i,bord=0,bn=0;
  for(i=0;i<n;i++){var v=M[i];if(v>=128)fg++;if(v>=8&&v<=247)semi++;}
  for(var x=0;x<W;x++){bn+=2;if(M[x]>=128)bord++;if(M[(H-1)*W+x]>=128)bord++;}for(var y=0;y<H;y++){bn+=2;if(M[y*W]>=128)bord++;if(M[y*W+W-1]>=128)bord++;}
  /* componentes conexos (a 1/4 de resolución para ser barato) */
  var s=Math.max(1,Math.round(Math.max(W,H)/350)),sw=Math.ceil(W/s),sh=Math.ceil(H/s),B=new Uint8Array(sw*sh),lab=new Int32Array(sw*sh),sz=[0],nc=0,qq=new Int32Array(sw*sh);
  for(y=0;y<sh;y++)for(x=0;x<sw;x++)B[y*sw+x]=M[Math.min(H-1,y*s)*W+Math.min(W-1,x*s)]>=128?1:0;
  for(i=0;i<sw*sh;i++){if(!B[i]||lab[i])continue;nc++;var a=0,b=0,c=0;qq[b++]=i;lab[i]=nc;
    while(a<b){var p=qq[a++],px=p%sw,py=(p-px)/sw;c++;if(px>0&&B[p-1]&&!lab[p-1]){lab[p-1]=nc;qq[b++]=p-1;}if(px<sw-1&&B[p+1]&&!lab[p+1]){lab[p+1]=nc;qq[b++]=p+1;}if(py>0&&B[p-sw]&&!lab[p-sw]){lab[p-sw]=nc;qq[b++]=p-sw;}if(py<sh-1&&B[p+sw]&&!lab[p+sw]){lab[p+sw]=nc;qq[b++]=p+sw;}}
    sz[nc]=c;}
  var tot=0;for(i=1;i<=nc;i++)tot+=sz[i];var sig=0;for(i=1;i<=nc;i++)if(sz[i]>=tot*.02)sig++;
  return {cobertura:+(fg/n*100).toFixed(2),semitransparente:+(semi/n*100).toFixed(2),tocaBorde:+(bord/bn*100).toFixed(1),componentes:sig,componentesChicos:nc-sig};}
function iou(A,B){var i,a=0,b=0,n=A.length;for(i=0;i<n;i++){var x=A[i]>=128,y=B[i]>=128;if(x&&y)a++;if(x||y)b++;}return b?a/b:1;}

/* ---------- ejecución ---------- */
function runId(slot,eng){return slot+"|"+eng.key+"|"+ortVer();}
var RUNCACHE={};/* id -> {raw:Uint8Array, ref:Uint8Array, prep} sólo en memoria de esta sesión */
function heapNow(){return performance.memory?performance.memory.usedJSHeapSize:null;}
async function correrMotor(eng,photos,estado){
  var M=eng.modelId?modelo(eng.modelId):null,w=null,carga=null,iosGpu=eng.ep==="webgpu"&&isIOS();
  var meta=M?await metaDe(M.id):null;
  var bq=M?puedeEjecutar(M,meta):null;
  if(bq){estado("Bloqueado "+eng.nombre+": "+bq);log("salto",{motor:eng.key,razon:"BLOQUEADO: "+bq});return;}
  if(M){
    w=crearWorker();CUR_WORKER=w;
    var idLoad="__carga__|"+eng.key+"|"+ortVer();
    await dbPut("runs",{id:idLoad,tipo:"carga",slot:"-",engine:eng.engine,ep:eng.ep,ortVersion:ortVer(),status:"running",startedAt:Date.now()});
    try{
      var thr=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
      estado("Cargando runtime "+ortVer()+" ("+eng.ep+")…");
      var rt=await prepararRuntime(eng.ep);
      var ini=await llamar(w,{t:"init",js:rt.js,mjs:rt.mjs,wasm:rt.wasm,ep:eng.ep,threads:thr});
      if(M.bytes&&meta.bytesGuardados&&M.bytes!==meta.bytesGuardados)log("aviso_tamano",{id:M.id,manifiesto:M.bytes,verificado:meta.bytesGuardados});
      estado("Creando sesión de "+M.nombre+"… (puede tardar y usar mucha memoria)");
      var h0=heapNow(),ld=await llamar(w,{t:"load",modelId:M.id,ep:eng.ep,bytes:meta.bytesGuardados});
      var ct=M.contrato||{},difs=[];
      if(ct.inputName&&ld.inputs[0]!==ct.inputName)difs.push("entrada esperada «"+ct.inputName+"», real «"+ld.inputs[0]+"»");
      if(ct.outputName&&ld.outputs[0]!==ct.outputName)difs.push("salida esperada «"+ct.outputName+"», real «"+ld.outputs[0]+"»");
      if(!ct.inputName||!ct.outputName)difs.push("nombres de tensor no documentados por la fuente: se registran los reales");
      carga={contratoDiferencias:difs,contratoCoincide:difs.length===0,initMs:ini.ms,readMs:ld.readMs,createMs:ld.createMs,inputs:ld.inputs,outputs:ld.outputs,threads:ini.threads,isolated:ini.isolated,ortVersionReal:ini.ortVersion,heapAntes:h0,heapDespues:heapNow()};
      await dbPut("runs",Object.assign({id:idLoad,tipo:"carga",slot:"-",engine:eng.engine,ep:eng.ep,ortVersion:ortVer(),status:"ok",modelSha:meta.shaCalculado,shaVerificado:meta.shaOk===true,startedAt:Date.now()},carga));
    }catch(e){
      await dbPut("runs",{id:idLoad,tipo:"carga",slot:"-",engine:eng.engine,ep:eng.ep,ortVersion:ortVer(),status:(e.info&&e.info.detenido)?"detenida":"error",error:e.message,info:e.info||null,probableMemoria:!!(e.info&&e.info.memoria)||MEMRE.test(e.message||""),startedAt:Date.now(),experimental:iosGpu||eng.exp||false});
      log("carga_error",{motor:eng.key,error:e.message,info:e.info});estado((e.info&&e.info.detenido?"Detenido durante la carga de ":"ERROR cargando ")+eng.nombre+": "+e.message+((e.info&&e.info.memoria)||MEMRE.test(e.message||"")?" · probable falta de memoria":""));matarWorker(w);CUR_WORKER=null;return;}
  }
  for(var i=0;i<photos.length;i++){
    if(ABORT)break;var slot=photos[i],id=runId(slot,eng);
    var prev=await dbGet("runs",id);if(prev&&prev.status==="ok"&&Q.get("rehacer")!=="1"){estado("Ya estaba: "+slot+" · "+eng.nombre);continue;}
    estado("("+(i+1)+"/"+photos.length+") "+slot+" · "+eng.nombre);
    var run={id:id,tipo:"corrida",slot:slot,cat:slot.split("-")[0],engine:eng.engine,ep:eng.ep,ortVersion:ortVer(),modelId:M&&M.id,modelFile:M&&M.archivo,modelUrl:M&&M.url,modelRevision:M&&M.revision,modelLicencia:M&&M.licencia,
      modelSha:meta&&meta.shaCalculado,shaVerificado:meta?meta.shaOk===true:null,status:"running",startedAt:Date.now(),enLinea:navigator.onLine,experimental:!!eng.exp,ratings:(prev&&prev.ratings)||null,flags:(prev&&prev.flags)||null,notas:(prev&&prev.notas)||""};
    await dbPut("runs",run);
    var heapPico=heapNow(),timer=setInterval(function(){var hh=heapNow();if(hh&&hh>heapPico)heapPico=hh;},200);
    try{
      var T0=performance.now(),prep=await preparar(slot);run.msDecodificar=prep.msDecode;run.tamTrabajo=prep.w+"x"+prep.h;run.tamOriginal=prep.ow+"x"+prep.oh;run.heapAntes=heapNow();
      var raw;
      if(!M){await nextFrame();var t1=performance.now();raw=bgMask(prep.rgba,prep.w,prep.h,60,30,false);raw=bgSmooth(raw,prep.w,prep.h);run.msInferir=performance.now()-t1;run.msPreparar=0;}
      else{var t2=performance.now(),inp=tensorEntrada(prep,M);run.msPreparar=performance.now()-t2;
        var rr=await llamar(w,{t:"run",data:inp,size:M.entrada.size,io:M.io,post:M.salida.post},[inp.buffer]);
        run.msInferir=rr.ms;run.ioUsado=rr.ioUsed;run.salidaMinCrudo=rr.rawMin;run.salidaMaxCrudo=rr.rawMax;run.inputName=rr.inputName;run.outputName=rr.outputName;
        run.advertencias=run.advertencias||[];
        if(rr.rawMax-rr.rawMin<1e-6)run.advertencias.push("salida constante: el modelo no produjo señal");
        if(M.salida.post==="none"&&(rr.rawMin<-0.01||rr.rawMax>1.01))run.advertencias.push("la salida no está en 0..1 aunque el manifiesto dice que ya trae sigmoide: revisar la operación de salida");run.tipoSalida=rr.outType;run.dimsSalida=rr.outDims;
        var t3=performance.now();raw=subirMascara(rr.mask,M.entrada.size,prep.w,prep.h);run.msPosproceso=performance.now()-t3;}
      var t4=performance.now();
      run.refParams={r:Math.max(2,Math.round(Math.max(prep.w,prep.h)/175)),eps:0.001};
      var ref=filtroGuiado(raw,prep.rgba,prep.w,prep.h,run.refParams.r,run.refParams.eps);run.msRefinar=performance.now()-t4;
      run.statsCrudo=statsMascara(raw,prep.w,prep.h);
      if(run.statsCrudo.cobertura>85||run.statsCrudo.tocaBorde>60){run.advertencias=run.advertencias||[];run.advertencias.push("cobertura o contacto con el borde sospechosos: ¿máscara invertida o mal normalizada?");}run.statsRefinado=statsMascara(ref,prep.w,prep.h);
      run.msTotal=performance.now()-T0;run.heapDespues=heapNow();run.heapPico=heapPico;run.status="ok";run.endedAt=Date.now();
      run.rawBlob=new Blob([raw]);run.refBlob=new Blob([ref]);run.mw=prep.w;run.mh=prep.h;
      RUNCACHE[id]={raw:raw,ref:ref};
    }catch(e){var det=!!(e.info&&e.info.detenido);run.status=det?"detenida":"error";run.error=e.message;run.info=e.info||null;log(det?"corrida_detenida":"corrida_error",{id:id,error:e.message});
      if((e.info&&e.info.memoria)||MEMRE.test(e.message||"")){run.probableMemoria=true;estado("Probable falta de memoria en "+eng.nombre+" · "+slot);}}
    clearInterval(timer);
    await dbPut("runs",run);renderResultados();
    if(w&&w._muerto)break;/* worker detenido, caído o sin respuesta: no seguir con las demás fotos de este motor */
  }
  if(w){matarWorker(w);CUR_WORKER=null;}}
async function ejecutar(){
  var sel=[].slice.call(document.querySelectorAll(".engchk:checked")).map(function(c){return c.value;}),all=motores().filter(function(m){return sel.indexOf(m.key)>=0;});
  var fotos=(await dbAll("fotos")).map(function(f){return f.slot;}).sort();
  if(!fotos.length){alert("Primero elegí fotos.");return;}if(!all.length){alert("Elegí al menos un motor.");return;}
  var st=$("#runState");ABORT=false;$("#btnRun").disabled=true;$("#btnStop").disabled=false;
  var tot0=performance.now();log("ejecucion",{motores:sel,fotos:fotos.length,ort:ortVer(),entorno:{enLinea:navigator.onLine}});
  for(var i=0;i<all.length&&!ABORT;i++){await correrMotor(all[i],fotos,function(t){st.textContent=t;});}
  st.textContent=(ABORT?"Detenido. ":"Listo. ")+"Tiempo total "+fmtMs(performance.now()-tot0);$("#btnRun").disabled=false;$("#btnStop").disabled=true;log("ejecucion",{fin:true,abortado:ABORT});renderResultados();}
function detener(){ABORT=true;if(CUR_WORKER){matarWorker(CUR_WORKER,"detenido");CUR_WORKER=null;log("detenido",{por:"usuario"});}$("#runState").textContent="Deteniendo…";}

/* ---------- visor ---------- */
var VIEW={slot:null,fondo:"cuadros",modo:"recorte",ref:false,zoom:1};
function pintarCorte(canvas,prep,M,fondo,modo,dw){
  var W=prep.w,H=prep.h,dh=Math.round(dw*H/W);canvas.width=dw;canvas.height=dh;var g=canvas.getContext("2d");
  if(modo==="original"){g.drawImage(prep.canvas,0,0,dw,dh);return;}
  if(modo==="mascara"){var t=document.createElement("canvas");t.width=W;t.height=H;var tg=t.getContext("2d"),id=tg.createImageData(W,H);for(var i=0;i<W*H;i++){id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=M[i];id.data[i*4+3]=255;}tg.putImageData(id,0,0);g.drawImage(t,0,0,dw,dh);return;}
  if(fondo==="cuadros"){g.fillStyle="#fff";g.fillRect(0,0,dw,dh);g.fillStyle="#DCD3E8";for(var y=0;y<dh;y+=12)for(var x=(y/12)%2?0:12;x<dw;x+=24)g.fillRect(x,y,12,12);}
  else{g.fillStyle=fondo;g.fillRect(0,0,dw,dh);}
  var c=document.createElement("canvas");c.width=W;c.height=H;var cg=c.getContext("2d"),d=cg.createImageData(W,H);d.data.set(prep.rgba);for(var j=0;j<W*H;j++)d.data[j*4+3]=M[j];cg.putImageData(d,0,0);g.imageSmoothingQuality="high";g.drawImage(c,0,0,dw,dh);}
async function maskDe(run,ref){var c=RUNCACHE[run.id];if(c)return ref?c.ref:c.raw;var b=ref?run.refBlob:run.rawBlob;if(!b)return null;var u=new Uint8Array(await b.arrayBuffer());RUNCACHE[run.id]={raw:ref?null:u,ref:ref?u:null};
  var other=await (ref?run.rawBlob:run.refBlob).arrayBuffer();if(ref)RUNCACHE[run.id].raw=new Uint8Array(other);else RUNCACHE[run.id].ref=new Uint8Array(other);return ref?RUNCACHE[run.id].ref:RUNCACHE[run.id].raw;}
async function exportarPNG(run,ref){
  var t0=performance.now(),prep=await preparar(run.slot),M=await maskDe(run,ref),res={ok:false,refinado:!!ref};
  try{var c=document.createElement("canvas");c.width=prep.w;c.height=prep.h;var g=c.getContext("2d"),d=g.createImageData(prep.w,prep.h);d.data.set(prep.rgba);for(var i=0;i<prep.w*prep.h;i++)d.data[i*4+3]=M[i];g.putImageData(d,0,0);
    var blob=await new Promise(function(ok,ko){c.toBlob(function(b){b?ok(b):ko(new Error("toBlob devolvió null"));},"image/png");});
    res.bytes=blob.size;res.firmaPNG=new Uint8Array(await blob.slice(0,8).arrayBuffer()).join(",")==="137,80,78,71,13,10,26,10";
    var bm=await createImageBitmap(blob),c2=document.createElement("canvas");c2.width=bm.width;c2.height=bm.height;var g2=c2.getContext("2d",{willReadFrequently:true});g2.drawImage(bm,0,0);
    var d2=g2.getImageData(0,0,c2.width,c2.height).data,mn=255,tr=0;for(var j=3;j<d2.length;j+=4){if(d2[j]<mn)mn=d2[j];if(d2[j]<255)tr++;}
    res.alphaMin=mn;res.pixelesConAlfa=tr;res.alphaReal=mn<255&&tr>0;res.ok=res.firmaPNG&&res.alphaReal&&bm.width===prep.w;res.ms=performance.now()-t0;
    run.png=res;await dbPut("runs",run);log("png",{id:run.id,res:res});
    var name=run.slot+"_"+run.engine+"_"+run.ep+(ref?"_ref":"_crudo")+".png",file=new File([blob],name,{type:"image/png"});
    if(navigator.canShare&&navigator.canShare({files:[file]})&&confirm("¿Compartir/guardar el PNG con el menú del teléfono? (Cancelar = descarga directa)")){try{await navigator.share({files:[file]});}catch(e){}}
    else{var a=h("a",{href:URL.createObjectURL(blob),download:name});document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},500);}
  }catch(e){res.error=e.message;run.png=res;await dbPut("runs",run);log("png",{id:run.id,error:e.message});}
  renderResultados();return res;}

/* ---------- interfaz ---------- */
function renderLog(){var el=$("#logBox");if(!el)return;el.textContent=EVENTS.slice(-40).map(function(e){return new Date(e.t).toLocaleTimeString()+" "+e.type+" "+JSON.stringify(e.data).slice(0,200);}).join("\n");}
function renderProg(id,got,total,txt){var el=$("#prog-"+id);if(!el)return;var pct=total?Math.min(100,got/total*100):0;el.firstChild.style.width=pct.toFixed(1)+"%";el.nextSibling.textContent=(txt||"Descargando")+" "+fmtMB(got)+(total?" / "+fmtMB(total)+" ("+pct.toFixed(0)+" %)":"");}
async function renderFotos(){
  var box=$("#fotos");box.innerHTML="";var recs={};(await dbAll("fotos")).forEach(function(r){recs[r.slot]=r;});
  CATS.forEach(function(c){var row=h("div",{class:"cat"},h("h3",null,c.n));var g=h("div",{class:"slots"});
    for(var i=1;i<=3;i++)(function(slot){var r=recs[slot],inp=h("input",{type:"file",accept:"image/*",class:"fi"});
      inp.onchange=async function(){if(inp.files[0]){await cargarFoto(slot,inp.files[0]);if(PREP.slot===slot)PREP={slot:null,data:null};renderFotos();}};
      var cell=h("label",{class:"slot"+(r?" has":"")});
      if(r){var im=h("img");im.src=URL.createObjectURL(r.blob);im.onload=function(){URL.revokeObjectURL(im.src);};cell.appendChild(im);cell.appendChild(h("small",null,slot.split("-")[1]+" · "+r.w+"×"+r.h));
        var x=h("button",{class:"x",type:"button",title:"Quitar de la lista"},"×");x.onclick=async function(ev){ev.preventDefault();ev.stopPropagation();if(confirm("¿Quitar esta foto del laboratorio?")){await dbDel("fotos",slot);renderFotos();renderResultados();}};cell.appendChild(x);}
      else cell.appendChild(h("span",null,"+ Foto "+i));
      cell.appendChild(inp);g.appendChild(cell);})(c.id+"-"+i);
    row.appendChild(g);box.appendChild(row);});
  var n=Object.keys(recs).length;$("#fotosCnt").textContent=n+" de 18 fotos elegidas";}
async function renderModelos(){
  var box=$("#modelos");if(!box||!MANIFEST)return;var frag=document.createDocumentFragment();
  for(var i=0;i<MANIFEST.modelos.length;i++){var M=MANIFEST.modelos[i],meta=await metaDe(M.id),card=h("div",{class:"mod"+(M.habilitado?"":" off")});
    var estados={ninguno:"No descargado",descargando:"Descargando…",pausada:"Pausada (se puede reanudar)",verificando:"Verificando SHA-256…",verificado:"Verificado ✔ SHA-256 coincide",sin_referencia:"Descargado, SIN referencia de SHA",hash_incorrecto:"RECHAZADO: SHA-256 no coincide",error:"Error",expulsado:"Expulsado por el sistema: descargar de nuevo"};
    card.appendChild(h("b",null,M.nombre));card.appendChild(h("div",{class:"meta"},"Rol: "+M.rol+" · Licencia: "+M.licencia+" · "+(M.bytes?fmtMB(M.bytes):"≈"+M.mbAprox+" MB")));
    card.appendChild(h("div",{class:"meta"},"Archivo: "+M.archivo+" · Revisión: "+(revisionDeUrl(M)||"NO fijada")));
    card.appendChild(h("div",{class:"meta mono"},"SHA-256 esperado: "+(M.sha256||"—")));
    if(meta.shaCalculado)card.appendChild(h("div",{class:"meta mono"},"SHA-256 calculado: "+meta.shaCalculado));
    card.appendChild(h("div",{class:"meta"},M.procedencia));
    var bl=bloqueoModelo(M);
    if(bl)card.appendChild(h("div",{class:"err"},"BLOQUEADO: "+bl+". No se descarga ni se ejecuta."));
    else if(meta.state!=="verificado")card.appendChild(h("div",{class:"warn"},"No se ejecuta hasta que el SHA-256 calculado sobre el archivo descargado coincida con la referencia."));
    var pd=M.procedenciaDetalle||{};
    card.appendChild(h("details",{class:"estadoBox"},h("summary",null,"Procedencia, exportador, cuantización y modificaciones"),
      h("div",{class:"meta"},"Original: "+(pd.original||"sin datos")),h("div",{class:"meta"},"Exportador: "+(pd.exportador||"sin datos")),
      h("div",{class:"meta"},"Cuantización: "+(pd.cuantizacion||"sin datos")),h("div",{class:"meta"},"Modificaciones: "+(pd.modificaciones||"sin datos")),
      h("div",{class:"meta"},"Revisión: "+(pd.revisionEstado||"sin datos")),h("div",{class:"meta"},M.referenciaHash||"")));
    card.appendChild(h("div",{class:"estadoBox"},h("b",null,"Licencia declarada: "+(M.licenciaDeclarada||M.licencia)),h("div",{class:"warn"},"Estado: "+(M.licenciaEstado||"PENDIENTE de verificación independiente")),
      h("details",null,h("summary",null,"Notas de licencia y límites de la verificación"),(M.licenciaNotas||[]).map(function(t){return h("div",{class:"meta"},"• "+t);}))));
    card.appendChild(h("div",{class:"estadoBox"},h("div",{class:"warn"},M.estadoFuncional||"SIN inferencia real: no se considera funcional hasta ejecutarse en un dispositivo"),
      h("details",null,h("summary",null,"Contrato de entrada/salida y estado de la verificación"),h("div",{class:"meta"},"Entrada: "+((M.contrato||{}).inputName||"nombre no documentado")+" "+((M.contrato||{}).inputDims?"["+M.contrato.inputDims.join("×")+"]":"(dimensiones no documentadas)")+" · Salida: "+((M.contrato||{}).outputName||"nombre no documentado")),
        h("div",{class:"meta"},"Fuente: "+((M.contrato||{}).fuente||"sin datos")),h("div",{class:"meta"},"Estado: "+((M.contrato||{}).estado||"NO verificado")),h("div",{class:"meta"},"Integridad: "+((M.integridad||{}).estado||"NO verificada")))));
    card.appendChild(h("div",{class:"st st-"+meta.state},estados[meta.state]||meta.state));
    if(meta.error)card.appendChild(h("div",{class:"err"},meta.error));
    if(meta.state==="descargando"||meta.state==="verificando"){card.appendChild(h("div",{class:"bar",id:"prog-"+M.id},h("i")));card.appendChild(h("small",null,""));}
    else if(meta.got&&meta.state!=="verificado"&&meta.state!=="sin_referencia")card.appendChild(h("small",null,"Guardado parcial: "+fmtMB(meta.got)+(meta.total?" de "+fmtMB(meta.total):"")));
    if(meta.t&&meta.t.msDownload)card.appendChild(h("small",null,"Descarga: "+fmtMs(meta.t.msDownload)+(meta.t.mbpsUltima?" · "+meta.t.mbpsUltima.toFixed(1)+" Mbps":"")+" · reanudaciones: "+meta.t.resumes));
    var row=h("div",{class:"row"});
    if(M.habilitado||Q.get("todos")){
      var bd=h("button",{type:"button"},meta.state==="pausada"||meta.state==="error"?"Reanudar":"Descargar");bd.onclick=function(id){return function(){descargar(id);};}(M.id);bd.disabled=!!bloqueoModelo(M)||meta.state==="descargando"||meta.state==="verificado"||meta.state==="sin_referencia";row.appendChild(bd);
      var bc=h("button",{type:"button",class:"sec"},"Cancelar");bc.onclick=function(id){return function(){if(DLCTRL[id])DLCTRL[id].abort();};}(M.id);bc.disabled=meta.state!=="descargando";row.appendChild(bc);
      var bv=h("button",{type:"button",class:"sec"},"Verificar de nuevo");bv.onclick=function(id){return async function(){var mm=await metaDe(id),Mm=modelo(id);mm.state="verificando";await setMeta(mm);var v=await verificarSha(id,function(n){renderProg(id,n,mm.total,"Verificando SHA-256…");});mm.shaCalculado=v.sha;mm.bytesGuardados=v.bytes;mm.shaOk=Mm.sha256?v.sha===Mm.sha256:null;mm.state=Mm.sha256?(mm.shaOk?"verificado":"hash_incorrecto"):"sin_referencia";await setMeta(mm);log("verificacion",{id:id,sha:v.sha,ok:mm.shaOk});};}(M.id);bv.disabled=!(meta.state==="verificado"||meta.state==="sin_referencia"||meta.state==="hash_incorrecto");row.appendChild(bv);
      var bb=h("button",{type:"button",class:"sec"},"Borrar");bb.onclick=function(id){return function(){borrarModelo(id);};}(M.id);row.appendChild(bb);
      var be=h("button",{type:"button",class:"sec"},"Simular expulsión");be.title="Borra sólo la copia para probar la detección";be.onclick=function(id){return function(){simularExpulsion(id);};}(M.id);be.disabled=!(meta.state==="verificado"||meta.state==="sin_referencia");row.appendChild(be);
    }else row.appendChild(h("small",null,"Desactivado: supera el tope de 115 MB aprobado."));
    card.appendChild(row);frag.appendChild(card);}
  box.innerHTML="";box.appendChild(frag);}
function renderMotores(){
  var box=$("#motores");box.innerHTML="";var sv={};try{sv=JSON.parse(localStorage.getItem("r10b_motores")||"null")||{};}catch(e){}
  motores().forEach(function(m){var def=m.engine==="clasico"||(!m.exp&&m.engine!=="birefnet_lite_fp16_onnxcommunity");
    var c=h("input",{type:"checkbox",class:"engchk",value:m.key});c.checked=sv[m.key]!=null?sv[m.key]:def;
    c.onchange=function(){var o={};document.querySelectorAll(".engchk").forEach(function(x){o[x.value]=x.checked;});try{localStorage.setItem("r10b_motores",JSON.stringify(o));}catch(e){}};
    var lab=h("label",{class:"eng"},c," ",m.nombre);if(m.exp&&isIOS())lab.appendChild(h("small",{class:"warn"}," · ONNX Runtime no declara WebGPU en Safari/Chrome iOS: prueba experimental"));box.appendChild(lab);});}
var RTOK=0;
async function renderResultados(){
  var tok=++RTOK,box=$("#resultados");if(!box)return;var fotos=(await dbAll("fotos")).sort(function(a,b){return a.slot<b.slot?-1:1;}),runs=(await dbAll("runs"));
  var sel=$("#selFoto");var cur=VIEW.slot;var opts=fotos.map(function(f){return h("option",{value:f.slot},f.slot+" · "+f.name);});if(tok===RTOK)sel.replaceChildren.apply(sel,opts);
  if(!fotos.length){if(tok===RTOK)box.innerHTML="<p class='hint'>Todavía no hay fotos.</p>";return;}
  if(!cur||!fotos.some(function(f){return f.slot===cur;}))cur=fotos[0].slot;VIEW.slot=cur;sel.value=cur;
  var rs=runs.filter(function(r){return r.tipo==="corrida"&&r.slot===cur;}).sort(function(a,b){return a.id<b.id?-1:1;});
  var cargas=runs.filter(function(r){return r.tipo==="carga";});
  var out=h("div");
  if(!rs.length){out.appendChild(h("p",{class:"hint"},"Sin corridas para esta foto."));}
  var prep=null;try{prep=await preparar(cur);}catch(e){}
  var grid=h("div",{class:"vgrid"});
  for(var i=0;i<rs.length;i++)(function(r){
    var card=h("div",{class:"rcard"}),title=r.engine==="clasico"?"Clásico R9":(modelo(r.engine)?modelo(r.engine).nombre:r.engine);
    card.appendChild(h("b",null,title+" · "+r.ep.toUpperCase()+(r.experimental?" (exp.)":"")));
    card.appendChild(h("div",{class:"meta"},"ORT "+r.ortVersion+(r.modelSha?" · SHA "+r.modelSha.slice(0,12)+"…"+(r.shaVerificado?" ✔":" (sin ref.)"):"")));
    if(r.status!=="ok"){card.appendChild(h("div",{class:"err"},r.status==="running"?"INTERRUMPIDA: la página se cerró o se recargó durante esta corrida (posible falta de memoria).":"Error: "+(r.error||r.status)));grid.appendChild(card);return;}
    var cv=h("canvas",{class:"cv"}),wrap=h("div",{class:"cvw"},cv);cv.style.width=(100*VIEW.zoom)+"%";card.appendChild(wrap);
    if(prep)maskDe(r,VIEW.ref).then(function(M){if(M)pintarCorte(cv,prep,M,VIEW.fondo,VIEW.modo,Math.min(prep.w,Math.round(520*VIEW.zoom*Math.min(2,window.devicePixelRatio||1))));});
    if(r.advertencias&&r.advertencias.length)card.appendChild(h("div",{class:"err"},"Advertencias: "+r.advertencias.join(" · ")));
    if(r.salidaMinCrudo!=null)card.appendChild(h("div",{class:"meta"},"Salida cruda del modelo: mín "+(+r.salidaMinCrudo).toFixed(3)+", máx "+(+r.salidaMaxCrudo).toFixed(3)+" · tensores «"+r.inputName+"» → «"+r.outputName+"»"));
    var t=r;card.appendChild(h("table",{class:"tm"},
      h("tr",null,h("td",null,"Inferir"),h("td",null,fmtMs(t.msInferir)),h("td",null,"Total"),h("td",null,fmtMs(t.msTotal))),
      h("tr",null,h("td",null,"Preparar"),h("td",null,fmtMs(t.msPreparar)),h("td",null,"Post"),h("td",null,fmtMs(t.msPosproceso))),
      h("tr",null,h("td",null,"Refinar"),h("td",null,fmtMs(t.msRefinar)),h("td",null,"Heap pico"),h("td",null,t.heapPico?fmtMB(t.heapPico):"n/d")),
      h("tr",null,h("td",null,"Cobertura"),h("td",null,(VIEW.ref?t.statsRefinado:t.statsCrudo).cobertura+" %"),h("td",null,"Semitransp."),h("td",null,(VIEW.ref?t.statsRefinado:t.statsCrudo).semitransparente+" %")),
      h("tr",null,h("td",null,"Componentes"),h("td",null,(VIEW.ref?t.statsRefinado:t.statsCrudo).componentes+" (+"+(VIEW.ref?t.statsRefinado:t.statsCrudo).componentesChicos+" chicos)"),h("td",null,"Toca borde"),h("td",null,(VIEW.ref?t.statsRefinado:t.statsCrudo).tocaBorde+" %"))));
    /* valoración manual */
    var R=t.ratings||{crudo:{},refinado:{}};R.crudo=R.crudo||{};R.refinado=R.refinado||{};var F=t.flags||{};
    function rate(lbl,grp,key){var s=h("select",null,h("option",{value:""},"–"),[1,2,3,4,5].map(function(n){return h("option",{value:n},n);}));s.value=(R[grp]&&R[grp][key])||"";
      s.onchange=async function(){R[grp][key]=s.value?+s.value:null;t.ratings=R;await dbPut("runs",t);};return h("label",{class:"rt"},lbl,s);}
    function flag(lbl,key){var c=h("input",{type:"checkbox"});c.checked=!!F[key];c.onchange=async function(){F[key]=c.checked;t.flags=F;await dbPut("runs",t);};return h("label",{class:"fl"},c," ",lbl);}
    card.appendChild(h("details",null,h("summary",null,"Valorar (1 = muy mal · 5 = excelente)"),
      h("div",{class:"hint"},"Máscara cruda (lo que detectó el modelo):"),
      h("div",{class:"rts"},rate("Selección","crudo","sel"),rate("Cabello/pelo/detalle fino","crudo","fino"),rate("Bordes","crudo","bordes"),rate("Transparencia (vidrio, sombras)","crudo","transp")),
      h("div",{class:"hint"},"Tras refinar (filtro guiado: ajusta bordes de lo ya detectado, no recupera lo que el modelo no vio):"),
      h("div",{class:"rts"},rate("Bordes","refinado","bordes"),rate("Cabello/pelo/detalle fino","refinado","fino")),
      h("div",{class:"fls"},flag("Falso positivo (deja fondo u objetos de más)","fp"),flag("Falso negativo (recorta parte del sujeto)","fn"),flag("Agujeros dentro del sujeto","huecos"),flag("Halo visible sobre fondo distinto","halo"),flag("Refinar empeora","refPeor"),flag("Sujeto equivocado (varios sujetos)","sujetoMal")),
      (function(){var ta=h("textarea",{rows:"2",placeholder:"Notas"});ta.value=t.notas||"";ta.onchange=async function(){t.notas=ta.value;await dbPut("runs",t);};return ta;})()));
    var png=t.png;card.appendChild(h("div",{class:"row"},
      (function(){var b=h("button",{type:"button"},"Guardar PNG ("+(VIEW.ref?"refinado":"crudo")+")");b.onclick=function(){exportarPNG(t,VIEW.ref);};return b;})(),
      png?h("small",{class:png.ok?"okk":"err"},png.ok?"PNG con transparencia real ✔ ("+fmtMB(png.bytes)+", "+fmtMs(png.ms)+")":"PNG falló: "+(png.error||"sin transparencia")):null));
    grid.appendChild(card);})(rs[i]);
  out.appendChild(grid);
  /* acuerdo entre motores */
  var oks=rs.filter(function(r){return r.status==="ok";});
  if(oks.length>1){var tb=h("table",{class:"tm"},h("tr",null,h("td",null,"Acuerdo IoU (crudas)"),oks.map(function(r){return h("td",null,r.engine.slice(0,10)+"·"+r.ep);})));
    for(var a=0;a<oks.length;a++){var tr=h("tr",null,h("td",null,oks[a].engine.slice(0,10)+"·"+oks[a].ep));for(var b2=0;b2<oks.length;b2++){var td=h("td",null,"…");tr.appendChild(td);}tb.appendChild(tr);}
    out.appendChild(tb);
    (async function(){var Ms=[];for(var q=0;q<oks.length;q++)Ms.push(await maskDe(oks[q],false));var rows=tb.querySelectorAll("tr");for(var a2=0;a2<oks.length;a2++){var cells=rows[a2+1].querySelectorAll("td");for(var b3=0;b3<oks.length;b3++)cells[b3+1].textContent=Ms[a2]&&Ms[b3]?iou(Ms[a2],Ms[b3]).toFixed(3):"–";}})();}
  var ci=h("div",{class:"hint"},"Cargas de motor (sesión): ");cargas.forEach(function(c){ci.appendChild(h("div",{class:"meta"},c.engine+"·"+c.ep+" ORT "+c.ortVersion+": "+(c.status==="ok"&&c.contratoDiferencias&&c.contratoDiferencias.length?"[contrato: "+c.contratoDiferencias.join("; ")+"] ":"")+(c.status==="ok"?"sesión creada en "+fmtMs(c.createMs)+" (lectura "+fmtMs(c.readMs)+", runtime "+fmtMs(c.initMs)+", hilos "+c.threads+")":c.status==="running"?"INTERRUMPIDA al cargar (posible falta de memoria)":"ERROR: "+c.error)));});out.appendChild(ci);if(tok===RTOK)box.replaceChildren(out);}
function setVista(k,v){VIEW[k]=v;document.querySelectorAll("[data-v='"+k+"']").forEach(function(b){b.classList.toggle("on",b.dataset.val==String(v));});renderResultados();}

/* ---------- alojamiento ---------- */
async function comprobarAlojamiento(){
  var out=$("#hostOut"),res=[];out.textContent="Comprobando…";
  for(var i=0;i<MANIFEST.modelos.length;i++){var M=MANIFEST.modelos[i];if(!M.habilitado&&!Q.get("todos"))continue;var r={id:M.id,url:M.url};var t0=performance.now();
    try{var rp=await fetch(M.url,{headers:{Range:"bytes=0-0"},mode:"cors"});r.estado=rp.status;r.urlFinal=rp.url;r.cors=true;r.acceptRanges=rp.headers.get("accept-ranges");r.contentRange=rp.headers.get("content-range");r.contentLength=rp.headers.get("content-length");r.etag=rp.headers.get("etag");r.commit=rp.headers.get("x-repo-commit");r.linkedEtag=rp.headers.get("x-linked-etag");r.cacheControl=rp.headers.get("cache-control");
      r.rangeFunciona=rp.status===206;try{await rp.body.cancel();}catch(e){}}
    catch(e){r.cors=false;r.error=e.message+" (CORS bloqueado, sin conexión o URL inválida)";}
    r.ms=performance.now()-t0;res.push(r);}
  log("alojamiento",res);out.textContent=JSON.stringify(res,null,1);return res;}

/* ---------- informe ---------- */
async function armarInforme(){
  var runs=(await dbAll("runs")).map(function(r){var c=Object.assign({},r);delete c.rawBlob;delete c.refBlob;return c;});
  var fotos=(await dbAll("fotos")).map(function(f){return {slot:f.slot,cat:f.cat,size:f.size,w:f.w,h:f.h,type:f.type};});
  var metas=await dbAll("meta"),evs=await dbAll("events");
  return {lab:LAB_VERSION,generado:new Date().toISOString(),entorno:await entorno(),ortVersionSeleccionada:ortVer(),manifiesto:MANIFEST,fotos:fotos,descargas:metas,corridas:runs,eventos:evs};}
async function exportarInforme(){var inf=await armarInforme(),blob=new Blob([JSON.stringify(inf,null,1)],{type:"application/json"}),name="r10b0_resultados_"+Date.now()+".json";
  var file=new File([blob],name,{type:"application/json"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return;}catch(e){}}
  var a=h("a",{href:URL.createObjectURL(blob),download:name});document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},500);}
async function exportarCSV(){var inf=await armarInforme(),cols=["slot","cat","engine","ep","ortVersion","modelSha","shaVerificado","status","enLinea","msDecodificar","msPreparar","msInferir","msPosproceso","msRefinar","msTotal","heapPico","tamTrabajo"],L=[cols.concat(["cobCrudo","semiCrudo","compCrudo","cobRef","compRef","sel","fino","bordes","refBordes","refFino","fp","fn","huecos","halo","refPeor","pngOk"]).join(",")];
  inf.corridas.filter(function(r){return r.tipo==="corrida";}).forEach(function(r){var R=r.ratings||{},c=R.crudo||{},f=R.refinado||{},F=r.flags||{},sc=r.statsCrudo||{},sr=r.statsRefinado||{};
    L.push(cols.map(function(k){return JSON.stringify(r[k]==null?"":r[k]);}).concat([sc.cobertura,sc.semitransparente,sc.componentes,sr.cobertura,sr.componentes,c.sel,c.fino,c.bordes,f.bordes,f.fino,F.fp?1:"",F.fn?1:"",F.huecos?1:"",F.halo?1:"",F.refPeor?1:"",r.png?(r.png.ok?1:0):""]).join(","));});
  var blob=new Blob([L.join("\n")],{type:"text/csv"}),a=h("a",{href:URL.createObjectURL(blob),download:"r10b0_resumen.csv"});document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},500);}

/* ---------- arranque ---------- */
/* los parámetros de prueba (?manifest=) sólo se aceptan en localhost: un enlace ajeno no puede cambiar el manifiesto ni el runtime */
var LOCALHOST=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
async function iniciar(){
  try{MANIFEST=await (await fetch((LOCALHOST&&Q.get("manifest"))||"modelos.json",{cache:"no-store"})).json();}catch(e){$("#app").textContent="No se pudo leer modelos.json: "+e.message;return;}
  try{DB=await openDb();}catch(e){$("#app").textContent="No se pudo abrir IndexedDB: "+e.message;return;}
  (await dbAll("events")).slice(-100).forEach(function(e){EVENTS.push(e);});
  /* recuperación tras cierre/recarga: corridas que quedaron «running» */
  var runs=await dbAll("runs"),inter=runs.filter(function(r){return r.status==="running";});
  for(var i=0;i<inter.length;i++){inter[i].status="interrumpida";inter[i].interrumpidaDetectadaEn=Date.now();await dbPut("runs",inter[i]);}
  if(inter.length){log("recuperacion",{interrumpidas:inter.map(function(r){return r.id;})});$("#banner").hidden=false;$("#banner").textContent="La sesión anterior terminó de golpe durante "+inter.length+" corrida(s): "+inter.map(function(r){return r.slot+" · "+r.engine+"/"+r.ep;}).join("; ")+". Quedaron marcadas como «interrumpidas» (probable falta de memoria o cierre del navegador). Las demás se conservan.";}
  var ev=await reconciliar();if(ev.length){$("#banner").hidden=false;$("#banner").textContent+=" Modelos expulsados por el sistema: "+ev.join(", ")+".";}
  var sel=$("#ortSel");MANIFEST.ort.versiones.forEach(function(v){sel.appendChild(h("option",{value:v.v},"ONNX Runtime Web "+v.v));});sel.value=MANIFEST.ort.porDefecto;
  ENV=await entorno();$("#envOut").textContent=JSON.stringify(ENV,null,1);
  $("#gpuInfo").textContent=(ENV.gpu.navigatorGpu?"navigator.gpu presente (no implica compatibilidad con ONNX Runtime). ":"navigator.gpu NO disponible. ")+(ENV.ios?"Dispositivo iOS: la tabla oficial de ONNX Runtime Web no declara WebGPU en Safari/Chrome iOS; la ruta obligatoria es WASM/CPU.":"");
  renderMotores();await renderFotos();await renderModelos();await renderResultados();renderLog();
  window.addEventListener("online",function(){log("red",{enLinea:true});});window.addEventListener("offline",function(){log("red",{enLinea:false});});
  $("#btnRun").onclick=ejecutar;$("#btnStop").onclick=detener;$("#btnEnv").onclick=async function(){ENV=await entorno();$("#envOut").textContent=JSON.stringify(ENV,null,1);log("entorno",ENV);};
  $("#btnRtW").onclick=function(){comprobarRuntime("wasm");};$("#btnRtG").onclick=function(){comprobarRuntime("webgpu");};
  $("#btnHost").onclick=comprobarAlojamiento;$("#btnJson").onclick=exportarInforme;$("#btnCsv").onclick=exportarCSV;
  $("#btnPersist").onclick=async function(){try{var ok=await navigator.storage.persist();log("persistencia",{concedida:ok});alert(ok?"Almacenamiento persistente concedido (el sistema evitará borrar los modelos).":"El navegador NO concedió almacenamiento persistente: los modelos podrían ser eliminados.");}catch(e){alert("No disponible: "+e.message);}};
  $("#selFoto").onchange=function(){VIEW.slot=$("#selFoto").value;renderResultados();};
  document.querySelectorAll("[data-v]").forEach(function(b){b.onclick=function(){var v=b.dataset.val;if(b.dataset.v==="ref")v=v==="1";else if(b.dataset.v==="zoom")v=+v;setVista(b.dataset.v,v);};});
  if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1")&&!Q.get("sinsw")){try{await navigator.serviceWorker.register("lab-sw.js");}catch(e){log("sw",{error:e.message});}}
  window.LAB_LISTO=true;}
window.addEventListener("DOMContentLoaded",iniciar);
