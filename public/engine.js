'use strict';
let W=720,H=1280,out=document.getElementById('out'),x2,glc,gl;
// ---------- matematika ----------
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1)),lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function mm(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
const T=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1],S=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
const RX=a=>[1,0,0,0,0,Math.cos(a),Math.sin(a),0,0,-Math.sin(a),Math.cos(a),0,0,0,0,1];
const RY=a=>[Math.cos(a),0,-Math.sin(a),0,0,1,0,0,Math.sin(a),0,Math.cos(a),0,0,0,0,1];
const RZ=a=>[Math.cos(a),Math.sin(a),0,0,-Math.sin(a),Math.cos(a),0,0,0,0,1,0,0,0,0,1];
const M=(...m)=>m.reduce(mm);
const tp=(m,p)=>[0,1,2].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]);
function persp(f,a,n,q){const t=1/Math.tan(f/2);return[t/a,0,0,0,0,t,0,0,0,0,(q+n)/(n-q),-1,0,0,2*q*n/(n-q),0];}
function ortho(s,n,q){return[1/s,0,0,0,0,1/s,0,0,0,0,-2/(q-n),0,0,0,-(q+n)/(q-n),1];}
function look(e,c,roll=0){const z=norm(sub(e,c)),x=norm(cross([0,1,0],z)),y=cross(z,x);
 return mm(RZ(roll),[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]);}
// ---------- pembentuk geometri: pos, normal, warna, lokal, pola, tebal garis ----------
let buf=[];
const hex=h=>{if(typeof h!=='string')return[0,0,0];let s=h.trim();if(s[0]==='#')s=s.slice(1);if(s.length===3)s=s[0]+s[0]+s[1]+s[1]+s[2]+s[2];if(!/^[0-9a-fA-F]{6}$/.test(s))return[0,0,0];return[0,2,4].map(i=>parseInt(s.substr(i,2),16)/255);};
const hash01=(i,s)=>{let x=Math.imul((i|0)^Math.imul((s|0)+1,0x9e3779b1),0x85ebca6b);x=Math.imul(x^(x>>>13),0xc2b2ae35);return((x^(x>>>16))>>>0)/4294967296;};
const GAYA_DEFAULT={
 warna:{mode:'asli',gelap:'#140803',terang:'#e8a75a'},
 garis_tepi:{tebal:1,warna:'#2a1408'},
 bayangan:'lembut',
 wajah:true,
 langit:{gradasi:null},
 air:{aktif:false,tinggi:0,pantulan:0.6,riak:0.3},
 filter:{vinyet:0.5,butiran:0,kontras:1,saturasi:1,cahaya_pendar:0.5},
 partikel:null,
 teks:{font:'Montserrat',warna:null,tepi:'#1b0d05',ukuran:50,posisi_y:0.7}};
function resolveGaya(s,sh){const r=(s&&s.gaya)||{},o=(sh&&sh.gaya)||{};
 const m=k=>Object.assign({},GAYA_DEFAULT[k],r[k]||{},o[k]||{});
 const hasPartikel=o.partikel!==undefined||r.partikel!==undefined;
 const partikel=o.partikel!==undefined?o.partikel:(r.partikel!==undefined?r.partikel:null);
 return{warna:m('warna'),garis_tepi:m('garis_tepi'),
  bayangan:o.bayangan!==undefined?o.bayangan:(r.bayangan!==undefined?r.bayangan:GAYA_DEFAULT.bayangan),
  wajah:o.wajah!==undefined?o.wajah:(r.wajah!==undefined?r.wajah:GAYA_DEFAULT.wajah),
  langit:m('langit'),air:m('air'),filter:m('filter'),partikel,hasPartikel,teks:m('teks')};}
const VALID_LATAR=new Set(['sawah','rumah','dalam_rumah','dapur','hutan','pantai','kota','kosong']);
const LATAR_SKY={
 dapur:['#232024','#4a4038'],
 rumah:['#26242b','#52473e'],
 dalam_rumah:['#26242b','#52473e'],
 hutan:['#224142','#7da093'],
 kota:['#1f2c40','#5c7187'],
 kosong:['#0b0c10','#1d2028']};
const LATAR_FOG={
 sawah:[.66,.84,.95],
 pantai:[.68,.86,.96],
 dapur:[.22,.19,.16],
 rumah:[.24,.21,.18],
 dalam_rumah:[.24,.21,.18],
 hutan:[.38,.52,.47],
 kota:[.30,.37,.46],
 kosong:[.08,.09,.12]};
function resolveLatar(s,sh){
 const v=(sh&&sh.latar!==undefined)?sh.latar:(s&&s.latar!==undefined?s.latar:'sawah');
 return VALID_LATAR.has(v)?v:'sawah';}
function isIndoorLatar(l){return l==='dapur'||l==='rumah'||l==='dalam_rumah';}
function tri(m,pts,nrs,col,pat,ol){const c=hex(col);
 // matriks normal (kofaktor) agar skala tak seragam tetap benar
 const a=[m[0],m[1],m[2]],b=[m[4],m[5],m[6]],d=[m[8],m[9],m[10]],A=cross(b,d),B=cross(d,a),C=cross(a,b);
 for(let i=0;i<3;i++){const p=tp(m,pts[i]),n=nrs[i],w=norm(add(add(mul(A,n[0]),mul(B,n[1])),mul(C,n[2])));
  buf.push(p[0],p[1],p[2],w[0],w[1],w[2],c[0],c[1],c[2],pts[i][0],pts[i][1],pts[i][2],pat,ol);}}
function lathe(m,prof,seg,col,pat=0,ol=0){ // prof: [r,y,nr,ny]
 for(let i=0;i<prof.length-1;i++)for(let k=0;k<seg;k++){const a=k/seg*2*Math.PI,b=(k+1)/seg*2*Math.PI;
  const P=(q,t)=>[q[0]*Math.cos(t),q[1],q[0]*Math.sin(t)],N=(q,t)=>[q[2]*Math.cos(t),q[3],q[2]*Math.sin(t)],u=prof[i],v=prof[i+1];
  if(u[0]>1e-4)tri(m,[P(u,a),P(u,b),P(v,a)],[N(u,a),N(u,b),N(v,a)],col,pat,ol);
  if(v[0]>1e-4)tri(m,[P(v,a),P(u,b),P(v,b)],[N(v,a),N(u,b),N(v,b)],col,pat,ol);}}
function ball(m,col,ol=0,pat=0,seg=20){const p=[];const n=Math.max(6,seg>>1);for(let i=0;i<=n;i++){const a=-Math.PI/2+i/n*Math.PI;p.push([Math.cos(a),Math.sin(a),Math.cos(a),Math.sin(a)]);}lathe(m,p,seg,col,pat,ol);}
function cyl(m,r0,r1,col,ol=0,pat=0,seg=10){ // tinggi 0..1
 lathe(m,[[0,0,0,-1],[r0,0,0,-1]],seg,col,pat,ol);lathe(m,[[r0,0,1,r0-r1],[r1,1,1,r0-r1]],seg,col,pat,ol);lathe(m,[[r1,1,0,1],[0,1,0,1]],seg,col,pat,ol);}
function box(m,col,ol=0,pat=0){for(let ax=0;ax<3;ax++)for(const s of[-1,1]){const n=[0,0,0];n[ax]=s;
 const q=(a,b)=>{const p=[0,0,0];p[ax]=s*.5;p[(ax+1)%3]=a*.5;p[(ax+2)%3]=b*.5;return p;};
 const v=s>0?[q(-1,-1),q(1,-1),q(1,1),q(-1,1)]:[q(-1,-1),q(-1,1),q(1,1),q(1,-1)];
 tri(m,[v[0],v[2],v[1]],[n,n,n],col,pat,ol);tri(m,[v[0],v[3],v[2]],[n,n,n],col,pat,ol);}}
function rod(a,b,r,col,ol=0,r1=r){const d=sub(b,a),L=Math.hypot(...d),y=norm(d),x=norm(cross(y,Math.abs(y[2])<.9?[0,0,1]:[1,0,0])),z=cross(x,y);
 cyl([x[0],x[1],x[2],0,y[0]*L,y[1]*L,y[2]*L,0,z[0],z[1],z[2],0,a[0],a[1],a[2],1],r,r1,col,ol,0,8);}
let seed=1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[rnd()*a.length|0];
// ---------- dunia: desa, sawah, kolam, rumah ----------
const POND={x:-5.4,z:-1,w:4.6,d:5.4};
function flower(x,z,h,col,t,big=1){const sw=Math.sin(t*2+x*3+z)*.05;const top=[x+sw,h,z];rod([x,0,z],top,.02*big,'#3f8f2a');
 ball(M(T(x+.07,h*.45,z),RZ(.5),S(.12*big,.02,.05*big)),'#4fae32',0,0,8);
 const m=M(T(...top),RX(.45),RZ(-sw*3));for(let k=0;k<8;k++)ball(M(m,RY(k*Math.PI/4),T(.1*big,0,0),S(.085*big,.025*big,.047*big)),col,.5,0,8);
 ball(M(m,T(0,.02*big,0),S(.055*big,.04*big,.055*big)),'#8a4b12',.5,0,8);}
function bush(x,z,s,c){for(let k=0;k<6;k++)ball(M(T(x+(rnd()-.5)*s*1.6,s*.45+rnd()*s*.5,z+(rnd()-.5)*s),S(s*(.55+rnd()*.3),s*(.5+rnd()*.25),s*(.55+rnd()*.3))),c||pick(['#46b52c','#59c634','#37a12a']),0,0,14);}
function palm(x,z,h){const lean=(rnd()-.5)*1.4;let p=[x,0,z];for(let i=1;i<=7;i++){const q=[x+lean*(i/7)**2,h*i/7,z];rod(p,q,.19-.01*i,i%2?'#8b6a3f':'#7a5b34',.7,.17-.01*i);p=q;}
 for(let k=0;k<8;k++){const a=k*.79+rnd()*.3;let q=p;for(let i=1;i<=7;i++){const n=[p[0]+Math.cos(a)*i*.34,p[1]+.45*Math.sin(i/7*2.6)-.02*i*i,p[2]+Math.sin(a)*i*.34];rod(q,n,.025,'#4d9a2c');
   for(const s of[-1,1])ball(M(T(...n),RY(-a),T(0,-.06,s*.24),RX(s*.45),RY(s*-.5),S(.09,.012,.3)),k%2?'#3fa32c':'#52b833',0,0,6);q=n;}}
 for(let k=0;k<3;k++)ball(M(T(p[0]+Math.cos(k*2)*.2,p[1]-.15,p[2]+Math.sin(k*2)*.2),S(.18,.22,.18)),'#7c9a24',.6,0,10);}
function house(x,z,ry,w){const m=M(T(x,0,z),RY(ry));
 box(M(m,T(0,.15,0),S(w+.5,.3,3.1)),'#a9723f',.6,5);box(M(m,T(0,1.35,0),S(w,2.1,2.5)),'#e8cc8c',.8,1);
 box(M(m,T(-w*.22,1.05,1.27),S(.75,1.5,.07)),'#7a3f1f',.6,5);
 for(const dx of[w*.22]){box(M(m,T(dx,1.45,1.27),S(.9,.75,.06)),'#5d2f16',.6);for(const s of[-1,1])box(M(m,T(dx+s*.62,1.45,1.3),S(.3,.8,.06)),'#1f9c8c',.6);for(let i=-1;i<2;i++)box(M(m,T(dx+i*.23,1.45,1.32),S(.05,.75,.03)),'#c58a4a');}
 for(const s of[-1,1]){box(M(m,T(0,2.85,s*.85),RX(s*.55),S(w+1,.14,2.15)),'#e8531c',1,6);rod(tp(m,[s*(w/2+.1),.3,1.75]),tp(m,[s*(w/2+.1),2.3,1.75]),.07,'#b9853f',.7);}
 box(M(m,T(0,3.45,0),S(w+1.1,.16,.26)),'#a83510',.8);
 for(let i=0;i<5;i++)box(M(m,T(0,2.45+i*.18,0),S(w-.05,.19,2.2-i*.45)),'#b4783c',0,5);}
function fence(x0,z0,x1,z1){const n=Math.max(2,Math.round(Math.hypot(x1-x0,z1-z0)/.75));
 for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*i/n;rod([x,0,z],[x,1+rnd()*.12,z],.055,'#e2b64c',.7);ball(M(T(x,.55,z),S(.066,.025,.066)),'#a97e28',0,0,8);}
 for(const y of[.45,.82])rod([x0,y,z0],[x1,y,z1],.038,'#d2a33c',.6);}
function tuft(x,z,s){for(let k=0;k<4;k++){const a=rnd()*6.3;rod([x,0,z],[x+Math.cos(a)*s*.5,s*(.7+rnd()*.6),z+Math.sin(a)*s*.5],.025,pick(['#3f9e22','#63bb2c','#2f8a1f']),0,.002);}}
function ground(){const {x,z,w,d}=POND,x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;
 const slab=(a,b,c,e)=>box(M(T((a+b)/2,-.6,(c+e)/2),S(b-a,1.2,e-c)),'#62b52f',0,4);
 slab(-45,x0,-60,30);slab(x1,45,-60,30);slab(x0,x1,-60,z0);slab(x0,x1,z1,30);
 box(M(T(x,-.95,z),S(w,.2,d)),'#35584a');
 for(const s of[-1,1]){box(M(T(x+s*(w/2+.13),.01,z),S(.3,.14,d+.55)),'#9a6a35',.4,4);box(M(T(x,.01,z+s*(d/2+.13)),S(w+.55,.14,.3)),'#9a6a35',.4,4);}
 box(M(T(1,.012,-6),S(60,.02,2)),'#e8c983',0,4);box(M(T(-1.9,.016,-.5),S(1,.02,13)),'#d9b16a',0,4);
 box(M(T(2.6,.02,-1),S(6.4,.03,7.4)),'#6e5a2c',0,4);}
function world(t){seed=11;ground();
 // padi
 for(let i=0;i<9;i++)for(let j=0;j<13;j++){const x=.3+i*.55+rnd()*.12,z=-4.1+j*.52+rnd()*.1;
  if(Math.hypot(x-2.6,z-1.2)<.55)continue;
  for(let k=0;k<5;k++){const a=rnd()*6.3,sw=Math.sin(t*1.7+x+z+k)*.04,h=.35+rnd()*.3;rod([x,0,z],[x+Math.cos(a)*.16+sw,h,z+Math.sin(a)*.16],.022,pick(['#8fd034','#a9dc3c','#71ba2a']),0,.004);}}
 // bunga pembatas
 for(let z=-4.4;z<=2.6;z+=.42)for(const x of[-.35,5.55])flower(x+(rnd()-.5)*.22,z+(rnd()-.5)*.2,.4+rnd()*.28,pick(['#ffd21f','#ffd21f','#ff7a1a','#ff5c93','#ffffff']),t);
 for(let x=-.1;x<=5.4;x+=.42)for(const z of[-4.55,2.85])flower(x+(rnd()-.5)*.2,z+(rnd()-.5)*.2,.38+rnd()*.26,pick(['#ffd21f','#ff7a1a','#ff5c93','#ffffff']),t);
 house(-5.5,-9.3,.25,3.6);house(.8,-10,0,4);house(7,-9,-.35,3.4);
 fence(-9,-7.3,-2,-7.3);fence(3,-7.6,11,-7.6);fence(6.6,-5,6.6,4);
 for(const [x,z,h]of[[-9,-9,6],[-2.2,-12,7],[4.2,-12,6.4],[10,-7,5.8],[-10.5,-2,5.2],[9.5,1,6.2],[13,-13,7]])palm(x,z,h);
 for(const [x,z,s]of[[-8.5,-5,.8],[-2.8,-8,.7],[3.7,-8.2,.6],[7.6,-4,.9],[8.2,2.5,.8],[-9,2.5,.9],[-7,5,.6],[4,-15,1.4],[-7,-15,1.6],[12,-4,1.3],[-13,-10,1.7],[10,-15,1.8]])bush(x,z,s);
 for(let i=0;i<14;i++)bush(-30+i*4.6,-22-rnd()*5,2+rnd()*1.3,pick(['#2f9030','#3ea534']));
 for(let i=0;i<7;i++)ball(M(T(-42+i*14,-2,-48),S(11,8+rnd()*4,7)),pick(['#5aa86a','#4c9a70']),0,0,18);
 for(let i=0;i<420;i++){const x=(rnd()-.5)*24,z=(rnd()-.5)*20-1;const inPond=Math.abs(x-POND.x)<2.7&&Math.abs(z-POND.z)<3.1,inField=x>-.6&&x<5.9&&z>-4.8&&z<3.1,path=Math.abs(z+6)<1.1||Math.abs(x+1.9)<.55;
  if(!inPond&&!inField&&!path)tuft(x,z,.12+rnd()*.14);}
 // jembatan kecil & ember
 for(let i=0;i<7;i++)box(M(T(-5.4,.13,1.9+i*.27),S(1.3,.09,.22)),'#a4652c',.8,5);
 cyl(M(T(-2.6,0,1.6),S(1,.55,1)),.25,.34,'#2487e0',1,0,16);ball(M(T(-2.6,.53,1.6),S(.3,.03,.3)),'#8fd8ff',0,0,14);
 for(let i=0;i<14;i++){const x=POND.x-1.8+rnd()*3.6,z=POND.z-2.2+rnd()*3.6;ball(M(T(x,-.14,z),S(.2,.015,.2)),'#3f9c35',.4,0,10);}}
// ---------- dunia alternatif: dapur, rumah, hutan, pantai, kota, kosong ----------
function drawIndoorShell(floorCol,floorPat,wallCol,trimCol,wainscotCol,hasTileBack){
 // apron gelap luas di luar ruangan agar kamera atas/naik tidak melihat langit kosong di bawah lantai
 box(M(T(2.2,-.36,0),S(70,.5,70)),'#181617',0,0);
 // lantai interior utama
 box(M(T(2.2,-.06,1.1),S(12.2,.12,9.8)),floorCol,.3,floorPat);
 // dinding belakang (z=-3.6) dan dinding kiri (x=-3.4)
 box(M(T(2.3,2.25,-3.6),S(12.4,4.5,.24)),wallCol,.5,0);
 box(M(T(-3.4,2.25,1.1),S(.24,4.5,9.6)),wallCol,.5,0);
 // lis bawah (baseboard) & balok kayu atas
 box(M(T(2.3,.12,-3.46),S(12.2,.24,.06)),trimCol,.3,5);
 box(M(T(-3.26,.12,1.1),S(.06,.24,9.5)),trimCol,.3,5);
 box(M(T(2.3,4.45,-3.48),S(12.3,.2,.32)),trimCol,.4,5);
 box(M(T(-3.28,4.45,1.1),S(.32,.2,9.6)),trimCol,.4,5);
 if(hasTileBack){
  // keramik backsplash belakang dapur
  box(M(T(0.4,1.35,-3.46),S(7.4,.95,.05)),'#a7b2ac',.2,1);
 }else{
  // panel kayu bawah dinding (wainscoting)
  box(M(T(2.3,.6,-3.46),S(12.1,1.0,.05)),wainscotCol,.2,5);
  box(M(T(-3.26,.6,1.1),S(.05,1.0,9.4)),wainscotCol,.2,5);
 }
 // pilar sudut & balok plafon parsial (tidak menghalangi kamera tinggi)
 box(M(T(-3.25,2.25,-3.45),S(.32,4.5,.32)),trimCol,.4,5);
 box(M(T(8.25,2.25,-3.45),S(.32,4.5,.32)),trimCol,.4,5);
}
function drawDoor(x,z,col='#5b341c',frameCol='#3b2011'){
 // kusen pintu
 box(M(T(x,1.22,z+.02),S(1.38,2.44,.14)),frameCol,.6,5);
 // daun pintu berpanel
 box(M(T(x,1.16,z+.08),S(1.16,2.28,.08)),col,.6,5);
 box(M(T(x,1.62,z+.125),S(.76,.74,.03)),'#492915',.3,5);
 box(M(T(x,.7,z+.125),S(.76,.74,.03)),'#492915',.3,5);
 // gagang pintu kuningan
 ball(M(T(x+.4,1.05,z+.18),S(.065,.065,.065)),'#d9b04c',.4,0,12);
 box(M(T(x+.4,1.05,z+.13),S(.07,.16,.03)),'#9a762b',.2);
 // keset pintu
 box(M(T(x,.015,z+.68),S(1.25,.03,.6)),'#7a4f32',.3,4);
}
function drawPendantLamp(x,z,shadeCol='#2c3238'){
 rod([x,4.55,z],[x,3.35,z],.025,'#1d1d1f');
 cyl(M(T(x,3.35,z),S(1,.22,1)),.34,.09,shadeCol,.5,0,14);
 ball(M(T(x,3.26,z),S(.1,.1,.1)),'#fff0b8',0,0,12);
}
function drawKitchenWindow(x,z,rotY=0){
 const m=M(T(x,2.0,z),RY(rotY));
 box(M(m,T(0,0,0),S(1.9,1.38,.16)),'#4d321f',.6,5);
 box(M(m,T(0,0,.03),S(1.66,1.14,.05)),'#192433',0,0);
 // pantulan bulan tipis
 box(M(m,T(-.42,.26,.06),S(.22,.22,.02)),'#d8e4f2',0,0);
 box(M(m,T(0,0,.08),S(.06,1.18,.05)),'#4d321f',.3,5);
 box(M(m,T(0,0,.08),S(1.7,.06,.05)),'#4d321f',.3,5);
 box(M(m,T(0,-.72,.12),S(2.05,.09,.28)),'#6b4428',.4,5);
}
function worldDapur(t){
 seed=21;
 drawIndoorShell('#9c9488',1,'#c7c0b2','#4d321f','#6e4d33',true);
 // pola keramik kotak dapur
 for(let ix=-3;ix<9;ix++)for(let iz=-3;iz<5;iz++){
  const dark=(ix+iz)&1;
  box(M(T(ix+.4,.006,iz+.4),S(.98,.012,.98)),dark?'#56534e':'#c4beb2',0,0);
 }
 // jendela malam di dinding kiri
 drawKitchenWindow(-3.26,-.5,Math.PI/2);
 // pintu dapur kayu di dinding belakang kanan (untuk adegan ketukan pintu)
 drawDoor(4.65,-3.54,'#5d351d','#331a0d');
 // jam dinding di atas pintu
 cyl(M(T(4.65,2.95,-3.44),RX(Math.PI/2),S(1,.08,1)),.3,.3,'#e8e0cf',.4,0,18);
 box(M(T(4.65,2.95,-3.35),S(.03,.18,.02)),'#1d1d1f');
 box(M(T(4.71,2.95,-3.35),S(.14,.03,.02)),'#1d1d1f');
 // kulkas di pojok belakang kanan
 box(M(T(6.75,1.08,-2.85),S(1.18,2.16,.95)),'#9ea7ab',.6,0);
 box(M(T(6.75,1.42,-2.35),S(1.12,.04,.04)),'#555c61');
 box(M(T(6.32,1.62,-2.31),S(.05,.38,.08)),'#dde3e6',.2);
 box(M(T(6.32,.96,-2.31),S(.05,.46,.08)),'#dde3e6',.2);
 // meja konter / kabinet dapur sepanjang dinding belakang kiri-tengah
 box(M(T(.3,.45,-2.95),S(6.1,.9,1.0)),'#6e4d33',.7,5);
 box(M(T(.3,.94,-2.95),S(6.28,.1,1.12)),'#3b3d40',.5,0);
 for(let i=0;i<5;i++){
  const cx=-2.05+i*1.18;
  box(M(T(cx,.44,-2.42),S(1.02,.7,.04)),'#5a3c25',.3,5);
  box(M(T(cx+.28,.54,-2.38),S(.05,.16,.04)),'#d6b45a',.2);
 }
 // kompor gas 2 tungku + panci
 box(M(T(-1.05,1.01,-2.95),S(1.38,.07,.78)),'#202226',.4);
 for(const sx of[-1.38,-.72]){
  cyl(M(T(sx,1.05,-2.95),S(1,.04,1)),.2,.18,'#42464c',.2,0,14);
  if(Math.sin(t*7+sx)>-.8)cyl(M(T(sx,1.08,-2.95),S(1,.02,1)),.13,.13,'#3888d4',0,0,12);
 }
 // panci bertutup di atas kompor
 cyl(M(T(-1.38,1.09,-2.95),S(1,.36,1)),.24,.24,'#a8b0b5',.5,0,16);
 cyl(M(T(-1.38,1.45,-2.95),S(1,.05,1)),.26,.12,'#828a90',.4,0,16);
 ball(M(T(-1.38,1.52,-2.95),S(.055,.045,.055)),'#2b2e33',.3,0,8);
 // bak cuci piring & keran
 box(M(T(1.35,.97,-2.95),S(1.1,.05,.68)),'#2c3036',.3);
 rod([1.35,.99,-3.3],[1.35,1.48,-3.3],.035,'#bfc7cc',.3);
 rod([1.35,1.48,-3.3],[1.35,1.46,-3.02],.03,'#bfc7cc',.3);
 rod([1.35,1.46,-3.02],[1.35,1.32,-3.02],.026,'#bfc7cc',.3);
 // talenan & botol
 box(M(T(2.6,1.01,-2.92),S(.72,.04,.46)),'#b8834b',.3,5);
 cyl(M(T(2.2,1.0,.9-3.9),S(1,.32,1)),.07,.06,'#3a6e4c',.3,0,10);
 // rak dinding atas + toples/piring
 for(const ry of[2.18,2.85]){
  box(M(T(.4,ry,-3.22),S(5.2,.08,.56)),'#4d321f',.4,5);
 }
 for(let i=0;i<5;i++){
  cyl(M(T(-1.4+i*.9,2.22,-3.2),S(1,.28+(i%2)*.1,1)),.11,.1,pick(['#d9b88c','#b55d42','#e0d6c2','#5a8278','#8f5e3e']),.3,0,10);
 }
 for(let i=0;i<4;i++){
  cyl(M(T(-.9+i*.8,2.89,-3.2),S(1,.05,1)),.18,.18,'#e6e2d8',.3,0,12);
 }
 // meja makan & 2 kursi di sisi kiri (area tengah x=1.4..4.4 tetap lega untuk aktor)
 box(M(T(-1.35,.82,.95),S(1.85,.09,1.2)),'#784e2e',.6,5);
 for(const sx of[-2.1,-.6])for(const sz of[.48,1.42])box(M(T(sx,.4,sz),S(.1,.8,.1)),'#4d301b',.4,5);
 // kursi kiri & kanan meja
 const drawChair=(x,z,ry)=>{const m=M(T(x,0,z),RY(ry));
  box(M(m,T(0,.46,0),S(.54,.06,.54)),'#694225',.4,5);
  for(const sx of[-.22,.22])for(const sz of[-.22,.22])box(M(m,T(sx,.22,sz),S(.06,.44,.06)),'#472c18',.3);
  box(M(m,T(0,.78,-.24),S(.52,.62,.06)),'#694225',.4,5);};
 drawChair(-2.3,.95,Math.PI/2);
 drawChair(-1.35,-.05,0);
 // cangkir & mangkuk di meja
 cyl(M(T(-1.15,.87,.85),S(1,.13,1)),.07,.07,'#d9d2c5',.3,0,10);
 cyl(M(T(-1.55,.87,1.05),S(1,.1,1)),.17,.11,'#a84b36',.3,0,12);
 // lampu gantung dapur
 drawPendantLamp(2.1,-.5,'#2a2d34');
}
function worldRumah(){
 seed=31;
 drawIndoorShell('#8f653d',5,'#d4c4a8','#593920','#6c4629',false);
 // karpet tenun di area tengah tempat aktor berdiri
 box(M(T(2.5,.012,-.1),S(4.9,.024,3.5)),'#7c3430',.3,4);
 box(M(T(2.5,.018,-.1),S(4.4,.02,3.0)),'#e0cfab',0,0);
 box(M(T(2.5,.022,-.1),S(4.0,.02,2.6)),'#8c3c36',0,4);
 // pintu depan di dinding belakang kanan
 drawDoor(4.65,-3.54,'#693b1f','#3a1f10');
 // jendela lebar dengan gorden di dinding belakang kiri
 drawKitchenWindow(.3,-3.52,0);
 for(const s of[-1,1])box(M(T(.3+s*1.08,1.98,-3.32),S(.36,2.15,.14)),'#465866',.4,4);
 // lukisan berbingkai di tengah dinding belakang
 box(M(T(2.5,2.35,-3.46),S(1.35,.95,.07)),'#4a2e1a',.5,5);
 box(M(T(2.5,2.35,-3.42),S(1.16,.76,.04)),'#6f898f',0,0);
 ball(M(T(2.5,2.2,-3.39),S(.35,.22,.02)),'#3c5e4b',0,0,10);
 // rak buku di dinding kiri
 box(M(T(-2.85,1.2,-1.6),S(.82,2.4,2.1)),'#593820',.6,5);
 for(const sy of[.45,.95,1.45,1.95]){
  box(M(T(-2.85,sy,-1.6),S(.76,.06,1.95)),'#452a16',.3,5);
  for(let b=0;b<5;b++)box(M(T(-2.65,sy+.19,-2.3+b*.32),S(.32,.3+(b%3)*.06,.16)),pick(['#8a3529','#325a6b','#c79a3d','#466e46','#6d4b75']),.2);
 }
 // vas bunga di sisi pintu
 cyl(M(T(6.2,0,-2.95),S(1,.62,1)),.2,.28,'#4f7278',.5,0,14);
 cyl(M(T(6.2,.62,-2.95),S(1,.18,1)),.13,.19,'#4f7278',.4,0,14);
 // sofa di sisi kiri-tengah (area aktor x=1.5..4.4 tetap terbuka)
 box(M(T(-1.45,.28,1.15),S(1.1,.42,2.3)),'#3c5c5b',.6,4);
 box(M(T(-1.9,.68,1.15),S(.3,.82,2.3)),'#324d4c',.5,4);
 for(const s of[-1,1])box(M(T(-1.45,.48,1.15+s*1.08),S(1.05,.52,.22)),'#324d4c',.4,4);
 // meja tamu kecil & teko
 box(M(T(-.15,.36,1.15),S(.85,.08,1.2)),'#694225',.5,5);
 for(const sx of[-.48,.18])for(const sz of[.68,1.62])box(M(T(sx,.17,sz),S(.08,.34,.08)),'#472c18',.3);
 ball(M(T(-.15,.52,1.15),S(.16,.13,.16)),'#d8d0c0',.3,0,10);
 // lampu gantung
 drawPendantLamp(2.3,-.4,'#b89b6a');
}
function pineTree(x,z,h,dark=false){
 cyl(M(T(x,0,z),S(1,h*.36,1)),.26,.16,'#4d3624',.5,5,10);
 const cols=dark?['#1b3b24','#224a2b','#2a5932']:['#244d2a','#2f6333','#3d783d'];
 for(let i=0;i<4;i++){
  const y=h*(.26+i*.17),r=h*(.26-i*.048),lh=h*(.34-i*.03);
  cyl(M(T(x,y,z),S(1,lh,1)),r,.02,cols[i%cols.length],.45,4,10);
 }
}
function forestTree(x,z,h){
 const lean=(rnd()-.5)*.8;
 let p=[x,0,z];
 for(let i=1;i<=4;i++){
  const q=[x+lean*(i/4)**2,h*i*.18,z];
  rod(p,q,.3-.035*i,'#4a3525',.6,.26-.03*i);
  p=q;
 }
 for(let k=0;k<6;k++){
  ball(M(T(p[0]+(rnd()-.5)*1.8,p[1]+rnd()*1.1,p[2]+(rnd()-.5)*1.8),S(1.1+rnd()*.7,.9+rnd()*.5,1.1+rnd()*.7)),pick(['#214b26','#2c5e2c','#3a6e32','#1d3f22']),.4,4,12);
 }
}
function worldHutan(){
 seed=41;
 // tanah lumut gelap & jalan setapak tanah
 box(M(T(1,-.6,-12),S(90,1.2,90)),'#2e4a26',0,4);
 // jalan setapak tanah melengkung halus
 for(let i=0;i<16;i++){
  const pz=6-i*1.35,px=2.1+Math.sin(i*.35)*.9;
  cyl(M(T(px,0,pz),S(1.45,.026,1.25)),1,1,'#5a4530',0,4,16);
 }
 // pohon pinus & pohon rimbun mengelilingi area terang tengah
 const pines=[[-5.2,-4.5,8.2],[-1.8,-7.2,9.4],[1.8,-8.8,8.8],[5.5,-7.5,9.6],[8.6,-4.8,8.5],
  [-8.2,-1.2,7.8],[9.5,.5,8.2],[-6.8,3.2,7.5],[9.2,4.4,7.2],[-11,-9,10.2],[-4,-12,11],[4,-13,10.5],[11,-11,9.8]];
 for(const [x,z,h] of pines)pineTree(x,z,h,z<-7);
 const trees=[[-4.5,-1.5,6.8],[7.4,-1.8,7.1],[-9,-5.5,7.8],[12,-6,8.4],[0,-14,8.6],[-8,-15,9.2],[7,-15,8.8]];
 for(const [x,z,h] of trees)forestTree(x,z,h);
 // batang kayu tumbang berlumut
 rod([-3.4,.28,-3.1],[.1,.24,-4.2],.32,'#4d3623',.6,.26);
 // batu-batu besar & kecil
 for(const [x,z,sx,sy,sz] of [[-2.6,-1.8,.8,.45,.65],[5.8,-2.2,1.05,.55,.8],[6.5,1.2,.65,.38,.5],[-4.8,2.2,.9,.5,.7]]){
  ball(M(T(x,sy*.35,z),S(sx,sy,sz)),'#5a605d',.5,4,12);
 }
 // jamur merah berbintik di dekat batang kayu & batu
 for(const [x,z,s] of [[-2.3,-1.2,1],[-1.9,-1.4,.7],[5.2,-1.7,.9],[-3.0,-2.4,.85]]){
  cyl(M(T(x,0,z),S(1,.22*s,1)),.04*s,.035*s,'#e6d9bf',.3,0,8);
  ball(M(T(x,.22*s,z),S(.14*s,.08*s,.14*s)),'#bf392c',.35,0,10);
 }
 // semak & rumput hutan
 for(const [x,z,s] of [[-4.2,.5,.85],[6.4,-.4,.9],[-3.8,-5.5,1.2],[3.4,-6.2,1.1],[7.2,-4.6,1.3],[-6.6,-6.2,1.4]]){
  bush(x,z,s,pick(['#214b26','#2c5c2d','#1c3d22']));
 }
 for(let i=0;i<220;i++){
  const x=(rnd()-.5)*22,z=(rnd()-.5)*18-1;
  if(Math.abs(x-2.4)<1.7&&Math.abs(z)<2.2)continue;
  tuft(x,z,.14+rnd()*.2);
 }
 // siluet bukit hutan jauh
 for(let i=0;i<7;i++)ball(M(T(-38+i*13,-2.5,-34),S(12,9+rnd()*5,9)),pick(['#1c382c','#234232']),0,0,16);
}
function worldPantai(t){
 seed=51;
 // pasir pantai luas (area kering z>-2.6) & pasir basah tipis sepanjang bibir pantai
 box(M(T(0,-.6,14.9),S(90,1.2,35.0)),'#e6c989',0,4);
 box(M(T(0,-.045,-2.95),S(90,.09,.9)),'#c29e63',0,4);
 // dasar laut di bawah permukaan air
 box(M(T(0,-.95,-32),S(90,.2,58)),'#2b6b73',0,4);
 // busa ombak putih tipis sepanjang bibir pantai
 for(let i=-6;i<=6;i++){
  const shift=Math.sin(t*1.8+i*.7)*.22;
  box(M(T(i*3.2,-.04,-3.35+shift),S(2.7,.03,.38)),'#eef6f7',0,0);
 }
 // dermaga kayu menjorok ke laut di sisi kiri
 for(let i=0;i<14;i++){
  box(M(T(-2.8,.16,-1.6-i*.62),S(1.75,.09,.52)),'#8e6238',.5,5);
 }
 for(const tz of[-2.2,-5.4,-8.6])for(const sx of[-3.65,-1.95]){
  cyl(M(T(sx,-.6,tz),S(1,1.3,1)),.11,.1,'#5d3c22',.5,5,8);
 }
 // gubuk/payung pantai kecil di sisi kanan belakang
 const ux=7.2,uz=-1.2;
 rod([ux,0,uz],[ux,2.6,uz],.07,'#7d532d',.5);
 cyl(M(T(ux,2.25,uz),S(1,.62,1)),1.9,.08,'#d95838',.5,4,10);
 // pohon kelapa khas pantai
 for(const [x,z,h] of [[-5.8,-1.8,6.8],[-8.6,-2.4,7.4],[7.9,-2.2,6.5],[10.4,1.2,7.2],[-9.5,2.5,6.2]])palm(x,z,h);
 // batu karang pantai
 for(const [x,z,sx,sy,sz] of [[6.2,-2.9,1.1,.55,.8],[7.4,-2.4,.65,.38,.55],[-5.6,-2.8,.95,.48,.75]]){
  ball(M(T(x,sy*.3,z),S(sx,sy,sz)),'#7c766c',.45,4,12);
 }
 // kayu apung & bintang laut (dijauhkan dari area aktor tengah)
 rod([-1.2,.1,-2.2],[.4,.09,-2.4],.14,'#9d8364',.4,.1);
 ball(M(T(4.2,.04,1.4),S(.18,.04,.18)),'#e85f38',.3,0,8);
 // pulau jauh di cakrawala laut
 ball(M(T(-16,-1.8,-38),S(12,6.5,7)),'#3e696b',0,0,16);
 ball(M(T(14,-1.8,-41),S(14,7.8,8)),'#355d63',0,0,16);
}
function worldKota(){
 seed=61;
 // jalan aspal utama
 box(M(T(0,-.6,-12),S(90,1.2,90)),'#2e3239',0,4);
 // marka jalan putih putus-putus
 for(let i=-8;i<=8;i++)box(M(T(i*3.2,.015,-.6),S(1.7,.02,.2)),'#d6dbe0',0,0);
 // zebra cross dekat area tengah
 for(let i=0;i<5;i++)box(M(T(-1.4+i*.68,.016,2.1),S(.36,.02,1.8)),'#cbd1d6',0,0);
 // trotoar belakang (di belakang area aktor agar kaki karakter tidak tenggelam)
 box(M(T(0,.09,-4.3),S(90,.18,3.2)),'#7f858e',.3,4);
 for(let i=-12;i<=12;i++){
  box(M(T(i*1.2,.095,-2.72),S(1.18,.19,.16)),(i&1)?'#23262b':'#dce0e4',.2,0);
 }
 // deretan ruko & gedung kota di seberang trotoar
 const blds=[
  [-8.5,-8.4,4.4,7.2,'#6e5d52'],
  [-3.8,-8.6,4.0,9.2,'#4d5b68'],
  [.6,-8.2,4.2,6.6,'#7d5c4c'],
  [5.0,-8.5,4.1,10.2,'#50555f'],
  [9.4,-8.3,4.3,7.8,'#686259'],
  [-11.5,-2.0,3.8,8.5,'#484f59'],
  [12.2,-2.2,4.0,9.0,'#574e49']];
 for(const [bx,bz,bw,bh,col] of blds){
  box(M(T(bx,bh/2,bz),S(bw,bh,3.6)),col,.6,0);
  // atap / parapet & kanopi lantai dasar
  box(M(T(bx,bh+.12,bz),S(bw+.2,.24,3.8)),'#2b2e33',.4,0);
  box(M(T(bx,2.35,bz+2.15),S(bw+.08,.18,.95)),pick(['#8a3a2d','#2f5c52','#3e4e6e']),.4,0);
  // rolling door lantai bawah
  box(M(T(bx,1.1,bz+1.82),S(bw*.68,2.15,.08)),'#3b4048',.4,1);
  // jendela menyala / gelap
  const rows=Math.max(1,Math.floor((bh-3.0)/1.45));
  for(let r=0;r<rows;r++)for(let c=-1;c<=1;c++){
   const lit=rnd()>.42;
   box(M(T(bx+c*(bw*.27),3.4+r*1.45,bz+1.82),S(.68,.84,.06)),lit?'#ffd584':'#1c222b',.2,0);
  }
 }
 // lampu jalan di trotoar belakang
 for(const lx of[-4.2,1.6,7.4]){
  rod([lx,.18,-3.1],[lx,4.6,-3.1],.07,'#26292e',.4);
  rod([lx,4.6,-3.1],[lx,4.75,-2.1],.055,'#26292e',.3);
  box(M(T(lx,4.7,-1.95),S(.36,.12,.48)),'#fff0bd',.2,0);
 }
 // bangku & tempat sampah kota di trotoar
 box(M(T(4.2,.54,-3.7),S(1.6,.08,.48)),'#7a5230',.4,5);
 box(M(T(4.2,.86,-3.9),S(1.6,.42,.07)),'#7a5230',.4,5);
 for(const sx of[3.55,4.85])box(M(T(sx,.36,-3.7),S(.08,.36,.42)),'#24272b',.3);
 cyl(M(T(-1.4,.18,-3.55),S(1,.72,1)),.24,.28,'#3a5a44',.4,0,12);
 // pot tanaman kota
 box(M(T(6.2,.36,-3.65),S(1.1,.38,.7)),'#6b7078',.3,0);
 bush(6.2,-3.65,.48,'#346e38');
}
function worldKosong(){
 // lantai panggung datar gelap bersih tanpa properti
 box(M(T(0,-.5,0),S(120,1.0,120)),'#23262d',0,0);
}
function drawWorld(latar,t){
 switch(latar){
  case 'dapur':worldDapur(t);break;
  case 'rumah':
  case 'dalam_rumah':worldRumah();break;
  case 'hutan':worldHutan();break;
  case 'pantai':worldPantai(t);break;
  case 'kota':worldKota();break;
  case 'kosong':worldKosong();break;
  default:world(t);break;
 }}
// ---------- karakter orisinal ----------
const CH={
 karso:{tinggi:1,baju:'#2f5f9e',pola:2,celana:'#4a352a',kulit:'#f6cf9a'},
 sari:{tinggi:.78,baju:'#f4b51e',pola:3,celana:'#c8452c',kulit:'#ffdcae'}};
const INK='#2a1408';
function headPt(m,u,v,d=1){const z=Math.sqrt(Math.max(0,1-u*u-v*v));return M(m,T(u*.66*d,v*.56*d,z*.56*d),RY(u*.9),RX(-v*.8));}
function actor(id,a,t,bicara,showFace=true){const c=CH[id],k=c.tinggi,[px,pz,ry]=a.pos,walk=a.aksi==='jalan',plant=a.aksi==='tanam';
 const br=Math.sin(t*3+(id==='sari'?2:0))*.012,step=walk?Math.sin(t*9):0,bow=plant?.42+.14*Math.sin(t*3):0;
 const base=M(T(px,walk?Math.abs(step)*.05:0,pz),RY(ry),S(k,k,k));
 for(const s of[-1,1]){const hip=tp(base,[s*.17,.78,0]),foot=tp(base,[s*.2,.07,s*step*.25]);rod(hip,foot,.055*k,INK);
  ball(M(base,T(s*.2,.06,s*step*.25+.07),S(.13,.07,.2)),c.celana,1,0,10);}
 const tor=M(base,T(0,.78,0),RX(bow),S(1,1+br,1));
 lathe(tor,[[0,-.08,0,-1],[.3,-.04,.6,-.8],[.4,.08,1,-.1],[.36,.38,1,.2],[.27,.66,1,.4],[.17,.8,.7,.7],[0,.84,0,1]],24,c.baju,c.pola,1);
 lathe(tor,[[.31,-.045,.6,-.6],[.41,.08,1,0],[.395,.17,1,.15]],24,c.celana,0,.4);
 for(let i=0;i<3;i++)ball(M(tor,T(0,.3+i*.15,.385-i*.035),S(.035,.035,.025)),'#fff1b0',.4,0,8);
 for(const s of[-1,1]){const sh=tp(tor,[s*.3,.62,0]);let hand=[s*.55,.2+br,.08];
  if(a.aksi==='tunjuk'&&s>0)hand=[.78,.72,.4];if(plant)hand=[s*.16,-.08+.07*Math.sin(t*3),.68];
  if(a.aksi==='lambai'&&s>0)hand=[.68,1+.08*Math.sin(t*10),.15];if(walk)hand=[s*.5,.22,-s*step*.25];
  const h=tp(tor,hand),el=add(lerp(sh,h,.5),mul(sub(tp(tor,[s,0,-.3]),tp(tor,[0,0,0])),.09));
  rod(sh,el,.052*k,INK);rod(el,h,.048*k,INK);ball(M(T(...h),S(.085*k,.085*k,.085*k)),c.kulit,1.1,0,10);
  if(plant&&s>0){rod(h,add(h,[0,-.35*k,0]),.02,'#3f8f2a');ball(M(T(...add(h,[0,.04,0])),S(.07,.05,.07)),'#ffd21f',.6,0,8);}}
 const hd=M(tor,T(0,1.28,.02),RX(-bow*.45+(a.angguk||0)+(bicara?Math.sin(t*7)*.025:0)),RY(a.toleh||0),RZ(Math.sin(t*1.6+px)*.025));
 ball(M(hd,S(.66,.56,.56)),c.kulit,1.3,0,36);
 const e=a.ekspresi||'senang',blink=(t+(id==='sari'?1.3:0))%3.1<.11;
 if(showFace){
  for(const s of[-1,1]){const u=s*.33,m=headPt(hd,u,.05,1.0);
   if(blink||e==='tawa'){for(let i=-2;i<=2;i++)ball(M(headPt(hd,u+i*.033,.05+(e==='tawa'?.045-i*i*.014:0),1.0),S(.026,.017,.012)),INK,0,0,8);}
   else{const g=e==='kaget'?1.25:1;ball(M(m,S(.058*g,.09*g,.025)),INK,0,0,14);ball(M(m,T(.018,.033,.024),S(.019,.022,.008)),'#ffffff',0,0,8);}
   const by=e==='kaget'?.39:.3,tilt=e==='mikir'?(s>0?.06:-.02):e==='kaget'?0:.015;
   for(let i=-2;i<=2;i++)ball(M(headPt(hd,u+i*.035,by+tilt*(i*.5*s+1)-i*i*.006,1.0),S(.028,.015,.012)),id==='karso'?'#8d8d92':INK,0,0,6);
   ball(M(headPt(hd,s*.55,-.19,.995),S(.085,.048,.014)),'#ff9a8c',0,0,12);}
  const op=bicara?.25+.75*Math.abs(Math.sin(t*13)*Math.sin(t*5.3)):0;
  const my=id==='karso'?-.37:-.3;
  if(op>.05||e==='kaget'){const o=e==='kaget'&&!bicara?1:op;ball(M(headPt(hd,0,my,1),S(e==='kaget'?.075:.11,.025+.075*o,.02)),'#6b1f14',.35,0,16);ball(M(headPt(hd,0,my-.075*o,1.012),S(.055,.022*o,.012)),'#ff6b5e',0,0,10);}
  else for(let i=-4;i<=4;i++)ball(M(headPt(hd,i*.035,my+(e==='mikir'?i*.006:i*i*.0058-.03),1.0),S(.026,.019,.012)),INK,0,0,6);}
 if(id==='karso'){if(showFace){for(const s of[-1,1])ball(M(headPt(hd,s*.14,-.25,1.02),RZ(-s*.3),S(.12,.04,.035)),'#8d8d92',.6,0,12);}
  lathe(M(hd,T(0,.36,-.04),RX(-.14)),[[0,0,0,-1],[.98,-.02,0,-1],[1.0,.02,.5,.8],[.52,.27,.5,.85],[0,.5,.4,.9]],28,'#dba43e',7,1);
  ball(M(hd,T(0,.85,-.11),S(.07,.06,.07)),'#8a5a1c',.8,0,10);}
 else{ // poni + dua kuncir
  const cap=[];for(let i=0;i<=8;i++){const q=.38+i/8*1.19;cap.push([Math.cos(q),Math.sin(q),Math.cos(q),Math.sin(q)]);}
  lathe(M(hd,T(0,.015,-.03),RX(-.3),S(.69,.6,.6)),cap,32,'#3b2014',0,1);
  for(const s of[-1,1]){const sw=Math.sin(t*3.2+s)*.08;ball(M(hd,T(s*.68,.2,-.1),S(.09,.09,.09)),'#e8283c',1,0,10);
   ball(M(hd,T(s*.86,.02,-.12),RZ(s*(.7+sw)),S(.17,.27,.17)),'#3b2014',1,0,16);}}
}
// ---------- shader ----------
const VS=`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in vec3 l;layout(location=4)in vec2 q;
uniform mat4 vp,lvp;uniform float outline;out vec3 N,P,C,L;out vec4 SP;out float K;
void main(){vec3 w=p;gl_Position=vp*vec4(w,1);if(outline>0.){w+=n*q.y*outline*clamp(gl_Position.w,1.2,14.);gl_Position=vp*vec4(w,1);if(q.y==0.)gl_Position=vec4(2,2,2,1);}
P=w;N=n;C=c;L=l;K=q.x;SP=lvp*vec4(w+n*.03,1);}`;
const FS=`#version 300 es
precision highp float;in vec3 N,P,C,L;in vec4 SP;in float K;
uniform float outline,depthOnly,ext,clipY,clipDir,colorMode,shadowMode;uniform vec3 eye,sun,gelapCol,terangCol,outlineCol,fogCol;uniform highp sampler2D sm;out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*4375.5);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
// peta tinggi prosedural: sumber normal map
float tinggi(int k){
 if(k==1)return .016*sin((P.x+P.z)*22.)*sin(P.y*22.);
 if(k==2||k==3)return .0035*sin(L.y*150.)*sin(atan(L.x,L.z)*60.);
 if(k==4)return .035*nz(P.xz*7.)+.014*nz(P.xz*23.);
 if(k==5)return .014*nz(vec2((P.x+P.z)*9.,P.y*45.))-.018*step(fract((P.x+P.z)*5.),.07);
 if(k==6)return .040*fract(P.y*6.5)+.018*abs(sin((P.x+P.z)*13.));
 if(k==7)return .007*sin(atan(L.x,L.z)*70.)+.007*sin(length(L.xz)*90.);
 return .004*nz(P.xy*18.+P.z*13.);}
vec3 bump(vec3 n,float h){vec3 a=dFdx(P),b=dFdy(P);float hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(b,n),r2=cross(n,a);float det=dot(a,r1);
 return normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2));}
// PCSS: makin jauh dari penghalang, bayangan makin lembut
vec2 vogel(int i,int n,float rot){float r=sqrt((float(i)+.5)/float(n)),a=float(i)*2.39996+rot;return r*vec2(cos(a),sin(a));}
float bayang(vec3 s){float rot=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.0058))));
 float z=s.z-.0016,sum=0.,cnt=0.,cari=.22/(2.*ext);
 for(int i=0;i<10;i++){float d=texture(sm,s.xy+vogel(i,10,rot)*cari).r;if(d<z){sum+=d;cnt+=1.;}}
 if(cnt<.5)return 1.;
 float r=clamp((z-sum/cnt)*79.*.085/(2.*ext),1.2/2048.,.3/(2.*ext));
 float lit=0.;for(int i=0;i<20;i++)lit+=step(z,texture(sm,s.xy+vogel(i,20,rot)*r).r);
 return lit/20.;}
void main(){if(clipDir>.5&&P.y<clipY)discard;
if(depthOnly>0.){o=vec4(1);return;}
if(outline>0.){o=vec4(outlineCol,1);return;}
vec3 c=C,n=normalize(N);int k=int(K+.5);
if(k==1){vec2 u=floor(vec2(P.x+P.z,P.y)*7.);c*=mod(u.x+u.y,2.)<1.?1.06:.78;}
if(k==2){float a=atan(L.x,L.z);if(fract(a*4.2)<.3)c=mix(c,vec3(.92,.94,.98),.75);if(fract(a*4.2+.45)<.12)c*=.55;}
if(k==3){float a=atan(L.x,L.z);vec2 u=vec2(a*3.2,L.y*9.);u.x+=mod(floor(u.y),2.)*.5;if(length(fract(u)-.5)<.22)c=vec3(1,.98,.9);}
if(k==4){float v=nz(P.xz*.8),g=nz(P.xz*14.);c*=.86+.22*v+.12*g;c=mix(c,c*vec3(1.2,1.1,.6),smoothstep(.55,.8,nz(P.xz*.33)));}
if(k==5){c*=.85+.2*h(vec2(floor((P.x+P.z)*5.),1.))+.08*nz(vec2(P.x*3.,P.y*30.));}
if(k==6){c*=fract(P.y*6.5)<.18?.72:1.;}
if(k==7){float a=atan(L.x,L.z);c*=fract(a*11.)<.12?.82:1.;if(fract(length(L.xz)*7.)<.14)c*=.84;}
float jarak=length(eye-P);
n=bump(n,tinggi(k)*(1.-smoothstep(9.,28.,jarak)));
float sh=1.;
if(shadowMode<1.5){vec3 s=SP.xyz/SP.w*.5+.5;if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.){sh=shadowMode<.5?bayang(s):step(s.z-.0022,texture(sm,s.xy).r);}}
float ndl=dot(n,sun);
float d=(shadowMode>.5&&shadowMode<1.5)?(step(.12,ndl)*.85+.15)*(sh*.72+.28):smoothstep(-.15,.55,ndl)*sh;
vec3 amb=mix(vec3(.60,.48,.44),vec3(.64,.70,.80),n.y*.5+.5);
vec3 col=c*(amb*.92+vec3(.66,.52,.30)*d);
vec3 v=normalize(eye-P);col+=vec3(1,.85,.6)*pow(max(dot(n,normalize(v+sun)),0.),28.)*.12*sh;col+=c*pow(1.-max(dot(n,v),0.),3.)*.22;
float f=smoothstep(18.,75.,length(eye-P));
if(colorMode>.5){float lum=dot(col,vec3(.299,.587,.114));col=mix(mix(gelapCol,terangCol,clamp(lum,0.,1.)),mix(gelapCol,terangCol,.78),f);}
else{col=mix(col,fogCol,f);}
o=vec4(col,1);}`;
const VFS=`#version 300 es
precision highp float;in vec2 u;uniform mat3 cam;uniform vec2 fov,res;uniform mat4 lvp;uniform vec3 eye,sun,terangCol;uniform highp sampler2D sm,dp;uniform float T,skala,bloomMul,colorMode;out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*4375.5);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec3 r=vec3(u*fov,-1);vec3 d=normalize(cam*r);
 float z=texture(dp,gl_FragCoord.xy/res).r*2.-1.;float jauh=min((40./(200.1-z*199.9))*length(r),26.*skala);
 vec3 a=normalize(cross(sun,vec3(0,1,0))),b=cross(sun,a);
 float st=jauh/36.,t=st*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.0058)))),acc=0.,terang=0.;
 for(int i=0;i<36;i++){vec3 p=eye+d*t;vec4 q=lvp*vec4(p,1);vec3 s=q.xyz/q.w*.5+.5;float lit=1.;
  if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.)lit=step(s.z-.002,texture(sm,s.xy).r);
  vec2 c=vec2(dot(p,a),dot(p,b))/skala;float sinar=smoothstep(.54,.68,nz(c*.5+vec2(T*.06,0))*.65+nz(c*1.3-T*.04)*.35);
  acc+=lit*(.04+sinar*1.7)*exp(-max(p.y,0.)*.11)*st;terang+=lit/36.;t+=st;}
 float mu=dot(d,sun),fase=.55+.9*pow(max(mu,0.),2.);
 float k=1.-exp(-acc*fase*.040/skala);// berkas sinar: datang dari arah matahari di layar, diredam bagian yang terhalang
 vec3 sc=sun*cam;vec2 arah=normalize(sc.xy+vec2(0,.75)),asp=vec2(res.x/res.y,1),q=u*asp-arah*1.7;
 float sudut=atan(q.y,q.x),n=nz(vec2(sudut*17.+T*.25,.5))*.65+nz(vec2(sudut*41.-T*.18,3.))*.35;
 float berkas=smoothstep(.46,.82,n)*(1.-smoothstep(.9,3.1,length(q)))*(.25+.75*terang);
 vec3 c1=colorMode>.5?terangCol:vec3(1.,.80,.48);
 vec3 c2=colorMode>.5?terangCol:vec3(1.,.86,.58);
 o=vec4((c1*k*.75+c2*berkas*.42)*bloomMul,1);}`;
const SVS=`#version 300 es
out vec2 u;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);u=p*2.-1.;gl_Position=vec4(u,.9999,1);}`;
const SFS=`#version 300 es
precision highp float;in vec2 u;uniform mat3 cam;uniform vec2 fov;uniform float T,customSky,colorMode;uniform vec3 skyTop,skyBot,gelapCol,terangCol;out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*4375.5);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec3 d=normalize(cam*vec3(u*fov,-1));float y=max(d.y,0.);vec3 c;
if(customSky>.5){c=mix(skyBot,skyTop,smoothstep(0.,.65,y));}
else{c=mix(vec3(.72,.89,.98),vec3(.33,.70,.96),smoothstep(0.,.22,y));c=mix(c,vec3(.02,.42,.80),smoothstep(.2,.75,y));
 vec2 q=vec2(atan(d.x,-d.z)*2.4+T*.02,d.y*6.);float n=nz(q)*.55+nz(q*2.3)*.3+nz(q*5.)*.15;
 c=mix(c,vec3(1,.98,.96),smoothstep(.55,.74,n)*smoothstep(.02,.12,y)*(1.-smoothstep(.45,.7,y)));
 if(colorMode>.5){float lum=dot(c,vec3(.299,.587,.114));c=mix(gelapCol,terangCol,clamp(lum,0.,1.));}}
o=vec4(c,1);}`;
const WVS=`#version 300 es
layout(location=0)in vec3 p;uniform mat4 vp;uniform float waterY;out vec3 P;out vec4 CP;void main(){vec3 w=vec3(p.x,p.y+waterY,p.z);P=w;CP=vp*vec4(w,1);gl_Position=CP;}`;
const WFS=`#version 300 es
precision highp float;in vec3 P;in vec4 CP;uniform float T,useRefl,pantulan,riak,colorMode;uniform vec3 eye,gelapCol,terangCol;uniform sampler2D reflTex;out vec4 o;
void main(){float w=sin(P.x*5.+T*1.6+sin(P.z*3.))*sin(P.z*6.-T*1.2);float f=pow(1.-abs(normalize(eye-P).y),2.);
vec3 c=mix(vec3(.14,.36,.30),vec3(.55,.78,.86),f*.8+.08);c+=smoothstep(.78,1.,w)*.22;
if(colorMode>.5){float lum=dot(c,vec3(.299,.587,.114));c=mix(gelapCol,terangCol,clamp(lum,0.,1.));}
if(useRefl>.5){vec2 uv=(CP.xy/CP.w)*.5+.5;uv.y=1.-uv.y;
 vec2 rip=vec2(sin(P.z*9.+T*2.2)+cos(P.x*6.5-T*1.7),cos(P.x*8.+T*1.9)+sin(P.z*5.5-T*1.4))*(.016*riak);
 uv=clamp(uv+rip,vec2(.002),vec2(.998));vec3 rc=texture(reflTex,uv).rgb;
 float m=clamp(pantulan*(.65+.35*f),0.,1.);float sp=smoothstep(.78,1.,w)*(.08+.22*riak);
 o=vec4(mix(c,rc,m)+sp,clamp(.72+pantulan*.24,.7,.96));}
else{o=vec4(c,.7);}}`;
function prog(v,f){const p=gl.createProgram();for(const [t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);}
 gl.linkProgram(p);const U={};p.u=k=>U[k]??(U[k]=gl.getUniformLocation(p,k));return p;}
let VOL,dfbo,depthTex,LW,LH,P,SKY,WAT,vao,vbo,wvao,gwvao,ovao,fbo,shadowTex,rfbo,reflTex,reflDepth,grainCanvas;const SM=2048,sun=norm([-.72,.56,.40]);
function initGrain(){const c=document.createElement('canvas');c.width=128;c.height=128;const g=c.getContext('2d'),img=g.createImageData(128,128),d=img.data;
 for(let i=0;i<128*128;i++){const v=Math.floor(hash01(i,777)*255);d[i*4]=v;d[i*4+1]=v;d[i*4+2]=v;d[i*4+3]=255;}g.putImageData(img,0,0);return c;}
function init(w,h){W=w;H=h;out.width=W;out.height=H;x2=out.getContext('2d');glc=document.createElement('canvas');glc.width=W;glc.height=H;
 gl=glc.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
 VOL=prog(SVS,VFS);P=prog(VS,FS);SKY=prog(SVS,SFS);WAT=prog(WVS,WFS);
 vao=gl.createVertexArray();gl.bindVertexArray(vao);vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
 [[3,0],[3,3],[3,6],[3,9],[2,12]].forEach(([n,o],i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,56,o*4);});
 wvao=gl.createVertexArray();gl.bindVertexArray(wvao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 const {x,z,w:pw,d}=POND,a=x-pw/2,b=x+pw/2,c=z-d/2,e=z+d/2;
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([a,-.16,c,a,-.16,e,b,-.16,e,a,-.16,c,b,-.16,e,b,-.16,c]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
 gwvao=gl.createVertexArray();gl.bindVertexArray(gwvao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-45,0,-60,-45,0,30,45,0,30,-45,0,-60,45,0,30,45,0,-60]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
 ovao=gl.createVertexArray();gl.bindVertexArray(ovao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-45,-.08,-60,-45,-.08,-3.1,45,-.08,-3.1,-45,-.08,-60,45,-.08,-3.1,45,-.08,-60]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
 shadowTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SM,SM,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTex,0);
 LW=Math.max(1,Math.round(W/3));LH=Math.max(1,Math.round(H/3));depthTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,depthTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,LW,LH,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 for(const f of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.NEAREST);
 dfbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,dfbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthTex,0);
 reflTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,reflTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 reflDepth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,reflDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);
 rfbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,rfbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,reflTex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,reflDepth);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 grainCanvas=initGrain();}
// ---------- sisipan makro: kumbang koksi di bunga ----------
function makro(t,p){ // p 0..1
 const O=[5.55,0,1.3];
 flower(O[0],O[2],.95,'#ffd21f',0,3.2);
 const m=M(T(O[0],.95,O[2]),RX(.45));
 const bug=M(m,T(-.16+.2*p,.14,.05),RY(Math.PI/2),S(.55,.55,.55));
 ball(M(bug,T(0,.02,0),S(.2,.14,.23)),'#e8261a',1,0,24);
 rod(tp(bug,[0,.158,-.21]),tp(bug,[0,.162,.17]),.004,INK);
 for(const [u,v]of[[-.1,-.06],[.1,-.06],[-.07,.1],[.08,.09]])ball(M(bug,T(u,.02+.14*Math.sqrt(1-(u/.2)**2-(v/.23)**2),v),S(.035,.014,.035)),INK,0,0,10);
 ball(M(bug,T(0,.03,.24),S(.11,.09,.09)),INK,.6,0,14);
 for(const s of[-1,1]){ball(M(bug,T(s*.05,.07,.31),S(.028,.028,.015)),'#ffffff',0,0,8);rod(tp(bug,[s*.05,.1,.28]),tp(bug,[s*.11,.2,.36]),.006,INK);
  for(let i=-1;i<2;i++)rod(tp(bug,[s*.13,-.02,i*.11]),tp(bug,[s*.25,-.12+.02*Math.sin(t*12+i),i*.14]),.012,INK);}
 for(let i=0;i<5;i++){if(p>.45+i*.13)continue;const a=m, q=M(a,T(.08+.05*i,.1,.16+.025*Math.sin(i*2.4)),S(1.3,1.3,1.3));
  ball(M(q,S(.028,.024,.037)),'#b7f06a',.8,0,10);for(const s of[-1,1])ball(M(q,T(s*.012,.012,.032),S(.006,.006,.006)),INK,0,0,6);}}
// ---------- angle kamera ----------
function camera(sh,p,latar='sawah'){const a=sh.aktor||{},f=a[sh.fokus]||{pos:[2.6,0,0]},k=sh.fokus?CH[sh.fokus].tinggi:1;
 const [x,z,r]=f.pos,fw=[Math.sin(r),0,Math.cos(r)],rt=[Math.cos(r),0,-Math.sin(r)],o=[x,0,z];
 const at=(F,R,Y)=>add(add(add(o,mul(fw,F)),mul(rt,R)),[0,Y,0]),e=p*p*(3-2*p),indoor=isIndoorLatar(latar);
 switch(sh.angle){
  case 'drone':return indoor
   ?{eye:lerp([-1.2,4.8,7.4],[.2,4.3,6.8],p),at:[2.0,1.0,-1.4],fov:52}
   :{eye:lerp([-3.8,11.4,11.4],[-2,10.6,10.8],p),at:[.9,0,-.6],fov:47};
  case 'hero_rendah':return{eye:at(lerp([4.1],[3.5],e)[0],.7*k,.45),at:at(0,0,1.65*k),fov:45};
  case 'bahu':{const g=a[sh.lihat].pos,b=[g[0],0,g[1]],dir=norm(sub(b,o)),side=[dir[2],0,-dir[0]];
    return{eye:add(add(o,mul(dir,-3.1+.5*e)),add(mul(side,2.35),[0,3.35*k,0])),at:add(lerp(o,b,.72),[0,.8,0]),fov:46};}
  case 'makro':return{eye:lerp([4.75,2.15,2.75],[5.05,1.85,2.35],e),at:[5.55,1.0,1.33],fov:34};
  case 'miring':return{eye:at(4.6-.6*e,-1.3,1.35*k),at:at(0,0,1.62*k),fov:40,roll:-.13};
  case 'sejajar':return{eye:at(5.6-.6*e,1.2,1.9),at:at(0,0,1.3),fov:42};
  case 'atas':return{eye:at(.4,0,6.5-e),at:at(0,0,0),fov:40};
  case 'naik':{const c=sh.pusat||[x,z];return indoor
   ?{eye:lerp([c[0]+1.6,2.1,c[1]+5.2],[c[0]+2.8,4.9,c[1]+7.6],e),at:lerp([c[0],1.25,c[1]-.4],[c[0]-.2,.95,c[1]-1.8],e),fov:48}
   :{eye:lerp([c[0]+2.8,2.6,c[1]+6.8],[c[0]+5,8.2,c[1]+10.5],e),at:lerp([c[0],1.3,c[1]],[c[0]+.3,.4,c[1]-1.6],e),fov:46};}
  default:throw new Error('angle tidak dikenal: '+sh.angle);}}
// ---------- render ----------
let story,starts,shotDurs,total;
function ketikKodeCharCount(baris){let n=0;for(const s of(Array.isArray(baris)?baris:[])){if(typeof s==='string')n+=s.replace(/\*/g,'').length;}return n;}
function isKetikShot(c){return Boolean(c&&(c.tipe==='ketik_kode'||(!c.angle&&Array.isArray(c.baris))));}
function getBeatPulse(beats,lt){if(!Array.isArray(beats)||beats.length===0)return 0;let last=-1;for(let bi=0;bi<beats.length;bi++){const b=Number(beats[bi]);if(Number.isFinite(b)&&b<=lt+0.015)last=b;else if(b>lt+0.015)break;}if(last<0)return 0;const dt=lt-last;if(dt<0||dt>0.36)return 0;return Math.exp(-dt*10.5);}
function shotDuration(c){if(isKetikShot(c)){const ex=Number(c.durasi);if(Number.isFinite(ex)&&ex>0)return ex;const hold=(Number.isFinite(Number(c.jeda_akhir))&&Number(c.jeda_akhir)>=0)?Number(c.jeda_akhir):2.5;if(Array.isArray(c.waktu)&&c.waktu.length>0){let last=0;for(const v of c.waktu){const n=Number(v);if(Number.isFinite(n)&&n>last)last=n;}return Math.max(0.5,last+Math.max(1.5,hold));}const spd=(Number.isFinite(Number(c.kecepatan_ketik))&&Number(c.kecepatan_ketik)>0)?Number(c.kecepatan_ketik):16;return Math.max(0.5,ketikKodeCharCount(c.baris)/spd+hold);}return Math.max(0,Number(c&&c.durasi)||0);}
function parseKetikLine(raw){const segs=[];const s=String(raw??'');let i=0,hl=false,buf='';while(i<s.length){if(s[i]==='*'){if(buf){segs.push({text:buf,hl});buf='';}hl=!hl;i++;continue;}buf+=s[i];i++;}if(buf)segs.push({text:buf,hl});return segs;}
function hexToRgb(h,def){const s=typeof h==='string'?h.trim():'';const m=s.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);if(!m)return def;let v=m[1];if(v.length===3)v=v[0]+v[0]+v[1]+v[1]+v[2]+v[2];return[parseInt(v.slice(0,2),16),parseInt(v.slice(2,4),16),parseInt(v.slice(4,6),16)];}
function colorizeKetikToken(tok,accent,isComment,hl){
 if(hl)return{color:accent,glow:true,italic:false};
 if(isComment)return{color:'#7a8b99',glow:false,italic:true};
 if(/^(function|const|let|var|return|if|else|for|while|class|export|import|async|await|true|false|null|undefined)$/.test(tok))return{color:'#c792ea',glow:false,italic:false};
 if(/^["'`].*["'`]$/.test(tok))return{color:'#a3e635',glow:false,italic:false};
 if(/^[0-9]+(\.[0-9]+)?$/.test(tok))return{color:'#f78c6c',glow:false,italic:false};
 if(/^[{}()[\];,.:=+\-*/<>!&|]+$/.test(tok))return{color:'#8fa1b3',glow:false,italic:false};
 return{color:'#f1f5f9',glow:false,italic:false};}
function splitStyledChars(raw,accent){
 const segs=parseKetikLine(raw);
 const trimmed=String(raw??'').trimStart();
 const isCommentLine=trimmed.startsWith('//');
 const chars=[];
 for(const seg of segs){
  if(seg.hl){for(let j=0;j<seg.text.length;j++)chars.push({ch:seg.text[j],color:accent,glow:true,italic:false});continue;}
  if(isCommentLine){for(let j=0;j<seg.text.length;j++)chars.push({ch:seg.text[j],color:'#7a8b99',glow:false,italic:true});continue;}
  const toks=seg.text.match(/("[^"]*"|'[^']*'|`[^`]*`|[A-Za-z_][A-Za-z0-9_]*|[0-9]+(?:\.[0-9]+)?|\s+|.)/g)||[];
  let prevKw='';
  for(const tok of toks){
   let st=colorizeKetikToken(tok,accent,false,false);
   if(prevKw==='function'&&/^[A-Za-z_][A-Za-z0-9_]*$/.test(tok))st={color:'#7dd3fc',glow:false,italic:false};
   if(!/^\s+$/.test(tok))prevKw=tok;
   for(let j=0;j<tok.length;j++)chars.push({ch:tok[j],color:st.color,glow:st.glow,italic:st.italic});
  }
 }
 return chars;}
function slugKetikLabel(title){const t=String(title||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');return(t?t.slice(0,26):'pesan')+'.js';}
function drawKetikKode(sh,lt,dur,gaya,frameIdx){
 const k=W/720;
 const bgHex=sh.warna_latar||'#0b0f17';
 const accent=sh.warna_aksen||'#ffd23f';
 const hasBeats=Array.isArray(sh.beat)&&sh.beat.length>0;
 const pulse=hasBeats?getBeatPulse(sh.beat,lt):0;
 const [br,bg,bb]=hexToRgb(bgHex,[11,15,23]);
 const [ar,ag,ab]=hexToRgb(accent,[255,210,63]);
 const bgGrad=x2.createLinearGradient(0,0,0,H);
 bgGrad.addColorStop(0,`rgb(${Math.max(0,br-4)},${Math.max(0,bg-4)},${Math.max(0,bb-3)})`);
 bgGrad.addColorStop(0.55,`rgb(${Math.min(255,br+Math.round(pulse*10))},${Math.min(255,bg+Math.round(pulse*12))},${Math.min(255,bb+Math.round(pulse*18))})`);
 bgGrad.addColorStop(1,`rgb(${Math.min(255,br+8)},${Math.min(255,bg+10)},${Math.min(255,bb+18)})`);
 x2.fillStyle=bgGrad;x2.fillRect(0,0,W,H);
 // ambient accent glow reactive to beat pulse
 const glowR=W*(0.72+pulse*0.18);
 const glowG=x2.createRadialGradient(W*0.5,H*0.44,W*0.04,W*0.5,H*0.44,glowR);
 glowG.addColorStop(0,`rgba(${ar},${ag},${ab},${(0.10+pulse*0.16).toFixed(3)})`);
 glowG.addColorStop(0.5,`rgba(${ar},${ag},${ab},${(0.03+pulse*0.07).toFixed(3)})`);
 glowG.addColorStop(1,'rgba(0,0,0,0)');
 x2.fillStyle=glowG;x2.fillRect(0,0,W,H);
 // subtle dot grid
 x2.fillStyle='rgba(148,163,184,0.065)';
 const step=Math.max(24,Math.round(36*k));
 for(let gy=step;gy<H;gy+=step){for(let gx=step;gx<W;gx+=step){x2.fillRect(gx,gy,Math.max(1,1.6*k),Math.max(1,1.6*k));}}
 const lines=Array.isArray(sh.baris)?sh.baris:[];
 const styledLines=lines.map(l=>splitStyledChars(l,accent));
 const totalChars=styledLines.reduce((acc,arr)=>acc+arr.length,0);
 const speed=(Number.isFinite(Number(sh.kecepatan_ketik))&&Number(sh.kecepatan_ketik)>0)?Number(sh.kecepatan_ketik):16;
 const hold=(Number.isFinite(Number(sh.jeda_akhir))&&Number(sh.jeda_akhir)>=0)?Number(sh.jeda_akhir):2.5;
 const activeTypeWindow=Math.max(0.25,dur-Math.min(hold,Math.max(0,dur-0.25)));
 const effectiveSpeed=Number(sh.durasi)>0?Math.max(speed,totalChars/activeTypeWindow):speed;
 const hasWaktu=Array.isArray(sh.waktu)&&sh.waktu.length>0&&styledLines.length>0;
 const lineTake=new Array(styledLines.length).fill(0);
 let typedChars=0,doneTyping=false,curLine=0,curCol=0;
 if(hasWaktu){
  let lastLineEnd=0;
  for(let li=0;li<styledLines.length;li++){
   const arr=styledLines[li];
   const tStart=Math.max(0,Number(sh.waktu[Math.min(li,sh.waktu.length-1)])||0);
   const nextRaw=(li+1<sh.waktu.length)?Number(sh.waktu[li+1]):NaN;
   const tNext=(Number.isFinite(nextRaw)&&nextRaw>tStart)?nextRaw:Math.max(tStart+0.45,dur-0.6);
   const lineDur=arr.length>0?Math.max(0.2,Math.min(Math.max(0.35,tNext-tStart),arr.length/speed)):0;
   if(lt>=tStart){
    curLine=li;
    const progress=lineDur>0?Math.min(1,(lt-tStart)/lineDur):1;
    lineTake[li]=Math.min(arr.length,Math.floor(progress*arr.length+1e-6));
    if(progress>=1)lineTake[li]=arr.length;
    curCol=lineTake[li];
    typedChars+=lineTake[li];
   }
   if(li===styledLines.length-1)lastLineEnd=tStart+lineDur;
  }
  doneTyping=lt>=lastLineEnd;
 }else{
  typedChars=Math.min(totalChars,Math.max(0,Math.floor(lt*effectiveSpeed)));
  doneTyping=typedChars>=totalChars;
  let rem=typedChars;
  for(let li=0;li<styledLines.length;li++){
   const len=styledLines[li].length;
   const take=Math.min(len,Math.max(0,rem));
   lineTake[li]=take;
   if(rem<=len){curLine=li;curCol=rem;rem=0;break;}
   rem-=len;curLine=li;curCol=len;
  }
 }
 // calculate card geometry & auto-fit font size
 const cardW=W*0.89;
 const cardX=(W-cardW)/2;
 const padX=30*k;
 const gutterW=44*k;
 const maxTextW=cardW-padX*2-gutterW-16*k;
 const monoFam='ui-monospace,"JetBrains Mono","Fira Code",Menlo,Monaco,Consolas,monospace';
 let fs=(Number.isFinite(Number(sh.ukuran_font))?Number(sh.ukuran_font):33)*k;
 let longest='';
 for(const arr of styledLines){const txt=arr.map(c=>c.ch).join('');if(txt.length>longest.length)longest=txt;}
 if(longest){
  x2.font=`600 ${fs}px ${monoFam}`;
  const mw=x2.measureText(longest).width;
  if(mw>maxTextW&&mw>0)fs=Math.max(14*k,fs*(maxTextW/mw));
 }
 const lineH=fs*1.62;
 const headerH=54*k;
 const bodyPadY=34*k;
 const minBodyH=Math.max(lineH*Math.max(4,styledLines.length)+bodyPadY*2,H*0.24);
 const cardH=Math.min(H*0.72,headerH+minBodyH);
 const cardY=(H-cardH)/2-18*k;
 // subtle beat zoom transform around card center
 x2.save();
 if(pulse>0.004){
  const cxCard=cardX+cardW/2,cyCard=cardY+cardH/2,sc=1+pulse*0.014;
  x2.translate(cxCard,cyCard);x2.scale(sc,sc);x2.translate(-cxCard,-cyCard);
 }
 // card shadow & surface
 x2.save();
 x2.shadowColor=pulse>0.15?`rgba(${ar},${ag},${ab},${(0.18+pulse*0.26).toFixed(3)})`:'rgba(0,0,0,0.58)';
 x2.shadowBlur=(44+pulse*18)*k;
 x2.shadowOffsetY=18*k;
 x2.beginPath();x2.roundRect(cardX,cardY,cardW,cardH,20*k);
 x2.fillStyle='rgba(17,22,31,0.94)';x2.fill();
 x2.restore();
 x2.beginPath();x2.roundRect(cardX,cardY,cardW,cardH,20*k);
 x2.strokeStyle=pulse>0.05?`rgba(${ar},${ag},${ab},${(0.24+pulse*0.5).toFixed(3)})`:'rgba(148,163,184,0.22)';
 x2.lineWidth=Math.max(1,(1.6+pulse*1.2)*k);x2.stroke();
 // header bar
 x2.save();
 x2.beginPath();x2.roundRect(cardX,cardY,cardW,headerH,[20*k,20*k,0,0]);x2.clip();
 x2.fillStyle='rgba(24,31,44,0.98)';x2.fillRect(cardX,cardY,cardW,headerH);
 x2.restore();
 x2.strokeStyle='rgba(148,163,184,0.14)';x2.lineWidth=Math.max(1,1.2*k);
 x2.beginPath();x2.moveTo(cardX,cardY+headerH);x2.lineTo(cardX+cardW,cardY+headerH);x2.stroke();
 // window dots
 const dotY=cardY+headerH/2,dotR=6.2*k;
 const dotCols=['#ff5f57','#febc2e','#28c840'];
 for(let d=0;d<3;d++){x2.beginPath();x2.arc(cardX+24*k+d*20*k,dotY,dotR,0,6.28318);x2.fillStyle=dotCols[d];x2.fill();}
 // filename label
 const tabTitle=sh.label||slugKetikLabel(story&&story.judul);
 x2.save();x2.textAlign='center';x2.textBaseline='middle';
 x2.font=`600 ${17*k}px ${monoFam}`;
 x2.fillStyle='#94a3b8';
 x2.fillText(tabTitle,W/2,dotY+0.5*k);
 x2.restore();
 // clip body & scroll gently if lines exceed body height
 const bodyTop=cardY+headerH;
 const bodyH=cardH-headerH;
 const totalTextH=styledLines.length*lineH;
 let startY=bodyTop+(bodyH-totalTextH)/2+lineH*0.5;
 if(totalTextH>bodyH-bodyPadY*2){
  const minStart=bodyTop+bodyH-bodyPadY-totalTextH+lineH*0.5;
  const maxStart=bodyTop+bodyPadY+lineH*0.5;
  const follow=bodyTop+bodyH*0.44-curLine*lineH;
  startY=Math.max(minStart,Math.min(maxStart,follow));
 }
 const textStartX=cardX+padX+gutterW;
 x2.save();
 x2.beginPath();x2.roundRect(cardX+1,bodyTop+1,cardW-2,bodyH-2,[0,0,19*k,19*k]);x2.clip();
 // active line highlight
 const activeLineY=startY+curLine*lineH;
 x2.fillStyle=`rgba(${ar},${ag},${ab},0.055)`;
 x2.fillRect(cardX,activeLineY-lineH*0.5,cardW,lineH);
 // draw line numbers & typed characters
 x2.textBaseline='middle';
 for(let li=0;li<styledLines.length;li++){
  const arr=styledLines[li];
  const ly=startY+li*lineH;
  if(ly<-lineH||ly>H+lineH)continue;
  const lineAlpha=li<=curLine?1:(hasWaktu?0.22:0.28);
  x2.save();
  x2.textAlign='right';
  x2.globalAlpha=lineAlpha;
  x2.font=`500 ${Math.max(11*k,fs*0.62)}px ${monoFam}`;
  x2.fillStyle=li===curLine?accent:'#475569';
  x2.fillText(String(li+1).padStart(2,'0'),cardX+padX+gutterW-16*k,ly+0.5*k);
  x2.restore();
  const take=lineTake[li]||0;
  let cx=textStartX;
  for(let ci=0;ci<take;ci++){
   const chObj=arr[ci];
   x2.save();
   x2.textAlign='left';
   x2.font=`${chObj.italic?'italic ':''}${chObj.glow?'700':'600'} ${fs}px ${monoFam}`;
   if(chObj.glow){x2.shadowColor=`rgba(${ar},${ag},${ab},0.55)`;x2.shadowBlur=14*k;}
   x2.fillStyle=chObj.color;
   x2.fillText(chObj.ch,cx,ly);
   cx+=x2.measureText(chObj.ch).width;
   x2.restore();
  }
  // cursor on active line
  if(li===curLine){
   const blinkOn=!doneTyping||(Math.floor(lt*2)%2===0);
   if(blinkOn){
    x2.save();
    x2.fillStyle=accent;
    x2.shadowColor=`rgba(${ar},${ag},${ab},0.75)`;
    x2.shadowBlur=10*k;
    x2.fillRect(cx+2*k,ly-fs*0.56,Math.max(2.5,3.5*k),fs*1.12);
    x2.restore();
   }
  }
 }
 // if no lyric rows yet (beat-only fallback), draw clean beat equalizer bars
 if(styledLines.length===0){
  const bars=15,barW=12*k,gapB=9*k,totalBW=bars*barW+(bars-1)*gapB,bx0=W/2-totalBW/2,byMid=bodyTop+bodyH*0.5;
  for(let bi=0;bi<bars;bi++){
   const dist=1-Math.abs(bi-(bars-1)/2)/((bars-1)/2);
   const wave=0.35+0.65*Math.abs(Math.sin(lt*3.2+bi*0.55));
   const bh=(18+(38+pulse*78)*dist*wave)*k;
   x2.fillStyle=`rgba(${ar},${ag},${ab},${(0.28+0.62*dist*(0.5+pulse*0.5)).toFixed(3)})`;
   x2.beginPath();x2.roundRect(bx0+bi*(barW+gapB),byMid-bh/2,barW,bh,6*k);x2.fill();
  }
  x2.save();x2.textAlign='center';x2.textBaseline='middle';
  x2.font=`600 ${16*k}px ${monoFam}`;x2.fillStyle='#94a3b8';
  x2.fillText(hasBeats?'beat tersinkron · isi baris manual':'menunggu baris lirik...',W/2,bodyTop+bodyH-28*k);
  x2.restore();
 }
 // subtle progress bar along bottom of card
 if(dur>0){
  const prog=Math.max(0,Math.min(1,lt/dur));
  const barH=Math.max(3,4*k),barY=cardY+cardH-barH;
  x2.fillStyle='rgba(148,163,184,0.14)';x2.fillRect(cardX+16*k,barY-8*k,cardW-32*k,barH);
  x2.fillStyle=`rgba(${ar},${ag},${ab},${(0.65+pulse*0.35).toFixed(3)})`;
  x2.fillRect(cardX+16*k,barY-8*k,(cardW-32*k)*prog,barH);
 }
 x2.restore();
 x2.restore();
 // subtle vignette & optional grain
 const vin=(gaya&&gaya.filter&&typeof gaya.filter.vinyet==='number')?gaya.filter.vinyet:0.32;
 if(vin>0.001){const vg=x2.createRadialGradient(W/2,H*0.48,W*0.36,W/2,H*0.5,H*0.66);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,`rgba(0,0,0,${vin})`);x2.fillStyle=vg;x2.fillRect(0,0,W,H);}
 if(gaya&&gaya.filter&&gaya.filter.butiran>0.001)drawGrain(gaya,frameIdx);
 // watermark
 x2.textAlign='center';x2.textBaseline='middle';
 tanda(k,gaya);
 // optional short subtitle if user provided teks
 if(Array.isArray(sh.teks)&&sh.teks.length>0){
  const capIdx=Math.min(sh.teks.length-1,Math.floor((lt/Math.max(0.01,dur))*sh.teks.length));
  const cap=String(sh.teks[capIdx]||'').trim();
  if(cap){
   let cfs=(gaya.teks.ukuran??36)*k;
   x2.font=fontSpec(cfs,gaya);
   const mw=x2.measureText(cap).width;if(mw>W*0.84)cfs*=W*0.84/mw;
   x2.save();x2.translate(W/2,H*(gaya.teks.posisi_y??0.83));x2.font=fontSpec(cfs,gaya);
   x2.lineWidth=6*k;x2.strokeStyle=gaya.teks.tepi||'#090d14';x2.strokeText(cap,0,0);
   x2.fillStyle=gaya.teks.warna||'#f8fafc';x2.fillText(cap,0,0);x2.restore();
  }
 }
 // gentle fade-in on entry
 if(lt<0.28){x2.fillStyle=`rgba(0,0,0,${1-lt/0.28})`;x2.fillRect(0,0,W,H);}
}
function setStory(s){story=s;starts=[];shotDurs=[];total=0;for(const c of s.shots){starts.push(total);const d=shotDuration(c);shotDurs.push(d);total+=d;}return Math.round(total*s.fps);}
function resolveShotActors(map,p){const out={};for(const[id,a]of Object.entries(map||{})){const q={...a};if(a.ke){const u=Math.min(1,p*1.15);q.pos=[a.pos[0]+(a.ke[0]-a.pos[0])*u,a.pos[1]+(a.ke[1]-a.pos[1])*u,a.pos[2]];if(u>=1)q.aksi='diam';}out[id]=q;}return out;}
function drawSky(v,fov,t,gaya,latar='sawah'){gl.useProgram(SKY);gl.uniformMatrix3fv(SKY.u('cam'),false,[v[0],v[4],v[8],v[1],v[5],v[9],v[2],v[6],v[10]]);
 gl.uniform2f(SKY.u('fov'),Math.tan(fov/2)*W/H,Math.tan(fov/2));gl.uniform1f(SKY.u('T'),t);
 const hasGrad=Array.isArray(gaya.langit.gradasi)&&gaya.langit.gradasi.length===2;
 const defGrad=!hasGrad&&LATAR_SKY[latar]?LATAR_SKY[latar]:null;
 const grad=hasGrad?gaya.langit.gradasi:defGrad;
 gl.uniform1f(SKY.u('customSky'),grad?1:0);
 gl.uniform3fv(SKY.u('skyTop'),grad?hex(grad[0]):[0,0,0]);
 gl.uniform3fv(SKY.u('skyBot'),grad?hex(grad[1]):[0,0,0]);
 gl.uniform1f(SKY.u('colorMode'),gaya.warna.mode==='satu_warna'?1:0);
 gl.uniform3fv(SKY.u('gelapCol'),hex(gaya.warna.gelap));gl.uniform3fv(SKY.u('terangCol'),hex(gaya.warna.terang));
 gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);}
function renderFrame(i){const t=i/story.fps;let n=starts.length-1;while(starts[n]>t+1e-6)n--;const sh=story.shots[n],dur=(shotDurs&&shotDurs[n])||shotDuration(sh)||1,lt=t-starts[n],p=Math.max(0,Math.min(1,lt/dur));
 const gaya=resolveGaya(story,sh);
 if(isKetikShot(sh)){drawKetikKode(sh,lt,dur,gaya,i);return;}
 const latar=resolveLatar(story,sh),showFace=gaya.wajah!==false;
 const indoor=isIndoorLatar(latar);
 const colorMode=gaya.warna.mode==='satu_warna'?1:0,gelapCol=hex(gaya.warna.gelap),terangCol=hex(gaya.warna.terang);
 const hasCustomSky=Array.isArray(gaya.langit.gradasi)&&gaya.langit.gradasi.length===2;
 const fogCol=hasCustomSky?hex(gaya.langit.gradasi[1]):(LATAR_FOG[latar]||LATAR_FOG.sawah);
 const outlineCol=hex(gaya.garis_tepi.warna),outlineMul=Math.max(0,Number(gaya.garis_tepi.tebal??1));
 const shadowMode=gaya.bayangan==='mati'?2:(gaya.bayangan==='datar'?1:0);
 const caps=sh.teks||[];let ci=Math.min(caps.length-1,Math.floor(p*caps.length));
 const macro=sh.angle==='makro';
 // gerak posisi aktor (ke:) & aktor pantulan (hanya terlihat di air)
 const shot={...sh,aktor:resolveShotActors(sh.aktor,p)};
 const reflActors=resolveShotActors(sh.pantulan,p);
 const hasReflActors=Object.keys(reflActors).length>0;
 buf=[];drawWorld(latar,macro?0:t);
 for(const[id,a]of Object.entries(shot.aktor))actor(id,a,t,sh.bicara===id&&caps.length>0,showFace);
 if(macro)makro(t,p);else if(latar==='sawah'&&!gaya.hasPartikel)for(let b=0;b<5;b++){const bx=2.5+2.6*Math.sin(t*.5+b*2.1),bz=-1+2.8*Math.cos(t*.37+b),by=1+.3*Math.sin(t*2+b),fl=Math.abs(Math.sin(t*14+b));
   for(const s of[-1,1])ball(M(T(bx,by,bz),RY(b),RZ(s*fl),T(s*.07,0,0),S(.075,.008,.055)),b%2?'#ff9d1e':'#ffffff',.6,0,8);}
 const mainCount=buf.length/14;
 for(const[id,a]of Object.entries(reflActors))actor(id,a,t,sh.bicara===id&&caps.length>0,showFace);
 const totalCount=buf.length/14;
 const data=new Float32Array(buf);
 const cam=camera(shot,p,latar),fov=cam.fov*Math.PI/180,proj=persp(fov,W/H,.1,200),view=look(cam.eye,cam.at,cam.roll||0),vp=mm(proj,view);
 const focus=macro?cam.at:[cam.at[0],0,cam.at[2]],ext=macro?1.6:(indoor?9.5:13),lvp=mm(ortho(ext,1,80),look(add(focus,mul(sun,30)),focus));
 const baseOutline=(macro?.0022:.0026)*outlineMul;
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
 gl.useProgram(P);gl.uniform1i(P.u('sm'),0);
 gl.uniform1f(P.u('colorMode'),colorMode);gl.uniform3fv(P.u('gelapCol'),gelapCol);gl.uniform3fv(P.u('terangCol'),terangCol);
 gl.uniform3fv(P.u('outlineCol'),outlineCol);gl.uniform3fv(P.u('fogCol'),fogCol);gl.uniform1f(P.u('shadowMode'),shadowMode);gl.uniform1f(P.u('clipDir'),0);
 // bayangan
 if(shadowMode<1.5){gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,SM,SM);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(P.u('vp'),false,lvp);gl.uniformMatrix4fv(P.u('lvp'),false,lvp);gl.uniform1f(P.u('depthOnly'),1);gl.uniform1f(P.u('outline'),0);gl.drawArrays(gl.TRIANGLES,0,mainCount);}
 // pantulan air (planar reflection)
 const globalAir=Boolean(gaya.air.aktif);
 const hasLocalWater=latar==='sawah'||latar==='pantai';
 const drawWater=globalAir||hasLocalWater;
 const waterY=globalAir?(gaya.air.tinggi<=0.04?gaya.air.tinggi+0.045:gaya.air.tinggi):(latar==='pantai'?-.08:-.16);
 const useRefl=drawWater&&(globalAir||hasReflActors);
 if(useRefl){
  const reflEye=[cam.eye[0],2*waterY-cam.eye[1],cam.eye[2]];
  const reflAt=[cam.at[0],2*waterY-cam.at[1],cam.at[2]];
  const reflView=look(reflEye,reflAt,-(cam.roll||0)),reflVP=mm(proj,reflView);
  gl.bindFramebuffer(gl.FRAMEBUFFER,rfbo);gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  drawSky(reflView,fov,t,gaya,latar);
  gl.useProgram(P);gl.bindVertexArray(vao);gl.bindTexture(gl.TEXTURE_2D,shadowTex);
  gl.uniformMatrix4fv(P.u('vp'),false,reflVP);gl.uniformMatrix4fv(P.u('lvp'),false,lvp);
  gl.uniform1f(P.u('depthOnly'),0);gl.uniform1f(P.u('outline'),0);
  gl.uniform1f(P.u('clipDir'),1);gl.uniform1f(P.u('clipY'),waterY-.02);
  gl.uniform3fv(P.u('eye'),reflEye);gl.uniform3fv(P.u('sun'),sun);gl.uniform1f(P.u('ext'),ext);
  gl.drawArrays(gl.TRIANGLES,0,totalCount);
  if(baseOutline>0){gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.uniform1f(P.u('outline'),baseOutline);gl.drawArrays(gl.TRIANGLES,0,totalCount);gl.disable(gl.CULL_FACE);}
  gl.uniform1f(P.u('clipDir'),0);
 }
 // gambar utama
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 drawSky(view,fov,t,gaya,latar);
 gl.useProgram(P);gl.bindVertexArray(vao);gl.bindTexture(gl.TEXTURE_2D,shadowTex);
 gl.uniformMatrix4fv(P.u('vp'),false,vp);gl.uniformMatrix4fv(P.u('lvp'),false,lvp);
 gl.uniform1f(P.u('depthOnly'),0);gl.uniform1f(P.u('outline'),0);gl.uniform1f(P.u('clipDir'),0);
 gl.uniform3fv(P.u('eye'),cam.eye);gl.uniform3fv(P.u('sun'),sun);gl.uniform1f(P.u('ext'),ext);
 gl.drawArrays(gl.TRIANGLES,0,mainCount);
 // garis tepi (cangkang terbalik): gambar hanya sisi belakang
 if(baseOutline>0){gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.uniform1f(P.u('outline'),baseOutline);gl.drawArrays(gl.TRIANGLES,0,mainCount);gl.disable(gl.CULL_FACE);}
 // air
 if(drawWater){
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(WAT);
  gl.bindVertexArray(globalAir?gwvao:(latar==='pantai'?ovao:wvao));
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,reflTex);gl.uniform1i(WAT.u('reflTex'),0);
  gl.uniformMatrix4fv(WAT.u('vp'),false,vp);gl.uniform1f(WAT.u('waterY'),globalAir?waterY:0);
  gl.uniform1f(WAT.u('T'),t);gl.uniform3fv(WAT.u('eye'),cam.eye);
  gl.uniform1f(WAT.u('useRefl'),useRefl?1:0);gl.uniform1f(WAT.u('pantulan'),gaya.air.pantulan);gl.uniform1f(WAT.u('riak'),gaya.air.riak);
  gl.uniform1f(WAT.u('colorMode'),colorMode);gl.uniform3fv(WAT.u('gelapCol'),gelapCol);gl.uniform3fv(WAT.u('terangCol'),terangCol);
  gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,6);gl.depthMask(true);
 }
 const kontras=gaya.filter.kontras,saturasi=gaya.filter.saturasi;
 const useGrade=Math.abs(kontras-1)>0.001||Math.abs(saturasi-1)>0.001;
 x2.save();if(useGrade)x2.filter=`contrast(${kontras}) saturate(${saturasi})`;x2.drawImage(glc,0,0);x2.restore();
 if(gaya.filter.cahaya_pendar>0.001)volume(t,vp,lvp,view,cam,fov,macro,mainCount,gaya);
 if(gaya.hasPartikel&&Array.isArray(gaya.partikel))drawParticles(gaya,t);
 if(gaya.filter.butiran>0.001)drawGrain(gaya,i);
 overlay(sh,caps,ci,p,lt,gaya);}
function volume(t,vp,lvp,v,cam,fov,macro,mainCount,gaya){
 // kedalaman kamera resolusi 1/3
 gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,dfbo);gl.viewport(0,0,LW,LH);gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.useProgram(P);gl.bindVertexArray(vao);gl.uniformMatrix4fv(P.u('vp'),false,vp);gl.uniform1f(P.u('depthOnly'),1);gl.uniform1f(P.u('outline'),0);gl.uniform1f(P.u('clipDir'),0);gl.drawArrays(gl.TRIANGLES,0,mainCount);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(VOL);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depthTex);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadowTex);
 gl.uniform1i(VOL.u('sm'),0);gl.uniform1i(VOL.u('dp'),1);gl.uniformMatrix3fv(VOL.u('cam'),false,[v[0],v[4],v[8],v[1],v[5],v[9],v[2],v[6],v[10]]);
 gl.uniform2f(VOL.u('fov'),Math.tan(fov/2)*W/H,Math.tan(fov/2));gl.uniform2f(VOL.u('res'),LW,LH);gl.uniformMatrix4fv(VOL.u('lvp'),false,lvp);
 gl.uniform3fv(VOL.u('eye'),cam.eye);gl.uniform3fv(VOL.u('sun'),sun);gl.uniform1f(VOL.u('T'),t);gl.uniform1f(VOL.u('skala'),macro?.18:1);
 gl.uniform1f(VOL.u('bloomMul'),gaya.filter.cahaya_pendar*2);
 gl.uniform1f(VOL.u('colorMode'),gaya.warna.mode==='satu_warna'?1:0);gl.uniform3fv(VOL.u('terangCol'),hex(gaya.warna.terang));
 gl.drawArrays(gl.TRIANGLES,0,3);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
 x2.save();x2.globalCompositeOperation='screen';x2.filter=`blur(${3*W/720}px)`;x2.drawImage(glc,0,H-LH,LW,LH,-8,-8,W+16,H+16);x2.restore();}
function drawParticles(gaya,t){const k=W/720,glow=gaya.filter.cahaya_pendar||0;
 x2.save();
 for(let li=0;li<gaya.partikel.length;li++){const cfg=gaya.partikel[li]||{},count=Math.max(0,Math.min(2000,Math.round(cfg.jumlah??40)));
  const jenis=cfg.jenis==='garis'?'garis':'bola',col=cfg.warna||'#ffd27a';
  const ar=Array.isArray(cfg.arah)?cfg.arah:[0,1,0],spd=Math.max(0,Number(cfg.kecepatan??0.2));
  const vx=Number(ar[0])||0,vy=-(Number(ar[1])||0),vz=Number(ar[2])||0;
  const vlen=Math.hypot(vx,vy)||1,ux=vx/vlen,uy=vy/vlen;
  const salt=1000+li*97;
  x2.fillStyle=col;x2.strokeStyle=col;x2.lineCap='round';
  for(let j=0;j<count;j++){
   const dep=0.35+hash01(j,salt+3)*0.85;
   const x0=hash01(j,salt+1),y0=hash01(j,salt+2),ph=hash01(j,salt+5)*6.28318;
   const swayAmp=0.025/(1+spd*2);
   const sway=Math.sin(t*(1.1+hash01(j,salt+6)*1.4)+ph)*swayAmp;
   const px=((x0+(vx+vz*.15)*spd*dep*t+sway)%1+1)%1*W;
   const py=((y0+vy*spd*dep*t+Math.cos(t*.9+ph)*swayAmp*.45)%1+1)%1*H;
   const alpha=(0.45+0.45*(0.5+0.5*Math.sin(t*(1.2+hash01(j,salt+7)*2.2)+ph)))*Math.min(1,0.55+dep*.45);
   x2.globalAlpha=alpha;
   if(jenis==='garis'){
    const len=(8+spd*18)*k*dep,lw=(1.2+hash01(j,salt+4)*1.4)*k*dep;
    x2.lineWidth=lw;x2.beginPath();x2.moveTo(px,py);x2.lineTo(px-ux*len,py-uy*len);x2.stroke();
   }else{
    const r=(2.2+hash01(j,salt+4)*3.8)*k*dep;
    if(glow>0.15){x2.save();x2.globalAlpha=alpha*Math.min(0.45,glow*0.4);x2.beginPath();x2.arc(px,py,r*2.4,0,6.28318);x2.fill();x2.restore();}
    x2.beginPath();x2.arc(px,py,r,0,6.28318);x2.fill();}}}
 x2.restore();}
function drawGrain(gaya,frameIdx){if(!grainCanvas)return;const ox=Math.floor(hash01(frameIdx,911)*128),oy=Math.floor(hash01(frameIdx,977)*128);
 x2.save();x2.globalAlpha=Math.min(0.65,gaya.filter.butiran*0.5);x2.globalCompositeOperation='overlay';
 const pat=x2.createPattern(grainCanvas,'repeat');if(pat){x2.translate(-ox,-oy);x2.fillStyle=pat;x2.fillRect(ox,oy,W,H);}x2.restore();}
function fontSpec(z,gaya){const fam=gaya&&gaya.teks&&gaya.teks.font?`"${String(gaya.teks.font).replace(/"/g,'')}",Montserrat,Poppins,sans-serif`:'Montserrat,Poppins,sans-serif';return`800 ${z}px ${fam}`;}
function overlay(sh,caps,ci,p,lt,gaya){const k=W/720,vin=gaya.filter.vinyet??0.5;
 if(vin>0.001){const g=x2.createRadialGradient(W/2,H*.47,W*.45,W/2,H*.5,H*.66);g.addColorStop(0,'rgba(0,0,0,0)');
  if(gaya.warna.mode==='satu_warna'){const dc=hex(gaya.warna.gelap).map(v=>Math.round(v*255));g.addColorStop(1,`rgba(${dc[0]},${dc[1]},${dc[2]},${vin})`);}
  else{g.addColorStop(1,`rgba(20,8,0,${vin})`);}
  x2.fillStyle=g;x2.fillRect(0,0,W,H);}
 x2.textAlign='center';x2.textBaseline='middle';x2.lineJoin='round';
 if(sh.label){x2.font=fontSpec(30*k,gaya);const w=x2.measureText(sh.label).width+36*k;x2.fillStyle='#fff3bd';x2.strokeStyle='#2a1408';x2.lineWidth=4*k;x2.fillRect(34*k,110*k,w,52*k);x2.strokeRect(34*k,110*k,w,52*k);x2.fillStyle='#2a1408';x2.fillText(sh.label,34*k+w/2,137*k);}
 tanda(k,gaya);
 seri(sh,k,lt,gaya);
 if(!caps.length)return;const s=caps[ci],age=lt-ci*sh.durasi/caps.length,pop=1+.14*Math.max(0,1-age/.12);
 let fs=(gaya.teks.ukuran??50)*k;const font=z=>fontSpec(z,gaya);x2.font=font(fs);const mw=x2.measureText(s).width;if(mw>W*.86)fs*=W*.86/mw;
 const py=H*(gaya.teks.posisi_y??0.7);
 x2.save();x2.translate(W/2,py);x2.scale(pop,pop);x2.font=font(fs);x2.lineWidth=10*k;x2.strokeStyle=gaya.teks.tepi||'#1b0d05';x2.strokeText(s,0,0);
 x2.fillStyle=gaya.teks.warna||((starts.indexOf(starts.find((v,i)=>story.shots[i]===sh))+ci)%2?'#ffd23f':'#ffffff');x2.fillText(s,0,0);x2.restore();}
function tanda(k,gaya){const w=story.watermark??'UnimateStudio';if(!w)return;x2.save();x2.font=fontSpec(24*k,gaya);
 x2.shadowColor='rgba(0,0,0,.75)';x2.shadowBlur=5*k;x2.fillStyle='rgba(255,255,255,.72)';x2.fillText(w,W/2,H-110*k);x2.restore();}
// ---------- intro PART, outro BERSAMBUNG ----------
const muncul=t=>{const u=Math.max(0,Math.min(1,t))-1;return 1+2.7*u*u*u+1.7*u*u;}; // membesar sedikit lewat lalu pas
function papan(txt,y,fs,isi,huruf,k,sk,gaya){if(sk<=0)return;x2.save();x2.translate(W/2,y);x2.scale(sk,sk);
 const f=z=>fontSpec(z,gaya);x2.font=f(fs);let w=x2.measureText(txt).width;const maks=W*.8;if(w>maks){fs*=maks/w;x2.font=f(fs);w=maks;}
 const pw=w+fs*.9,ph=fs*1.55;x2.beginPath();x2.roundRect(-pw/2,-ph/2,pw,ph,ph*.28);x2.fillStyle=isi;x2.fill();x2.lineWidth=6*k;x2.strokeStyle='#2a1408';x2.stroke();
 x2.fillStyle=huruf;x2.fillText(txt,0,fs*.04);x2.restore();}
function seri(sh,k,lt,gaya){const part=story.part;
 if(sh.kartu==='intro'){const a=Math.min(1,(sh.durasi-lt)/.25);x2.save();x2.globalAlpha=a;x2.fillStyle='rgba(20,8,0,.34)';x2.fillRect(0,0,W,H);
  if(part!=null)papan('PART '+part,H*.40,104*k,'#ffd23f','#2a1408',k,muncul(lt/.45),gaya);
  if(story.judul)papan(story.judul,H*.53,48*k,'#fff3bd','#2a1408',k,muncul((lt-.3)/.45),gaya);x2.restore();
  if(lt<.3){x2.fillStyle=`rgba(0,0,0,${1-lt/.3})`;x2.fillRect(0,0,W,H);}}
 else if(sh.kartu==='outro'){const lanjut=story.bersambung!==false;x2.fillStyle=`rgba(20,8,0,${.5*Math.min(1,lt/.4)})`;x2.fillRect(0,0,W,H);
  papan(lanjut?'BERSAMBUNG...':'TAMAT',H*.42,78*k,'#e8531c','#ffffff',k,muncul(lt/.45),gaya);
  if(lanjut&&part!=null)papan('Lanjut di PART '+(Number(part)+1)+' \u25B6',H*.54,46*k,'#ffd23f','#2a1408',k,muncul((lt-.55)/.45),gaya);
  const sisa=sh.durasi-lt;if(sisa<.35){x2.fillStyle=`rgba(0,0,0,${1-Math.max(0,sisa-.02)/.33})`;x2.fillRect(0,0,W,H);}}
 else if(part!=null){x2.save();x2.font=fontSpec(28*k,gaya);const t='PART '+part,w=x2.measureText(t).width+34*k,x=W-34*k-w;
  x2.beginPath();x2.roundRect(x,110*k,w,52*k,14*k);x2.fillStyle='#ffd23f';x2.fill();x2.lineWidth=4*k;x2.strokeStyle='#2a1408';x2.stroke();x2.fillStyle='#2a1408';x2.fillText(t,x+w/2,137*k);x2.restore();}}
