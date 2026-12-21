// BLOOM. Local studio rig adapted from POP. All poses are evaluated at absolute presentation time.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {land,pressure} from '@ph/motion/spring.ts';
const {sin,cos,PI,abs,pow,exp,sqrt}=Math,TAU=2*PI, V=(...a)=>new T.Vector3(...a);
const clamp=x=>Math.min(1,Math.max(0,x)), smooth=x=>(x=clamp(x),x*x*(3-2*x)), ease=(t,a,b)=>smooth((t-a)/(b-a)), mix=(a,b,f)=>a+(b-a)*f;
const red=0xf54427,cream=0xffefc8,butter=0xffae09,aqua=0x51c8ac,pine=0x047664,blue=0x3446ba,ink=0x301b32,rose=0xff829c,lilac=0xb199ea,white=0xfff7df,leaf=0x9edb35,peach=0xffad69;
const palette=[red,butter,aqua,blue,rose,lilac,pine,cream];
let gpu,cam,stage,world,sun,target,post,screen,env;
const mats=new Map(),geos=new Map();
function mat(c,r=.88,m=0){
 if(c.isMaterial)return c;
 let key=[c,r,m].join('_');
 if(!mats.has(key))mats.set(key,clay(c,r));
 return mats.get(key);
}

function cached(id,make){if(!geos.has(id))geos.set(id,make());return geos.get(id)}
function put(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
const group=(p,...a)=>put(p,new T.Group(),...a);
function mesh(p,g,c,...xyz){const o=new T.Mesh(g,mat(c));o.receiveShadow=o.castShadow=true;return put(p,o,...xyz)}
const box=(p,c,w,h,d,r,...xyz)=>mesh(p,cached(['b',w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,3,r)),c,...xyz);
const orb=(p,c,r,...xyz)=>{let a=mesh(p,cached('s',()=>new T.SphereGeometry(1,44,32)),c,...xyz);a.scale.setScalar(r);return a};
const cyl=(p,c,r,h,...xyz)=>mesh(p,cached('c'+[r,h],()=>new T.CylinderGeometry(r,r,h,36)),c,...xyz);
const wheel=(...a)=>{let o=cyl(...a);o.rotation.x=PI/2;return o};
const tor=(p,c,r,b,...xyz)=>mesh(p,cached('t'+[r,b],()=>new T.TorusGeometry(r,b,16,96)),c,...xyz);
const hoop=(...a)=>{let o=tor(...a);o.rotation.x=PI/2;return o};
const tube=(p,c,pts,r,seg=54)=>mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),seg,r,12,false),c);
function studio(){
 const W=512,H=256,buf=new Float32Array(4*W*H);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const u=i/W,v=j/H;
  let l=.19+.4*v;
  if((u>.08&&u<.22&&v>.54&&v<.8)||(u>.63&&u<.68&&v>.45&&v<.82)||(u>.79&&u<.92&&v>.68&&v<.72))l=5.4;
  if(v>.92)l=2;
  buf.set([l,l*.993,l*.97,1],4*(j*W+i))
 }
 const tx=new T.DataTexture(buf,W,H,T.RGBAFormat,T.FloatType);tx.mapping=T.EquirectangularReflectionMapping;tx.needsUpdate=true;
 return tx;
}
function set(bg,ground){
 world.background=new T.Color(bg);world.fog=new T.Fog(bg,13.5,24);
 const o=mesh(stage,new T.PlaneGeometry(200,200),mat(ground||bg,.74),0,-.015,0);o.rotation.x=-PI/2;o.castShadow=false;
}
function view(x,y,z,tx,ty,tz,width,roll=0){
 const a=V(x,y,z),b=V(tx,ty,tz);
 cam.position.copy(a);cam.lookAt(b);cam.rotateZ(roll);
 cam.fov=Math.atan(width*8/9/a.distanceTo(b))*360/PI;cam.updateProjectionMatrix();
 const mid=V(tx,0,tz);sun.position.copy(mid).add(V(-6,11,5));sun.target.position.copy(mid);
}
function setup(w,h){
 gpu=new T.WebGLRenderer({canvas:document.querySelector('canvas'),preserveDrawingBuffer:true,antialias:false,alpha:false,powerPreference:'high-performance'});
 gpu.setSize(w,h,false);gpu.shadowMap.enabled=true;gpu.shadowMap.type=T.PCFShadowMap;
 const gl=gpu.getContext();console.log(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL));
 cam=new T.PerspectiveCamera(40,w/h,.06,90);
 world=new T.Scene();world.environment=env=studio();world.environmentIntensity=.45;
 sun=new T.DirectionalLight(0xfff0dd,1.97);world.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-6,right:6,bottom:-6,top:6,near:1,far:28});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.012;sun.shadow.bias=-.0002;sun.shadow.radius=12;
 let rim=new T.DirectionalLight(0xfff1db,1.92);rim.position.set(2,4,-5);world.add(rim,new T.HemisphereLight(0xfff7fa,0xffc595,.56));
 const fill=new T.DirectionalLight(0xcddfff,.36);fill.position.set(6,4,3);world.add(fill);
 target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(w,h)});
 post=new T.Scene();screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:{poster:{value:overlay},img:{value:target.texture},dep:{value:target.depthTexture},sz:{value:new T.Vector2(w,h)},f:{value:1}},
   vertexShader:'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
   uniform sampler2D img,dep,poster; uniform vec2 sz; uniform float f; varying vec2 v;
   float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
   vec3 pos(vec2 uv){
     float d=5.4/(90.-89.94*texture2D(dep,uv).r);
     return vec3((uv-.5)*vec2(.5625,1.)*d*f,-d);
   }
   void main(){
     vec3 p=pos(v);vec2 px=1./sz;
     vec3 a=pos(v+vec2(px.x,0))-p,b=p-pos(v-vec2(px.x,0)),c=pos(v+vec2(0,px.y))-p,d=p-pos(v-vec2(0,px.y));
     vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
     float ao=0.,angle=noise(gl_FragCoord.xy)*6.283;
     float rad=min(125.,.62*sz.y/(-p.z*f));
     for(int i=0;i<24;i++){
       float u=(float(i)+.65)/24.;float phi=angle+float(i)*2.39996;
       vec3 dist=pos(v+vec2(cos(phi),sin(phi))*px*(2.+rad*u*u))-p;
       float l=length(dist);ao+=max(0.,dot(n,dist)/(l+.0001)-.055)*(1.-smoothstep(.04,.75,l));
     }
     vec3 col=texture2D(img,v).rgb;
     ao*=1.-smoothstep(18.,25.,-p.z);
     col*=exp(-ao*vec3(.144,.166,.19));
     col*=0.94-.51*dot(v-.5,v-.5);
     col*=mix(vec3(1.01,.953,.932),vec3(.965,1.,1.065),v.y);
     col=max(col,vec3(0.));
     vec3 high=max(col-.78,0.);
     col=min(col,.78)+.22*(1.-exp(-high/.22));
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
     vec4 glyphs=texture2D(poster,v);gl_FragColor.rgb=mix(gl_FragColor.rgb,glyphs.rgb,glyphs.a);
     gl_FragColor.rgb+=(noise(gl_FragCoord.yx)-.5)*.013;
   }`
 })));
}
const cv=document.createElement('canvas');cv.width=1080;cv.height=1920;
const g=cv.getContext('2d'),overlay=new T.CanvasTexture(cv);
let seed=3728;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function clay(c,r){
 const m=new T.MeshStandardMaterial({color:c,roughness:r});
 // Material-space ridges and flecks follow the object through every rotation.
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 lump;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  lump=position;
  float warp=sin(position.x*6.+position.y*4.)*cos(position.z*7.-position.y*3.)+0.55*sin(position.z*11.-position.x*4.);
  transformed+=normal*warp*0.006;`);
  s.fragmentShader=`varying vec3 lump;
  float fleck(vec3 v){v=fract(v*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
  `+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 q=lump;
   vec2 uvp=vec2(q.x+.32*q.z,q.y+.19*q.x-.67*q.z);
   float whorl=length((uvp-vec2(.16,-.1))*vec2(1.28,.85))+.06*sin(7.*uvp.y+3.*uvp.x);
   float ridge=sin(whorl*210.)*(.55+.45*cos(uvp.x*5.+q.z*3.))*(1.-smoothstep(.004,.016,fwidth(whorl)));
   float dust=fleck(floor(q*109.))-.5;
   diffuseColor.rgb*=1.+dust*.105+ridge*.031+.015*sin(whorl*38.);
   normal=normalize(normal+vec3(.12*dust+.032*ridge,-.09*dust+.04*ridge,0.));`);
 };
 return m
}
const scale=(o,n)=>{o.visible=n>.001;o.scale.setScalar(Math.max(n,.001))};
const tick=t=>Math.floor(t*12+.001)/12;
function oval(p,c,x,y,z,w,h,d,a=0){
 const o=orb(p,c,1,x,y,z);o.scale.set(w,h,d);o.rotation.z=a;return o
}
function brick(p,c,n,m,x,y,z,u=.62,h=.51,stud=true){
 const o=group(p,x,y,z);
 box(o,c,n*u-.018,h-.014,m*u-.018,Math.min(h*.21,.104),0,h/2,0);
 if(stud)for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  const X=(i-(n-1)*.5)*u,Z=(j-(m-1)*.5)*u;
  cyl(o,c,u*.292,u*.183,X,h+.07*u,Z);
  hoop(o,c,u*.265,u*.029,X,h+.154*u,Z);
 }
 return o;
}
function blade(p,x,y,z,s,c,angle){
 const a=group(p,x,y,z);a.rotation.z=angle;
 oval(a,c,0,.365*s,0,.221*s,.418*s,.126*s);
 oval(a,c===leaf?0x70ae31:pine,0,.28*s,.115*s,.014*s,.225*s,.012*s);
 return a;
}
function pip(p,leaves=true){
 const root=group(p),a=group(root);
 orb(a,butter,1);
 const eyes=[];
 for(const sign of [-1,1]){
  const eye=group(a,sign*.343,.084,.923);eye.rotation.y=sign*.35;
  oval(eye,ink,0,0,0,.087,.151,.056);
  oval(eye,white,-.018,.066,.053,.025,.027,.012);eyes.push(eye);
  const cheek=oval(a,0xff5738,sign*.547,-.144,.813,.151,.087,.029);cheek.rotation.y=sign*.58;
  for(let i=0;i<3;i++)oval(a,peach,sign*(.548+.062*(i-1)),-.147,.847-sign*(i-1)*.04*sign,.012,.014,.013);
 }
 const mouth=tube(a,ink,[[-.154,-.12,.983],[-.081,-.205,.98],[0,-.22,.978],[.081,-.205,.98],[.154,-.12,.983]],.028);
 const sprout=group(a,0,.94,0);
 blade(sprout,0,0,0,.81,leaf,.9);blade(sprout,0,0,0,.71,pine,-1.03);
 tube(sprout,pine,[[0,0,0],[.024,.11,0],[.02,.19,0]],.05);
 if(!leaves)sprout.visible=false;
 function pose(t,r,hit=0,tilt=0){
  const v=1-hit*.23;
  a.scale.set(r/sqrt(v),r*v,r/sqrt(v));
  a.rotation.z=tilt;
  sprout.rotation.z=sin(t*6)*.14+.4*hit;
  const blink=Math.min(1,.04+Math.min(...[.68,3.26,6.68,14.14,18.67,21.21,24.4,27.4,31.24,33.7].map(k=>abs(t-k)))*13);
  for(const e of eyes)e.scale.y=blink;
  return r*v;
 }
 return {root,a,pose,sprout}
}
function daisy(p,x,y,z,c,r,num=6){
 const o=group(p,x,y,z);
 for(let i=0;i<num;i++){
  const a=i*TAU/num;oval(o,c,-.57*sin(a),.57*cos(a),0,.277,.436,.18,a)
 }
 orb(o,butter,.354,0,0,.11);o.scale.setScalar(r);return o
}
function scatter(extent=5,count=50,min=2.7){
 for(let i=0;i<count;i++){
  const a=i*2.4,d=min+rnd()*extent;
  const x=d*sin(a),z=d*cos(a);
  if(min>3.8 && z < -3.0)continue;
  if(i%3===0){const o=daisy(stage,x,.08,z,[cream,rose,red][i%5%3],.21+rnd()*.27);o.rotation.x=-PI*.5}
  else orb(stage,palette[i%8],.065+rnd()*.103,x,.075,z)
 }
}
function bounce(t,ts,hs){
 let j=0;while(j+2<ts.length&&t>=ts[j+1])j++;
 const u=clamp((t-ts[j])/(ts[j+1]-ts[j])),hit=ts.reduce((a,k)=>a+exp(-(((t-k)/.056)**2)),0);
 return {u,j,h:4*u*(1-u)*hs[j],hit}
}
function openShot(){
 set(0xffbdb4);scatter(4,56,2.12);
 const a=pip(stage),plinth=group(stage);
 for(let j=0;j<3;j++){
  const layer=brick(plinth,[blue,aqua,cream][j],4,4,0,.49*j,0,.66,.49);
  if(j===2)cyl(layer,cream,.34,.095,0,.534,0);
  layer.rotation.y=[-.18,.18,-.05][j]
 }
 const blossoms=[];
 for(let i=0;i<9;i++){
  const sign=i%2?-1:1,x=sign*(1.62+rnd()*1.4),z=-1.4-rnd()*2.9,h=1+rnd()*2.2;
  cyl(stage,pine,.058,h,x,h/2,z);const o=daisy(stage,x,h,z,[white,red,lilac][i%3],.42+rnd()*.37);blossoms.push(o)
 }
 return t=>{
  const pull=ease(t,.35,2.55),jump=ease(t,3.92,5);
  const {h,hit}=bounce(t,[1.875,2.95,3.78,4.42],[1.12,.68,.4]);
  const kick=ease(t,4.42,4.91);
  const r=a.pose(t,.855,hit+.42*exp(-(((t-1.74)/.14)**2)),.08*sin(t*4)-kick*.55);
  a.root.position.set(.19*sin(t*2.2)+kick*1.35,1.558+r+h+1.9*kick,1.58*kick);
  a.root.rotation.y=.18*sin(t*3-.6)-.25*(1-pull);
  blossoms.forEach((o,i)=>o.rotation.z=.18*sin(t*2+i)+i);
  view(-1.98+pull*3+1.2*jump,3.41+1.47*pull,8.3,a.root.position.x*.84,2.44+.29*h+2.09*kick-.36*pull,a.root.position.z*.7,2.28+3.08*pull-4.03*jump,.041*sin(t*1.8));
 }
}
function run(){
 set(0x67d6c8);
 const a=pip(stage),blocks=[];
 const ts=[0,.625,1.25,1.875,2.5,3.125,3.75,4.375,5], xs=[0,-.77,.76,.12,-.91,.76,-.26,.91,0];
 for(let i=0;i<9;i++){
  const z=(i-4)*2.2,ht=2.61-.22*i;
  box(stage,pine,1.63,ht-.48,1.55,.19,xs[i],(ht-.48)/2,z);
  const o=brick(stage,[red,butter,blue,lilac,cream,rose,blue,butter,red][i],3,3,xs[i],ht-.52,z,.65,.52);
  blocks.push(o);
  for(const side of [-1,1]){
   const x=side*(2.18+rnd()*1.56),b=daisy(stage,x,.18,z,[white,rose,red][(i+1)%3],.44+rnd()*.45);b.rotation.x=-1.34;
   brick(stage,palette[(i+3)%8],2,1,x,.01,z+.89,.52,.41).rotation.y=i*1.72;
  }
 }
 return t=>{
  const {u,j,h,hit}=bounce(t,ts,[1.22,1.13,1.28,1.26,1.34,1.5,1.54,1.46]),x=mix(xs[j],xs[j+1],u),z=2.2*(j+u-4),y=2.61-.22*(j+u)-.099*pressure(t-ts[j],.081);
  const r=a.pose(t+5,.534,hit,.23*sin((j+u)*PI));
  a.root.position.set(x,y+r+h+.103,z);
  const high=ease(t,2.32,4.88),sw=sin(t*1.5);
  a.root.rotation.set(-.35-.87*high,.21*sw,0,'YXZ');
  blocks.forEach((o,i)=>{o.position.y=2.09-.22*i-.099*pressure(t-ts[i],.081)});
  view(x*.53+2.34*sw,y+4.11+5.24*high,z+6.1-high*4.34,x*.68,y+.71+h*.42,z,3.7+.7*high-.27*cos(t*2.51),-.08*sw)
 }
}
window.init=(w,h)=>{
 setup(w,h);
 let scene=-1,pose;
 return time=>{
  let id=Math.min(6,Math.floor(time/5));
  if(id!==scene){
   if(stage)world.remove(stage);
   stage=group(world);scene=id;seed=2310+id;
   pose=[openShot,run,ring,assembly,grow,blossom,finale][id]();
  }
  pose(time-id*5);type(time,id);
  post.children[0].material.uniforms.f.value=2*Math.tan(cam.fov*PI/360);
  gpu.setRenderTarget(target);gpu.render(world,cam);
  gpu.setRenderTarget(null);gpu.render(post,screen);
 }
}
function ring(){
 set(0x5f65c9);
 const board=group(stage),a=pip(stage),steps=[],dots=[];
 cyl(board,blue,3.69,.27,0,.136,0);
 cyl(board,lilac,3.5,.085,0,.308,0);
 cyl(board,cream,2.76,.165,0,.423,0);
 cyl(board,rose,1.64,.09,0,.54,0);
 hoop(board,red,1.31,.099,0,.61,0);
 cyl(board,butter,.99,.12,0,.609,0);
 cyl(board,pine,.69,.18,0,.695,0);
 for(let i=0;i<12;i++){
  const w=i*TAU/12;
  let o=brick(board,[red,blue,pine,rose,butter,aqua][i%6],2,2,2.21*sin(w),.493,2.21*cos(w),.532,.28);
  o.rotation.y=w;steps.push(o)
 }
 for(let i=0;i<48;i++){
  const w=i*TAU/48;
  const o=orb(board,i%3?cream:red,.106,3.133*sin(w),.415,3.133*cos(w));dots.push(o);
 }
 scatter(3.56,86,3.89);
 const ts=[0,.625,1.25,1.875,2.5,3.125,3.75,4.23333,4.61667,4.91667,5.15];
 return t=>{
  const {h,u,j,hit}=bounce(t,ts,[.84,.84,.84,.84,.84,1.12,.672,.403,.242,.145]);
  const angle=(j+u)*TAU/6,rad=2.21*(1-ease(t,3.125,3.75));
  const r=a.pose(t+10,.435,hit,.18*sin(angle*2));
  const x=rad*sin(angle),z=rad*cos(angle);
  a.root.rotation.x=-1.538;
  a.root.position.set(x,.85+h+r-.06*ease(t,3.125,3.75)-.07*(j<6?pressure(t-ts[j],.087):0),z);
  steps.forEach((o,i)=>{const d=t-i*.3125;
    o.position.y=.49-.07*pressure(d,.087);
    o.rotation.y=i*TAU/12+.13*pressure(d,.19);
  });
  dots.forEach((o,i)=>scale(o,.11+.085*(1+cos(5.02655*t-i*TAU*3/48))));
  const open=ease(t,0,1.74),zoom=ease(t,3.36,5),k=.98*(1-open)+.12;
  view(x*k+1.6*(1-open),11.9,z*k+1.4*(1-open),x*k,.8+h*.4,z*k,3.24+5.42*open-7.37*zoom,-.31+.53*open-.32*zoom)
 }
}
function planter(p){
 const root=group(p),pieces=[];
 const rows=[
  [[3,0,blue]],
  [[1,-1,red],[2,.5,red]],
  [[2,-.5,red],[1,1,red]],
  [[2,-1,peach],[2,1,peach]]
 ];
 rows.forEach((row,k)=>row.forEach(([n,x,c])=>{
  const q=brick(root,c,n,k===3?4:3,.73*x,.486*k,0,.73,.486,k===3);
  pieces.push({q,home:q.position.clone()});
 }));
 for(let i=-1;i<=1;i++)wheel(root,cream,.098,.035,i*.72,.98,1.097);
 return {root,pieces}
}
function assembly(){
 set(0xf7ca6c);
 const pot=planter(stage),a=pip(stage);
 scatter(3.3,63,2.16);
 if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error('Invalid name');
fs.mkdirSync(dir+'proof',{recursive:true});
const times=[.28,.91,1.25,1.82,2.19,2.79,3.15];
 const spinners=[];
 for(let i=0;i<13;i++){
  const phi=i*2.4,d=2.63+(i%4)*.77;
  spinners.push(brick(stage,[aqua,rose,blue,cream][i%4],1+i%2,1,d*sin(phi),0,d*cos(phi),.58,.48))
 }
 return t=>{
  const step=tick(t);
  const {hit,h}=bounce(t,[.28,1.25,2.19,3.15,4.08,4.8,5.36],[.65,.66,.7,.56,.336,.2]);
  const r=a.pose(t+15,.714,hit*.72,.12*sin(t*5));
  a.root.rotation.x=-.38+.18*ease(t,1,4);
  a.root.rotation.y=1.2*(1-ease(t,0,3.8));
  const floor=.485*(1+ease(t,.31,.8)+ease(t,1.25,1.75)+ease(t,2.2,2.64))+.118*ease(t,2.32,2.64);
  a.root.position.set(.16*sin(2*t),floor+r+h+1.44*(1-ease(t,0,.28)),0);
  pot.pieces.forEach(({home,q},i)=>{
    const u=ease(Math.min(t,tick(t+.0417)),times[i]-.48,times[i]),sign=i%2===0?1:-1;
    q.visible=u>0; q.position.copy(home);
    q.position.x+=sign*(1-u)*5.6;
    q.position.y+=.49*sin(u*PI)+.27*(1-u);
    q.rotation.y=sign*(1-u)*1.42;
    q.rotation.z=.19*sin(u*PI)*sign;
  });
  pot.root.children.slice(7).forEach((o,i)=>scale(o,land(t,3.02+i*.19,3.35+i*.19)));
  spinners.forEach((o,i)=>o.rotation.y=i*.43+.45*sin(t*2+i));
  const pull=ease(t,0,1.08),spin=1.36*(1-ease(t,.25,4.61)),push=ease(t,3.8,5);
  view(8*sin(spin),6.1-2.74*ease(t,0,4.6),8*cos(spin),0,1.35+.56*ease(t,0,4)+.82*push,0,2.85+2.67*pull-2.96*push,.077*(1-pull))
 }
}
function plant(){
 const a=pip(stage),pot=planter(stage),parts=[],leaves=[];
 const height=.53;
 for(let i=0;i<5;i++){
  const part=brick(stage,i%2?0x18a16a:pine,1,1,0,2.03+i*height,0,.56,height,i===4);parts.push(part);
  if(i!==0)for(const s of [-1,1]){
   const len=((i%2===0)===(s===1)?1.51:1.14)*(1-i*.034);
   const o=blade(stage,.17*s,2.08+i*height,0,len,i%2?leaf:0x4fc346,-s*1.11);
   leaves.push({o,i,s})
  }
 }
 return {a,pot,raise(t){
  let y=2.04;
  for(let i=0;i<5;i++){
   const k=ease(tick(t),.28+i*.608,.67+i*.608);
   parts[i].scale.y=Math.max(k,.001);parts[i].visible=k>.001;
   y+=height*k;
  }
  leaves.forEach(({o,i,s})=>{
   const delay=.4+i*.608+(s<0?.06:.37),v=land(tick(t),delay,delay+.38);
   scale(o,v);o.rotation.z=-s*(.76+.54*v+.09*sin(3*t+i)+.18*s)
  });
  return y;
 }}
}
function grow(){
 set(0xa7e2db);scatter(4,55,2.07);
 const {a,raise}=plant();
 return t=>{
  const y=raise(t);
  const wave=sin(t*TAU/.608);
  a.pose(t+20,.73,.31*wave*(1-ease(t,3.08,3.65)),.11*sin(t*3));
  a.root.position.set(.045*wave,y+.725-.046*wave,0);a.root.rotation.y=.36*sin(t*1.6);
  scale(a.sprout,1-ease(t,3.91,4.87));
  const u=ease(t,.02,2.68),near=ease(t,3.23,5);
  const pan=.61*sin(1.3*t)*sin(t*PI/5);
  view(9*sin(pan),4.5+1.7*u,9*cos(pan),0,y+.97-2.15*u+1.82*near,0,2.75+2.41*u-3.84*near,-.051*sin(t*2.56))
 }
}
function flowers(p,r,color,count,center=0){
 const petals=[];
 for(let i=0;i<count;i++){
  const q=group(p);q.rotation.z=i*TAU/count;
  const s=group(q,0,r*.51,-r*.17);
  oval(s,color,0,r*.992,0,r*.62,r*1.022,r*.43);
  oval(s,color,0,r*.73,r*.384,r*.054,r*.354,r*.053);
  if(!center) {
   for(let j=-1;j<=1;j++)oval(s,0xff8656,.16*j*r,(.89-.105*abs(j))*r,.418*r,.031*r,.098*r,.024*r,j*.23)
  }
  petals.push(s)
 }
 if(center)orb(p,center,r,0,0,.15*r);
 return (t,delay=0)=>{
  petals.forEach((s,i)=>{
   const n=land(tick(t),delay+.155*i,delay+.155*i+.392);
   scale(s,n);s.rotation.x=.97*(1-n)+.11*sin(t*3.2+i*.74);
  })
 }
}
function pollen(count){
 const bits=[];
 for(let i=0;i<count;i++){
  const q=group(stage),s=rnd()*.098+.034;
  if(i%4)orb(q,[cream,rose,butter][i%3],s);else box(q,white,s*1.48,s*.49,s*.84,s*.13);
  bits.push({q,x:rnd()*8-4,z:rnd()*4-3,phase:rnd()*9.3,speed:.57+rnd()*.56})
 }
 return t=>bits.forEach(({q,x,z,speed,phase},i)=>{
  const y=((phase+10-t*speed)%9.3)-.8;
  q.position.set(x+.36*sin(phase+t*2),y,z);q.scale.setScalar((1-ease(y,6.32,7.05))*ease(y,0,.39));q.rotation.set(t*2+i,t*3,phase+3*t);
 })
}
function blossom(){
 set(0xf8c4cc);scatter(4,36,1.91);
 const {a,raise}=plant(),petal=flowers(a.root,.753,red,10),rain=pollen(62),buzz=bee(stage);
 return t=>{
  const y=raise(t+5);a.pose(t+25,.74,.18*sin(6*t),.049*sin(t*5));a.sprout.visible=false;
  a.root.position.set(0,y+.7,0);
  a.root.rotation.set(-.081,.22*sin(t*1.94),.13*sin(t*2.77));
  petal(t);
  rain(t);
  buzz(t,2.58*cos(t*2.16+.85),5.3+1.75*sin(t*2.16+.85),-.02+1.3*cos(t*2.16),.61);
  const u=ease(t,0,1.77),v=ease(t,1.9,4.22),w=ease(t,4.08,5);
  view(2.21*sin(1.94*t),6+.48*v,8.38,0,y+.7-1.51*v,0,1.47+3.29*u+1.19*v-1.55*w,-.168*sin(1.45*t))
 }
}
function finale(){
 set(0xffedc6);scatter(4,72,1.64);
 const {a,raise}=plant(),petal=flowers(a.root,.753,red,10),rain=pollen(48);
 const bees=[bee(stage),bee(stage)];
 const side=[];
 for(let i=0;i<12;i++){
   const sign=i%2?1:-1,j=i>>1;
   const x=sign*[2.09,3.24,1.39,2.47,3.58,4.12][j],z=[-.42,-1.15,1.55,1.22,1.56,-.49][j];
   const h=[2.81,3.93,1.28,1.68,2.26,3.01][j]+.25*sin(i*12.47);
   const root=group(stage,x,0,z),r=[.437,.513,.31,.294,.378,.41][j];
   brick(root,[lilac,blue,pine,rose,red,aqua][j],2,2,0,0,0,.45,.486);
   cyl(root,pine,.086,h-.46,0,(h+.46)/2,0);
   for(const s of [-1,1])blade(root,0,h*.54,0,.81,leaf,s*1.01);
   const head=group(root,0,h,0);
   const pet=flowers(head,r,[lilac,rose,cream,cream,red,blue,blue,rose,lilac,red,rose,white][i],7,butter);
   side.push({root,head,pet,r})
 }
 return t=>{
  const y=raise(t+10);
  a.pose(t+30,.74,.21*sin(5.026*t),.039*sin(t*4));a.sprout.visible=false;
  a.root.position.set(0,y+.7,0);
  a.root.rotation.set(-.17,.133*sin(t*2.3),.207*sin(t*2));
  petal(t+5);rain(t);
  side.forEach(({root,head,pet},i)=>{
   const d=(i%2)*.143+.27*(i>>1),k=land(tick(t),d-.36,d+.23);
   scale(root,k);head.rotation.set(-.2,.18*sin(t*2+i),.34*sin(i+t*3));pet(t+1-d)
  });
  bees[0](t,-3.08-.42*cos(2.13*t),4.82+.62*sin(t*2.13),.75+sin(t*2.13),.68);
  bees[1](t,2.89+.49*cos(t*2.68),5.22+.39*sin(t*3.1),.16+cos(t*2.68),-.57);
  const open=ease(t,0,2.34),end=ease(t,3.38,5);
  view(-1.81*(1-open),7.4,15,0,3.71+.71*open,0,4.41+3.66*open-.235*end,0)
 }
}

function bee(p){
 const b=group(p);
 oval(b,ink,0,0,0,.355,.252,.26);
 oval(b,butter,0,0,-.123,.324,.244,.24);
 oval(b,butter,0,0,.141,.345,.261,.238);
 for(const s of [-1,1])orb(b,ink,.034,.137*s,.027,.358);
 const l=oval(b,white,-.17,.26,-.05,.144,.245,.096,.54),r=oval(b,white,.17,.26,-.05,.144,.245,.096,-.54);
 return (t,x,y,z,w)=>{
   b.position.set(x,y,z);b.rotation.y=w;b.rotation.z=.26*sin(t*6);b.rotation.x=-.24;
   l.rotation.z=.75+.57*sin(t*43);r.rotation.z=-l.rotation.z
 }
}
// Swiss type is a separate plane, aligned to the 90px grid. Glyphs slide behind a fixed mask.
let lastPrint='';
function type(time,id){
 const t=time-id*5;
 const isEnd=id===6;
 const mark=[['01','Bounce',1.55,3.8],['','','',''],['02','Spin',1.65,3.39],['03','Build',.44,3.45],['04','Grow',.05,2.31],['','','',''],['','BLOOM.',1.34,6]][id];
 const [number,word,start,end]=mark;
 const on=word&&t>=start&&t<=end;
 const stamp=on?id+'_'+Math.round(t*60):'clear';
 if(lastPrint===stamp)return;lastPrint=stamp;
 g.clearRect(0,0,1080,1920);
 if(on){
  const x=96,y=isEnd?290:275;
  const whiteType=id===2;
  const black=whiteType?'#fff5de':'#231b29',signal=whiteType?'#ffbc28':'#ef3d1e';
  const pop=ease(t,start,start+.33)*(1-ease(t,end-.28,end));
  const wordSize=isEnd?215:158;
  g.save();
  g.fillStyle=black;g.font='bold '+wordSize+'px "Helvetica Neue", Arial';g.letterSpacing=isEnd?'-12px':'-8px';
  const width=g.measureText(word).width;
  const size=isEnd?839/width:1;
  g.translate(x,y);
  g.save();g.scale(size,size);
  const floor=wordSize*.82;
  g.beginPath();g.rect(-6,-8,width+36,floor+24);g.clip();
  for(let i=0;i<word.length;i++){
   const char=word[i],l=g.measureText(word.slice(0,i)).width;
   const lag=(isEnd?.099:.034)*i;
   const dy=(1-ease(t,start+lag,start+lag+.291)+ease(t,end-.314,end-.05))*(floor+51);
   g.fillStyle=char==='.'?signal:black;
   g.fillText(char,l-5,floor+dy);
  }
  g.restore();
  if(!isEnd){
    g.fillStyle=black;g.font='bold 52px "Helvetica Neue", Arial';g.letterSpacing='-2px';
    g.save();g.beginPath();g.rect(0,-68,79,64);g.clip();g.fillText(number,0,-24+70*(1-pop));g.restore();
    g.fillStyle=signal;g.fillRect(82,-47,257*pop,15);
  }else{
    g.fillStyle=signal;g.fillRect(0,-28,824*pop,13);
  }
  g.restore();
 }
 overlay.needsUpdate=true;
}
