/* Worker de inferencia del laboratorio R10-B.0. Un worker por motor: se termina al acabar para liberar memoria. */
var ort=null,session=null,cfg=null;
function ser(e){return {name:e&&e.name,message:String(e&&e.message||e),stack:String(e&&e.stack||"").split("\n").slice(0,4).join(" | ")};}
function f32to16(x){var f=new Float32Array(1),u=new Uint32Array(f.buffer);return function(v){f[0]=v;var b=u[0],s=(b>>>16)&0x8000,e=((b>>>23)&0xff)-127+15,m=b&0x7fffff;
  if(e<=0){if(e<-10)return s;m=(m|0x800000)>>(1-e);return s|((m+0x1000)>>13);}
  if(e>=31)return s|0x7c00;return s|(e<<10)|((m+0x1000)>>13);};}
var toH=f32to16();
function h2f(h){var s=(h&0x8000)?-1:1,e=(h>>10)&0x1f,m=h&0x3ff;if(e===0)return s*Math.pow(2,-14)*(m/1024);if(e===31)return m?NaN:s*Infinity;return s*Math.pow(2,e-15)*(1+m/1024);}
function openDb(){return new Promise(function(ok,ko){var r=indexedDB.open("r10b_lab");r.onsuccess=function(){ok(r.result);};r.onerror=function(){ko(r.error);};});}
async function leerModelo(id){
  var db=await openDb();
  var parts=await new Promise(function(ok,ko){var tx=db.transaction("parts"),rq=tx.objectStore("parts").getAll(IDBKeyRange.bound(id+"|",id+"|\uffff"));rq.onsuccess=function(){ok(rq.result);};rq.onerror=function(){ko(rq.error);};});
  db.close();parts.sort(function(a,b){return a.idx-b.idx;});
  var tot=0;parts.forEach(function(p){tot+=p.blob.size;});
  var out=new Uint8Array(tot),o=0;
  for(var i=0;i<parts.length;i++){var ab=await parts[i].blob.arrayBuffer();out.set(new Uint8Array(ab),o);o+=ab.byteLength;parts[i].blob=null;}
  return out;
}
self.onmessage=async function(ev){
  var m=ev.data;
  try{
    if(m.t==="init"){
      cfg=m;var t0=performance.now();
      importScripts(m.js);/* blob: con bytes ya verificados por SHA-256 en la página */
      ort=self.ort;ort.env.wasm.wasmPaths={mjs:m.mjs,wasm:m.wasm};
      ort.env.wasm.numThreads=m.threads||1;ort.env.wasm.proxy=false;
      self.postMessage({t:"init",ok:true,ms:performance.now()-t0,ortVersion:(ort.env&&ort.env.versions&&ort.env.versions.common)||null,
        isolated:!!self.crossOriginIsolated,threads:ort.env.wasm.numThreads,simd:ort.env.wasm.simd,hasGpu:!!(self.navigator&&self.navigator.gpu)});
    }else if(m.t==="load"){
      var t1=performance.now(),bytes=await leerModelo(m.modelId),tRead=performance.now()-t1,t2=performance.now();
      var so={executionProviders:[m.ep==="webgpu"?"webgpu":"wasm"],graphOptimizationLevel:"all"};
      session=await ort.InferenceSession.create(bytes,so);bytes=null;
      self.postMessage({t:"load",ok:true,readMs:tRead,createMs:performance.now()-t2,inputs:session.inputNames,outputs:session.outputNames,ep:so.executionProviders[0]});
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
      if(o.type==="float16"){for(var k=0;k<n;k++)f[k]=h2f(d[off+k]);}else for(var k2=0;k2<n;k2++)f[k2]=d[off+k2];
      var rmn=1e30,rmx=-1e30;for(var qq=0;qq<n;qq++){var vv=f[qq];if(vv<rmn)rmn=vv;if(vv>rmx)rmx=vv;}
      var post=m.post;
      if(post==="sigmoid"){for(var q=0;q<n;q++)f[q]=1/(1+Math.exp(-f[q]));}
      else if(post==="minmax"){var mn=1e30,mx=-1e30;for(var q2=0;q2<n;q2++){var v=f[q2];if(v<mn)mn=v;if(v>mx)mx=v;}var dd=(mx-mn)||1;for(var q3=0;q3<n;q3++)f[q3]=(f[q3]-mn)/dd;}
      self.postMessage({t:"run",ok:true,ms:performance.now()-t3,ioUsed:res.mode,outType:o.type,outDims:o.dims,rawMin:rmn,rawMax:rmx,inputName:session.inputNames[0],outputName:session.outputNames[0],mask:f},[f.buffer]);
    }else if(m.t==="probe"){
      var t5=performance.now(),raw=atob("CAhCAhANOjsKDAoBeBIBeSIEUmVsdRIBdFoTCgF4Eg4KDAgBEggKAggBCgIIBGITCgF5Eg4KDAgBEggKAggBCgIIBA=="),bb=new Uint8Array(raw.length);for(var z=0;z<raw.length;z++)bb[z]=raw.charCodeAt(z);
      var ps=await ort.InferenceSession.create(bb,{executionProviders:[m.ep==="webgpu"?"webgpu":"wasm"]});
      var po=await ps.run({x:new ort.Tensor("float32",new Float32Array([-1,2,-3,4]),[1,4])});
      self.postMessage({t:"probe",ok:true,ms:performance.now()-t5,out:Array.prototype.slice.call(po.y.data)});
    }else if(m.t==="dispose"){
      try{if(session&&session.release)await session.release();}catch(e){}session=null;self.postMessage({t:"dispose",ok:true});
    }
  }catch(e){self.postMessage({t:m.t,ok:false,error:ser(e)});}
};
