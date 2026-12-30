/* Worker de inferencia del laboratorio R10-B.0. Un worker por motor: se termina al acabar para liberar memoria. */
var ort=null,session=null,cfg=null;
var PROTO=1;/* versión del protocolo página<->worker: debe coincidir con PROTO de lab.js; toda respuesta la lleva */
var _pm=self.postMessage.bind(self);function enviar(o,t){o.proto=PROTO;_pm(o,t||[]);}
function errModelo(msg){var e=new Error(msg);e.name="ModeloIncompleto";return e;}
function ser(e){/* ORT-WASM puede lanzar un número (puntero de excepción C++), típico de falta de memoria */
  var num=typeof e==="number",msg=num?("excepción numérica de WASM ("+e+"): probable falta de memoria"):String(e&&e.message||e);
  var mem=num||/memory|alloc|OOM|out of|bad_alloc|buffer allocation/i.test(msg);
  return {name:num?"WasmException":(e&&e.name),message:msg,memoria:!!mem,stack:String(e&&e.stack||"").split("\n").slice(0,4).join(" | ")};}
function f32to16(){/* float32 -> float16 con redondeo al par más cercano (IEEE 754); el acarreo de mantisa se SUMA al exponente */
  var f=new Float32Array(1),u=new Uint32Array(f.buffer);return function(v){f[0]=v;var b=u[0],s=(b>>>16)&0x8000,ex=(b>>>23)&0xff,e=ex-127+15,m=b&0x7fffff;
  if(ex===0xff)return m?(s|0x7e00):(s|0x7c00);
  if(e>=31)return s|0x7c00;
  var sh=13;if(e<=0){if(e<-10)return s;m=m|0x800000;sh=14-e;e=0;}
  var r=(m+((1<<(sh-1))-1)+((m>>sh)&1))>>sh;return s|((e<<10)+r);};}
var toH=f32to16();
function h2f(h){var s=(h&0x8000)?-1:1,e=(h>>10)&0x1f,m=h&0x3ff;if(e===0)return s*Math.pow(2,-14)*(m/1024);if(e===31)return m?NaN:s*Infinity;return s*Math.pow(2,e-15)*(1+m/1024);}
function openDb(){return new Promise(function(ok,ko){var r=indexedDB.open("r10b_lab");r.onsuccess=function(){ok(r.result);};r.onerror=function(){ko(r.error);};});}
async function leerModelo(id,esperado){
  var db=await openDb();
  var parts=await new Promise(function(ok,ko){var tx=db.transaction("parts"),rq=tx.objectStore("parts").getAll(IDBKeyRange.bound(id+"|",id+"|\uffff"));rq.onsuccess=function(){ok(rq.result);};rq.onerror=function(){ko(rq.error);};});
  db.close();parts.sort(function(a,b){return a.idx-b.idx;});
  /* comprobación de integridad ESTRUCTURAL antes de reservar memoria: partes completas, contiguas y con el tamaño total verificado por SHA-256 en la página */
  if(!(typeof esperado==="number"&&esperado>0&&Math.floor(esperado)===esperado))throw errModelo("falta el tamaño total verificado del modelo (usá «Verificar de nuevo»)");
  if(!parts.length)throw errModelo("el modelo no está guardado en IndexedDB (sin partes)");
  var tot=0;
  for(var j=0;j<parts.length;j++){var p=parts[j];
    if(p.idx!==j)throw errModelo("falta la parte "+j+" del modelo (se encontró la "+p.idx+")");
    if(!p.blob||typeof p.blob.size!=="number")throw errModelo("la parte "+j+" no tiene contenido");
    if(typeof p.off==="number"&&p.off!==tot)throw errModelo("desfase en la parte "+j+": empieza en "+p.off+" y debería empezar en "+tot);
    tot+=p.blob.size;}
  if(tot!==esperado)throw errModelo("el tamaño guardado ("+tot+" B) no coincide con el tamaño verificado ("+esperado+" B)");
  var out=new Uint8Array(tot),o=0;
  for(var i=0;i<parts.length;i++){var ab=await parts[i].blob.arrayBuffer();if(ab.byteLength!==parts[i].blob.size)throw errModelo("la parte "+i+" se leyó incompleta");out.set(new Uint8Array(ab),o);o+=ab.byteLength;parts[i].blob=null;}
  if(o!==esperado)throw errModelo("lectura incompleta del modelo ("+o+" de "+esperado+" B)");
  return out;
}
self.onmessage=async function(ev){
  var m=ev.data;if(!m||typeof m.t!=="string")return;
  if(m.proto!==PROTO){enviar({t:m.t,ok:false,error:{name:"ProtocoloIncompatible",message:"protocolo incompatible: el worker usa "+PROTO+" y la página envió "+(m.proto==null?"ninguno":m.proto),esperado:PROTO,recibido:m.proto==null?null:m.proto}});return;}
  try{
    if(m.t==="init"){
      cfg=m;var t0=performance.now();
      importScripts(m.js);/* blob: con bytes ya verificados por SHA-256 en la página */
      ort=self.ort;ort.env.wasm.wasmPaths={mjs:m.mjs,wasm:m.wasm};
      ort.env.wasm.numThreads=m.threads||1;ort.env.wasm.proxy=false;
      enviar({t:"init",ok:true,ms:performance.now()-t0,ortVersion:(ort.env&&ort.env.versions&&ort.env.versions.common)||null,
        isolated:!!self.crossOriginIsolated,threads:ort.env.wasm.numThreads,simd:ort.env.wasm.simd,hasGpu:!!(self.navigator&&self.navigator.gpu)});
    }else if(m.t==="load"){
      var t1=performance.now(),bytes=await leerModelo(m.modelId,m.bytes),tRead=performance.now()-t1,nLeidos=bytes.length,t2=performance.now();
      var so={executionProviders:[m.ep==="webgpu"?"webgpu":"wasm"],graphOptimizationLevel:"all"};
      session=await ort.InferenceSession.create(bytes,so);bytes=null;
      enviar({t:"load",ok:true,bytesLeidos:nLeidos,readMs:tRead,createMs:performance.now()-t2,inputs:session.inputNames,outputs:session.outputNames,ep:so.executionProviders[0]});
    }else if(m.t==="run"){
      var t3=performance.now(),S=m.size,io=m.io,res;
      async function go(mode){
        var data=m.data,tensor;
        if(mode==="fp16"){var u=new Uint16Array(data.length);for(var i=0;i<data.length;i++)u[i]=toH(data[i]);tensor=new ort.Tensor("float16",u,[1,3,S,S]);}
        else tensor=new ort.Tensor("float32",data,[1,3,S,S]);
        var feeds={};feeds[session.inputNames[0]]=tensor;
        return {out:await session.run(feeds),mode:mode};
      }
      try{res=await go(io==="fp16"?"fp16":"fp32");}
      catch(e){if(io==="auto"&&/float16|type|tensor/i.test(String(e&&e.message||e))){res=await go("fp16");}else throw e;}
      var o=res.out[session.outputNames[0]],d=o.data,n=S*S,f=new Float32Array(n);
      var off=Math.max(0,d.length-n);
      /* float16: con Float16Array nativa (ORT la usa si el navegador la tiene) los valores ya son números; con Uint16Array son bits y hay que decodificarlos */
      if(o.type==="float16"&&d instanceof Uint16Array){for(var k=0;k<n;k++)f[k]=h2f(d[off+k]);}else for(var k2=0;k2<n;k2++)f[k2]=d[off+k2];
      var rmn=1e30,rmx=-1e30;for(var qq=0;qq<n;qq++){var vv=f[qq];if(vv<rmn)rmn=vv;if(vv>rmx)rmx=vv;}
      var post=m.post;
      if(post==="sigmoid"){for(var q=0;q<n;q++)f[q]=1/(1+Math.exp(-f[q]));}
      else if(post==="minmax"){var mn=1e30,mx=-1e30;for(var q2=0;q2<n;q2++){var v=f[q2];if(v<mn)mn=v;if(v>mx)mx=v;}var dd=(mx-mn)||1;for(var q3=0;q3<n;q3++)f[q3]=(f[q3]-mn)/dd;}
      enviar({t:"run",ok:true,ms:performance.now()-t3,ioUsed:res.mode,outType:o.type,outArray:(d&&d.constructor&&d.constructor.name)||null,outDims:o.dims,rawMin:rmn,rawMax:rmx,inputName:session.inputNames[0],outputName:session.outputNames[0],mask:f},[f.buffer]);
    }else if(m.t==="probe"){
      var t5=performance.now(),raw=atob("CAhCAhANOjsKDAoBeBIBeSIEUmVsdRIBdFoTCgF4Eg4KDAgBEggKAggBCgIIBGITCgF5Eg4KDAgBEggKAggBCgIIBA=="),bb=new Uint8Array(raw.length);for(var z=0;z<raw.length;z++)bb[z]=raw.charCodeAt(z);
      var ps=await ort.InferenceSession.create(bb,{executionProviders:[m.ep==="webgpu"?"webgpu":"wasm"]});
      var po=await ps.run({x:new ort.Tensor("float32",new Float32Array([-1,2,-3,4]),[1,4])});
      enviar({t:"probe",ok:true,ms:performance.now()-t5,out:Array.prototype.slice.call(po.y.data)});
    }else if(m.t==="dispose"){
      try{if(session&&session.release)await session.release();}catch(e){}session=null;enviar({t:"dispose",ok:true});
    }else{enviar({t:m.t,ok:false,error:{name:"MensajeDesconocido",message:"tipo de mensaje desconocido: "+m.t}});}
  }catch(e){enviar({t:m.t,ok:false,error:ser(e)});}
};
