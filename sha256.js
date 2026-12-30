/* SHA-256 incremental (para verificar modelos grandes sin duplicar memoria). Se contrasta contra crypto en las pruebas. */
(function(g){
  var K=new Uint32Array(64),H0=new Uint32Array(8);
  (function(){var n=0,p=2;function frac(x){return x-Math.floor(x);}
    var primes=[];while(primes.length<64){var ok=true;for(var d=2;d*d<=p;d++)if(p%d===0){ok=false;break;}if(ok)primes.push(p);p++;}
    for(n=0;n<64;n++)K[n]=Math.floor(frac(Math.cbrt(primes[n]))*4294967296)>>>0;
    for(n=0;n<8;n++)H0[n]=Math.floor(frac(Math.sqrt(primes[n]))*4294967296)>>>0;})();
  function Sha256(){this.h=new Uint32Array(H0);this.buf=new Uint8Array(64);this.n=0;this.len=0;this.w=new Uint32Array(64);}
  Sha256.prototype._blk=function(p,o){var w=this.w,h=this.h,i;
    for(i=0;i<16;i++){var j=o+i*4;w[i]=((p[j]<<24)|(p[j+1]<<16)|(p[j+2]<<8)|p[j+3])>>>0;}
    for(i=16;i<64;i++){var a=w[i-15],b=w[i-2];
      var s0=((a>>>7)|(a<<25))^((a>>>18)|(a<<14))^(a>>>3),s1=((b>>>17)|(b<<15))^((b>>>19)|(b<<13))^(b>>>10);
      w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
    var A=h[0],B=h[1],C=h[2],D=h[3],E=h[4],F=h[5],G=h[6],Hh=h[7];
    for(i=0;i<64;i++){
      var S1=((E>>>6)|(E<<26))^((E>>>11)|(E<<21))^((E>>>25)|(E<<7)),ch=(E&F)^(~E&G),t1=(Hh+S1+ch+K[i]+w[i])>>>0;
      var S0=((A>>>2)|(A<<30))^((A>>>13)|(A<<19))^((A>>>22)|(A<<10)),mj=(A&B)^(A&C)^(B&C),t2=(S0+mj)>>>0;
      Hh=G;G=F;F=E;E=(D+t1)>>>0;D=C;C=B;B=A;A=(t1+t2)>>>0;}
    h[0]=(h[0]+A)>>>0;h[1]=(h[1]+B)>>>0;h[2]=(h[2]+C)>>>0;h[3]=(h[3]+D)>>>0;h[4]=(h[4]+E)>>>0;h[5]=(h[5]+F)>>>0;h[6]=(h[6]+G)>>>0;h[7]=(h[7]+Hh)>>>0;};
  Sha256.prototype.update=function(u8){var i=0,l=u8.length;this.len+=l;
    if(this.n){while(i<l&&this.n<64)this.buf[this.n++]=u8[i++];if(this.n===64){this._blk(this.buf,0);this.n=0;}}
    while(i+64<=l){this._blk(u8,i);i+=64;}
    while(i<l)this.buf[this.n++]=u8[i++];return this;};
  Sha256.prototype.hex=function(){var bits=this.len*8,pad=new Uint8Array(((this.len+9+63)>>6<<6)-this.len);
    pad[0]=0x80;var hi=Math.floor(bits/4294967296),lo=bits>>>0,e=pad.length;
    pad[e-8]=hi>>>24;pad[e-7]=hi>>>16;pad[e-6]=hi>>>8;pad[e-5]=hi;pad[e-4]=lo>>>24;pad[e-3]=lo>>>16;pad[e-2]=lo>>>8;pad[e-1]=lo;
    var len=this.len;this.update(pad);this.len=len;var s="";for(var i=0;i<8;i++)s+=("00000000"+this.h[i].toString(16)).slice(-8);return s;};
  g.Sha256=Sha256;
})(typeof self!=="undefined"?self:globalThis);
