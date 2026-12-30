/* Quitafondos CLÁSICO de R9: copia textual de editor-videos/index.html (bgKm, bgBlur, bgMask, bgSmooth). NO EDITAR. */
function bgKm(P,k){
  var n=P.length/3,C=[],i,j,t,it,idx=[];for(i=0;i<n;i++)idx.push(i);
  idx.sort(function(x,y){return (P[x*3]+P[x*3+1]+P[x*3+2])-(P[y*3]+P[y*3+1]+P[y*3+2]);});
  for(j=0;j<k;j++){var q=idx[Math.min(n-1,Math.floor((j+.5)/k*n))];C.push([P[q*3],P[q*3+1],P[q*3+2],0,0,0,0]);}
  for(it=0;it<7;it++){
    C.forEach(function(c){c[3]=c[4]=c[5]=c[6]=0;});
    for(i=0;i<n;i++){var r=P[i*3],g=P[i*3+1],b=P[i*3+2],bd=1e9,bj=0;for(j=0;j<k;j++){var c=C[j],d=(r-c[0])*(r-c[0])+(g-c[1])*(g-c[1])+(b-c[2])*(b-c[2]);if(d<bd){bd=d;bj=j;}}var cc=C[bj];cc[3]+=r;cc[4]+=g;cc[5]+=b;cc[6]++;}
    C.forEach(function(c){if(c[6]>0){c[0]=c[3]/c[6];c[1]=c[4]/c[6];c[2]=c[5]/c[6];}});
  }
  return C;
}
function bgBlur(F,w,h,r){
  var T=new Float32Array(F.length),x,y,k,s,n;
  for(y=0;y<h;y++){for(x=0;x<w;x++){s=0;n=0;for(k=-r;k<=r;k++){var xx=x+k;if(xx>=0&&xx<w){s+=F[y*w+xx];n++;}}T[y*w+x]=s/n;}}
  for(x=0;x<w;x++){for(y=0;y<h;y++){s=0;n=0;for(k=-r;k<=r;k++){var yy=y+k;if(yy>=0&&yy<h){s+=T[yy*w+x];n++;}}F[y*w+x]=s/n;}}
}
function bgMask(a,w,h,tol,fill,noBase){
  var st=Math.max(1,Math.ceil(Math.max(w,h)/420)),sw=Math.max(8,Math.floor(w/st)),sh=Math.max(8,Math.floor(h/st)),n=sw*sh,i,x,y,xx,yy,R=new Float32Array(n*3);
  for(y=0;y<sh;y++)for(x=0;x<sw;x++){var sr=0,sg=0,sb=0,cn=0;for(yy=0;yy<st;yy++)for(xx=0;xx<st;xx++){var p=((y*st+yy)*w+(x*st+xx))*4;if(p<a.length){sr+=a[p];sg+=a[p+1];sb+=a[p+2];cn++;}}R[(y*sw+x)*3]=sr/cn;R[(y*sw+x)*3+1]=sg/cn;R[(y*sw+x)*3+2]=sb/cn;}
  var cx0=sw/2,cy0=sh/2,seedF=new Uint8Array(n),seedB=new Uint8Array(n),rad=new Float32Array(n);
  for(y=0;y<sh;y++)for(x=0;x<sw;x++){if(x<sw*.04||x>=sw*.96||y<sh*.04||y>=sh*.96)seedB[y*sw+x]=1;}
  function setCenter(){for(y=0;y<sh;y++)for(x=0;x<sw;x++){var q=y*sw+x,dx=(x-cx0)/(sw/2),dy=(y-cy0)/(sh/2),rr=Math.sqrt(dx*dx+dy*dy);rad[q]=rr;seedF[q]=rr<.2?1:0;if(seedB[q])seedF[q]=0;}}
  setCenter();
  function samples(lab,val,max){var arr=[],step=Math.max(1,Math.floor(n/max)),k2;for(k2=0;k2<n;k2+=step)if(lab[k2]===val||(val===2&&lab[k2]!==undefined&&false))arr.push(R[k2*3],R[k2*3+1],R[k2*3+2]);return arr;}
  var lab=new Uint8Array(n);
  /* enfoque: el producto está nítido y el fondo desenfocado */
  var FO=new Float32Array(n),FC=new Float32Array(n),foOK=false,foB=0,foF=0,pbb=null;
  (function(){var lp,l0,l1,l2,gg,cell;
    for(y=0;y<h-1;y++){cell=((y/st)|0);if(cell>=sh)cell=sh-1;for(x=0;x<w-1;x++){lp=(y*w+x)*4;l0=a[lp]*.3+a[lp+1]*.59+a[lp+2]*.11;l1=a[lp+4]*.3+a[lp+5]*.59+a[lp+6]*.11;lp+=w*4;l2=a[lp]*.3+a[lp+1]*.59+a[lp+2]*.11;gg=Math.abs(l1-l0)+Math.abs(l2-l0);if(gg>60)gg=60;var ci=cell*sw+Math.min(sw-1,(x/st)|0);FO[ci]+=gg;FC[ci]++;}}
    var sb=0,nb=0,srt=[];for(i=0;i<n;i++){if(FC[i])FO[i]/=FC[i];if(seedB[i]){sb+=FO[i];nb++;}srt.push(FO[i]);}
    foB=nb?sb/nb:0;srt.sort(function(u,v){return u-v;});var t85=srt[Math.floor(n*.85)],st2=0,sn=0;for(i=0;i<n;i++)if(FO[i]>=t85){st2+=FO[i];sn++;}
    var fo1=sn?st2/sn:0,ok1=fo1>3&&fo1>1.7*foB&&!window.__NOFO;
    if(ok1){var FO0=new Float32Array(FO);for(i=0;i<n;i++)FO[i]=Math.log(FO[i]+1);var rr0=Math.max(2,Math.round(sw*.045));bgBlur(FO,sw,sh,rr0);bgBlur(FO,sw,sh,rr0);
      var lb=Math.log(foB+1),lf=Math.log(fo1+1),th=lb+.35*(lf-lb),xs=[],ys=[];
      for(i=0;i<n;i++)if(FO[i]>th&&!seedB[i]){xs.push(i%sw);ys.push((i/sw)|0);}
      if(xs.length>n*.004){var xs3=xs.slice().sort(function(u,v){return u-v;}),ys3=ys.slice().sort(function(u,v){return u-v;}),L3=xs3.length;pbb=[xs3[Math.floor(L3*.03)],xs3[Math.floor(L3*.97)],ys3[Math.floor(L3*.03)],ys3[Math.floor(L3*.97)]];}
      if(xs.length>n*.004&&FO[((sh/2)|0)*sw+((sw/2)|0)]<th){xs.sort(function(u,v){return u-v;});ys.sort(function(u,v){return u-v;});cx0=xs[xs.length>>1];cy0=ys[ys.length>>1];setCenter();}
      var sf=0,nf=0;for(i=0;i<n;i++)if(seedF[i]||rad[i]<.35){sf+=FO0[i];nf++;}
      foF=Math.log((nf?sf/nf:0)+1);foB=lb;foOK=foF>foB+.5;}
  })();
  for(i=0;i<n;i++)lab[i]=seedF[i]?1:(seedB[i]?0:2);
  var S=new Float32Array(n),bias=((+tol||60)/1.5-40)*.9,fgC,bgC,it,k;
  for(it=0;it<7;it++){
    var fp=[],bp=[],stp=Math.max(1,Math.floor(n/2500)),fin=it>=4;
    for(i=0;i<n;i+=stp){if(lab[i]===1){if(fin){var cx2=i%sw,cy2=(i-cx2)/sw;if(!(cx2>0&&cx2<sw-1&&cy2>0&&cy2<sh-1&&lab[i-1]===1&&lab[i+1]===1&&lab[i-sw]===1&&lab[i+sw]===1))continue;}fp.push(R[i*3],R[i*3+1],R[i*3+2]);}else if(lab[i]===0)bp.push(R[i*3],R[i*3+1],R[i*3+2]);}
    if(fp.length<30||bp.length<30)break;
    fgC=bgKm(fp,fin?7:5);bgC=bgKm(bp,7);
    for(i=0;i<n;i++){var r=R[i*3],g=R[i*3+1],b=R[i*3+2],df=1e9,db=1e9,d;
      for(k=0;k<fgC.length;k++){var c=fgC[k];d=(r-c[0])*(r-c[0])+(g-c[1])*(g-c[1])+(b-c[2])*(b-c[2]);if(d<df)df=d;}
      for(k=0;k<bgC.length;k++){var c2=bgC[k];d=(r-c2[0])*(r-c2[0])+(g-c2[1])*(g-c2[1])+(b-c2[2])*(b-c2[2]);if(d<db)db=d;}
      S[i]=Math.sqrt(db)-Math.sqrt(df)+(0.95-rad[i])*(fin?6:26);if(foOK){var fv=(FO[i]-foB)/(foF-foB+1e-6);fv=fv<-.5?-.5:fv>1.3?1.3:fv;S[i]+=(fv-.45)*(fv>.45?42:20);}}
    if(fin)bgBlur(S,sw,sh,1);else{bgBlur(S,sw,sh,2);bgBlur(S,sw,sh,2);}
    for(i=0;i<n;i++){if(seedF[i])lab[i]=1;else if(seedB[i])lab[i]=0;else lab[i]=S[i]>bias?1:0;}
  }
  /* quedarse con la pieza principal y rellenar huecos */
  var comp=new Int32Array(n),cs=[],q2=new Int32Array(n),nc=0;
  for(i=0;i<n;i++){if(lab[i]!==1||comp[i])continue;nc++;var qh=0,qt=0;q2[qt++]=i;comp[i]=nc;var cnt=0;
    while(qh<qt){var pp=q2[qh++],px=pp%sw,py=(pp-px)/sw;cnt++;
      if(px>0&&lab[pp-1]===1&&!comp[pp-1]){comp[pp-1]=nc;q2[qt++]=pp-1;}if(px<sw-1&&lab[pp+1]===1&&!comp[pp+1]){comp[pp+1]=nc;q2[qt++]=pp+1;}
      if(py>0&&lab[pp-sw]===1&&!comp[pp-sw]){comp[pp-sw]=nc;q2[qt++]=pp-sw;}if(py<sh-1&&lab[pp+sw]===1&&!comp[pp+sw]){comp[pp+sw]=nc;q2[qt++]=pp+sw;}}
    cs[nc]=cnt;}
  var big=0;for(i=1;i<=nc;i++)if(cs[i]>big)big=cs[i];
  var keep=new Uint8Array(n);for(i=0;i<n;i++)if(comp[i]&&cs[comp[i]]>=big*.18)keep[i]=1;
  /* huecos: fondo que no toca el borde y es chico */
  var vis=new Uint8Array(n),qh2=0,qt2=0;
  for(x=0;x<sw;x++){[x,(sh-1)*sw+x].forEach(function(p){if(!keep[p]&&!vis[p]){vis[p]=1;q2[qt2++]=p;}});}
  for(y=0;y<sh;y++){[y*sw,y*sw+sw-1].forEach(function(p){if(!keep[p]&&!vis[p]){vis[p]=1;q2[qt2++]=p;}});}
  while(qh2<qt2){var p3=q2[qh2++],ax=p3%sw,ay=(p3-ax)/sw;
    if(ax>0&&!keep[p3-1]&&!vis[p3-1]){vis[p3-1]=1;q2[qt2++]=p3-1;}if(ax<sw-1&&!keep[p3+1]&&!vis[p3+1]){vis[p3+1]=1;q2[qt2++]=p3+1;}
    if(ay>0&&!keep[p3-sw]&&!vis[p3-sw]){vis[p3-sw]=1;q2[qt2++]=p3-sw;}if(ay<sh-1&&!keep[p3+sw]&&!vis[p3+sw]){vis[p3+sw]=1;q2[qt2++]=p3+sw;}}
  var hole=new Uint8Array(n),hq=new Int32Array(n);
  for(i=0;i<n;i++){if(keep[i]||vis[i]||hole[i])continue;var h0=0,h1=0;hq[h1++]=i;hole[i]=1;
    while(h0<h1){var pp2=hq[h0++],hx=pp2%sw,hy=(pp2-hx)/sw;
      if(hx>0&&!keep[pp2-1]&&!vis[pp2-1]&&!hole[pp2-1]){hole[pp2-1]=1;hq[h1++]=pp2-1;}if(hx<sw-1&&!keep[pp2+1]&&!vis[pp2+1]&&!hole[pp2+1]){hole[pp2+1]=1;hq[h1++]=pp2+1;}
      if(hy>0&&!keep[pp2-sw]&&!vis[pp2-sw]&&!hole[pp2-sw]){hole[pp2-sw]=1;hq[h1++]=pp2-sw;}if(hy<sh-1&&!keep[pp2+sw]&&!vis[pp2+sw]&&!hole[pp2+sw]){hole[pp2+sw]=1;hq[h1++]=pp2+sw;}}
    if(h1>=n*.012){var rmH=true;
      if(h1<n*.06&&bgC&&bgC.length){var mr=0,mg=0,mb=0,zz,dbm=1e9,dd;for(zz=0;zz<h1;zz++){mr+=R[hq[zz]*3];mg+=R[hq[zz]*3+1];mb+=R[hq[zz]*3+2];}mr/=h1;mg/=h1;mb/=h1;
        for(zz=0;zz<bgC.length;zz++){dd=(mr-bgC[zz][0])*(mr-bgC[zz][0])+(mg-bgC[zz][1])*(mg-bgC[zz][1])+(mb-bgC[zz][2])*(mb-bgC[zz][2]);if(dd<dbm)dbm=dd;}
        /* un hueco cerrado (ojos, dientes, brillos) solo se quita si es grande o tiene justo el color del fondo y no es blanco */
        rmH=Math.sqrt(dbm)<28&&(mr*.3+mg*.59+mb*.11)<225;}
      if(rmH)for(var z=0;z<h1;z++){hole[hq[z]]=2;}}}
  var sc=document.createElement("canvas");sc.width=sw;sc.height=sh;var sg2=sc.getContext("2d"),sd=sg2.createImageData(sw,sh);
  var FG=new Uint8Array(n);for(i=0;i<n;i++)FG[i]=(keep[i]||(!vis[i]&&hole[i]!==2))?1:0;
  /* proteger detalles: lo que queda rodeado por el personaje en 3 de 4 direcciones (pies, huecos entre partes) se queda */
  if(fill>0){var D=Math.max(2,Math.round(fill/100*.3*Math.max(sw,sh))),dL=new Int16Array(n),dR=new Int16Array(n),dU=new Int16Array(n),dD=new Int16Array(n),ls;
    for(y=0;y<sh;y++){ls=-9999;for(x=0;x<sw;x++){if(FG[y*sw+x])ls=x;dL[y*sw+x]=Math.min(9999,x-ls);}ls=9999;for(x=sw-1;x>=0;x--){if(FG[y*sw+x])ls=x;dR[y*sw+x]=Math.min(9999,ls-x);}}
    for(x=0;x<sw;x++){ls=-9999;for(y=0;y<sh;y++){if(FG[y*sw+x])ls=y;dU[y*sw+x]=Math.min(9999,y-ls);}ls=9999;for(y=sh-1;y>=0;y--){if(FG[y*sw+x])ls=y;dD[y*sw+x]=Math.min(9999,ls-y);}}
    var ADD=new Uint8Array(n);for(i=0;i<n;i++){var fvq=foOK?(FO[i]-foB)/(foF-foB+1e-6):0;if(!FG[i]&&(foOK?fvq>.3&&(S[i]>bias-20||fvq>.75):S[i]>bias-20)&&((dL[i]<=D)+(dR[i]<=D)+(dU[i]<=D)+(dD[i]<=D))>=3)ADD[i]=1;}
    for(i=0;i<n;i++)if(ADD[i])FG[i]=1;}
  /* lo claramente desenfocado no es el producto */
  if(foOK){var F2=new Float32Array(FO),rr2=Math.max(2,Math.round(sw*.035));bgBlur(F2,sw,sh,rr2);bgBlur(F2,sw,sh,rr2);
    var RM=new Uint8Array(n),RT=new Uint8Array(n),ro=Math.max(2,Math.round(sw*.012)),ri,pq;
    for(i=0;i<n;i++){if(pbb){x=i%sw;y=(i-x)/sw;if(x>=pbb[0]-sw*.03&&x<=pbb[1]+sw*.03&&y>=pbb[2]-sh*.03&&y<=pbb[3]+sh*.03)continue;}else continue;if(FG[i]&&(F2[i]-foB)/(foF-foB+1e-6)<(window.__F2||.42)&&S[i]<bias+45&&FO[i]<foB+(foF-foB)*.5)RM[i]=1;}
    /* solo se saca lo grueso: lo finito (argollas, colas, ganchos) se conserva */
    for(ri=0;ri<ro;ri++){RT.set(RM);for(i=0;i<n;i++){if(!RT[i])continue;x=i%sw;y=(i-x)/sw;if(x===0||y===0||x===sw-1||y===sh-1||!RT[i-1]||!RT[i+1]||!RT[i-sw]||!RT[i+sw])RM[i]=0;}}
    for(ri=0;ri<ro;ri++){RT.set(RM);for(i=0;i<n;i++){if(RT[i])continue;x=i%sw;y=(i-x)/sw;if((x>0&&RT[i-1])||(x<sw-1&&RT[i+1])||(y>0&&RT[i-sw])||(y<sh-1&&RT[i+sw]))RM[i]=1;}}
    for(i=0;i<n;i++)if(RM[i])FG[i]=0;}
  if(foOK){var CD=new Uint8Array(n),fgt=0,cl9=new Int32Array(n),q9=new Int32Array(n),ncc=0;
    for(i=0;i<n;i++){if(FG[i]){fgt++;if((FO[i]-foB)/(foF-foB+1e-6)<.15&&S[i]<bias+40)CD[i]=1;}}
    for(i=0;i<n;i++){if(!CD[i]||cl9[i])continue;ncc++;var h9=0,t9=0,c9=0,l9=[];q9[t9++]=i;cl9[i]=ncc;
      while(h9<t9){var p9=q9[h9++],x9=p9%sw,y9=(p9-x9)/sw;c9++;
        if(x9>0&&CD[p9-1]&&!cl9[p9-1]){cl9[p9-1]=ncc;q9[t9++]=p9-1;}if(x9<sw-1&&CD[p9+1]&&!cl9[p9+1]){cl9[p9+1]=ncc;q9[t9++]=p9+1;}
        if(y9>0&&CD[p9-sw]&&!cl9[p9-sw]){cl9[p9-sw]=ncc;q9[t9++]=p9-sw;}if(y9<sh-1&&CD[p9+sw]&&!cl9[p9+sw]){cl9[p9+sw]=ncc;q9[t9++]=p9+sw;}}
      if(c9<fgt*.05)for(var z9=0;z9<t9;z9++)FG[q9[z9]]=0;}}
  /* base donde apoya (pedestal, soporte): parte angosta y apagada debajo del cuerpo */
  if(!noBase){var rw=new Int32Array(sh),yt=-1,yb=-1,wmx=0;
    for(y=0;y<sh;y++){var c0=0;for(x=0;x<sw;x++)c0+=FG[y*sw+x];rw[y]=c0;if(c0>sw*.01){if(yt<0)yt=y;yb=y;}if(c0>wmx)wmx=c0;}
    if(yt>=0&&yb-yt>sh*.2){var yy=yb;while(yy>yt+(yb-yt)*.6&&rw[yy]<wmx*.6)yy--;var bh0=yb-yy;
      if(bh0>(yb-yt)*.03&&bh0<(yb-yt)*.4){var ss=0,cn=0,lm=0;for(y=yy+1;y<=yb;y++)for(x=0;x<sw;x++)if(FG[y*sw+x]){var ri=(y*sw+x)*3,mx=Math.max(R[ri],R[ri+1],R[ri+2]),mn=Math.min(R[ri],R[ri+1],R[ri+2]);ss+=mx?(mx-mn)/mx:0;lm+=mx;cn++;}
        if(cn&&ss/cn<.28&&lm/cn>110){for(y=yy+1;y<=yb;y++)for(x=0;x<sw;x++)FG[y*sw+x]=0;}}}}
  /* sacar manchas sueltas chicas (restos del fondo, marcas de agua) */
  (function(){var F0=new Uint8Array(FG),r0=Math.max(2,Math.round(sw*.015)),tmp=new Uint8Array(n),it2,cl=new Int32Array(n),qq=new Int32Array(n),sz=[0],nc2=0,qa,qb,cnt,pp,px,py,mxs=0;
    for(it2=0;it2<r0;it2++){tmp.set(FG);for(i=0;i<n;i++){if(!tmp[i])continue;px=i%sw;py=(i-px)/sw;if(px===0||px===sw-1||py===0||py===sh-1)continue;if(!tmp[i-1]||!tmp[i+1]||!tmp[i-sw]||!tmp[i+sw])FG[i]=0;}}
    for(i=0;i<n;i++){if(!FG[i]||cl[i])continue;nc2++;qa=0;qb=0;qq[qb++]=i;cl[i]=nc2;cnt=0;
      while(qa<qb){pp=qq[qa++];cnt++;px=pp%sw;py=(pp-px)/sw;
        if(px>0&&FG[pp-1]&&!cl[pp-1]){cl[pp-1]=nc2;qq[qb++]=pp-1;}if(px<sw-1&&FG[pp+1]&&!cl[pp+1]){cl[pp+1]=nc2;qq[qb++]=pp+1;}
        if(py>0&&FG[pp-sw]&&!cl[pp-sw]){cl[pp-sw]=nc2;qq[qb++]=pp-sw;}if(py<sh-1&&FG[pp+sw]&&!cl[pp+sw]){cl[pp+sw]=nc2;qq[qb++]=pp+sw;}}
      sz[nc2]=cnt;if(cnt>mxs)mxs=cnt;}
    for(i=0;i<n;i++)if(FG[i]&&sz[cl[i]]<mxs*.06)FG[i]=0;
    for(it2=0;it2<r0;it2++){tmp.set(FG);for(i=0;i<n;i++){if(tmp[i]||!F0[i])continue;px=i%sw;py=(i-px)/sw;if((px>0&&tmp[i-1])||(px<sw-1&&tmp[i+1])||(py>0&&tmp[i-sw])||(py<sh-1&&tmp[i+sw]))FG[i]=1;}}})();
  for(i=0;i<n;i++){var fgv=FG[i]?255:0;sd.data[i*4]=sd.data[i*4+1]=sd.data[i*4+2]=255;sd.data[i*4+3]=fgv;}
  sg2.putImageData(sd,0,0);
  var fc=document.createElement("canvas");fc.width=w;fc.height=h;var fg=fc.getContext("2d",{willReadFrequently:true});fg.imageSmoothingEnabled=true;fg.imageSmoothingQuality="high";fg.drawImage(sc,0,0,w,h);
  var fd=fg.getImageData(0,0,w,h).data,M=new Uint8Array(w*h),v;
  for(i=0;i<w*h;i++){v=(fd[i*4+3]-128)*3.4+128;M[i]=v<0?0:v>255?255:v;}
  /* afinar el borde a resolución completa: en la franja del contorno cada píxel se decide por su color */
  if(BGREF&&fgC&&bgC&&fgC.length&&bgC.length){
    var rfB=new Float32Array(w*h),rfM=new Uint8Array(M),rfk,rfd1,rfd2,rfc,rfr,rfg,rfb,rfs,rfv;
    for(i=0;i<w*h;i++)rfB[i]=M[i];bgBlur(rfB,w,h,Math.max(2,Math.round(st*1.7)));
    for(i=0;i<w*h;i++){if(rfB[i]<5||rfB[i]>250)continue;
      rfr=a[i*4];rfg=a[i*4+1];rfb=a[i*4+2];rfd1=1e9;rfd2=1e9;
      for(rfk=0;rfk<fgC.length;rfk++){rfc=fgC[rfk];rfs=(rfr-rfc[0])*(rfr-rfc[0])+(rfg-rfc[1])*(rfg-rfc[1])+(rfb-rfc[2])*(rfb-rfc[2]);if(rfs<rfd1)rfd1=rfs;}
      for(rfk=0;rfk<bgC.length;rfk++){rfc=bgC[rfk];rfs=(rfr-rfc[0])*(rfr-rfc[0])+(rfg-rfc[1])*(rfg-rfc[1])+(rfb-rfc[2])*(rfb-rfc[2]);if(rfs<rfd2)rfd2=rfs;}
      rfv=128+(Math.sqrt(rfd2)-Math.sqrt(rfd1)-bias)*7+(M[i]-128)*.35;rfM[i]=rfv<0?0:rfv>255?255:rfv;}
    M=rfM;}
  return M;
}
function bgSmooth(M,w,h){
  var O=new Uint8Array(M),x,y,p,s,k;
  for(y=1;y<h-1;y++)for(x=1;x<w-1;x++){p=y*w+x;
    if(M[p]===M[p-1]&&M[p]===M[p+1]&&M[p]===M[p-w]&&M[p]===M[p+w])continue;
    s=0;for(k=-1;k<=1;k++){s+=M[p-w+k]+M[p+k]+M[p+w+k];}O[p]=s/9;}
  return O;
}
var BGM=new WeakMap(),BGREF=true;
