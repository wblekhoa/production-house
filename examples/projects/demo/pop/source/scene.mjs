// POP. Original mechanical toy study. All poses are evaluated at absolute presentation time.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {land,pressure,squash} from '@ph/motion/spring.ts';
import {contactField} from '@ph/motion/dot-pixel.ts';
const {sin,cos,PI,abs,pow,exp,sqrt}=Math,TAU=2*PI, V=(...a)=>new T.Vector3(...a);
const clamp=x=>Math.min(1,Math.max(0,x)), smooth=x=>(x=clamp(x),x*x*(3-2*x)), ease=(t,a,b)=>smooth((t-a)/(b-a)), mix=(a,b,f)=>a+(b-a)*f;
const red=0xff431d,cream=0xffefd1, butter=0xffb31e, aqua=0x4cd9be, pine=0x007873, blue=0x2156da,ink=0x10243a, rose=0xff8996, lilac=0xb39af4,white=0xfffcf3, brass=0xea9636;
const palette=[red,butter,aqua,blue,rose,lilac,pine,cream];
let gpu,cam,stage,world,sun,target,post,screen,env;
const mats=new Map(),geos=new Map();
function mat(c,r=.35,m=0){
 if(c.isMaterial)return c;
 let key=[c,r,m].join('_');
 if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:c,roughness:r,metalness:m}));
 return mats.get(key);
}
const metal=mat(brass,.24,.65);
function cached(id,make){if(!geos.has(id))geos.set(id,make());return geos.get(id)}
function put(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
const group=(p,...a)=>put(p,new T.Group(),...a);
function mesh(p,g,c,...xyz){const o=new T.Mesh(g,mat(c));o.receiveShadow=o.castShadow=true;return put(p,o,...xyz)}
const box=(p,c,w,h,d,r,...xyz)=>mesh(p,cached(['b',w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,4,r)),c,...xyz);
const orb=(p,c,r,...xyz)=>{let a=mesh(p,cached('s',()=>new T.SphereGeometry(1,64,40)),c,...xyz);a.scale.setScalar(r);return a};
const cyl=(p,c,r,h,...xyz)=>mesh(p,cached('c'+[r,h],()=>new T.CylinderGeometry(r,r,h,80)),c,...xyz);
const wheel=(...a)=>{let o=cyl(...a);o.rotation.x=PI/2;return o};
const tor=(p,c,r,b,...xyz)=>mesh(p,cached('t'+[r,b],()=>new T.TorusGeometry(r,b,16,96)),c,...xyz);
const hoop=(...a)=>{let o=tor(...a);o.rotation.x=PI/2;return o};
const tube=(p,c,pts,r,seg=54)=>mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),seg,r,12,false),c);
function surface(color,stripe,style){
 const n=1024,cv=document.createElement('canvas');cv.width=cv.height=n;
 const g=cv.getContext('2d'); const css=c=>'#'+new T.Color(c).getHexString();
 g.fillStyle=css(color);g.fillRect(0,0,n,n);g.fillStyle=css(stripe);
 if(style==='band'){
  const lacquer=g.createLinearGradient(0,0,0,n);
  lacquer.addColorStop(0,'#ff9e19');lacquer.addColorStop(.41,'#ff4518');lacquer.addColorStop(1,'#d71d31');
  g.fillStyle=lacquer;g.fillRect(0,0,n,n);g.fillStyle=css(stripe);
  for(let [y,h] of [[391,15],[438,148],[618,15]])g.fillRect(0,y,n,h);
 }else if(style==='dot'){
  for(let i=0;i<14;i++)for(let j=0;j<9;j++){g.beginPath();g.ellipse((i+.25+.5*(j%2))*n/14,(j+.5)*n/9,12,21,0,0,TAU);g.fill()}
 }else if(style==='wood'){
  let seed=31;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<1800;i++){
    let y=rand()*n, x=rand()*n, l=rand()*900;
    g.globalAlpha=.02+.16*rand(); g.strokeStyle=css(stripe);g.lineWidth=rand()*2+.4;g.beginPath();
    for(let j=x-l;j<x+l;j+=10)g.lineTo(j,y+7*sin(j*.016+y*.005)+3*sin(j*.025+y*.03));
    g.stroke();
  }
 }else for(let i=-20;i<35;i++){g.beginPath();g.moveTo(i*80,0);g.lineTo(i*80+33,0);g.lineTo(i*80+545,n);g.lineTo(i*80+512,n);g.fill()}
 const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=8;
 return new T.MeshStandardMaterial({map:tx,roughness:style==='band'?.2:style==='wood'?.5:.38});
}
let marble,wood,spots,barber;
function ball(p,r,x=0,y=0,z=0){
 const a=group(p,x,y,z),b=orb(a,marble,r);b.rotation.z=.44;return a;
}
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
 world.background=new T.Color(bg);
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
 world=new T.Scene();world.environment=env=studio();world.environmentIntensity=.58;
 sun=new T.DirectionalLight(0xfff1df,1.85);world.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-6,right:6,bottom:-6,top:6,near:1,far:28});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.012;sun.shadow.bias=-.0002;sun.shadow.radius=12;
 let rim=new T.DirectionalLight(0xfff1db,1.42);rim.position.set(2,4,-5);world.add(rim,new T.HemisphereLight(0xfff7fa,0xffc595,.56));
 const fill=new T.DirectionalLight(0xcddfff,.53);fill.position.set(6,4,3);world.add(fill);
 target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(w,h)});
 post=new T.Scene();screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:{img:{value:target.texture},dep:{value:target.depthTexture},sz:{value:new T.Vector2(w,h)},f:{value:1}},
   vertexShader:'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
   uniform sampler2D img,dep; uniform vec2 sz; uniform float f; varying vec2 v;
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
     col*=exp(-ao*vec3(.114,.138,.158));
     col*=0.94-.51*dot(v-.5,v-.5);
     col*=mix(vec3(1.01,.953,.932),vec3(.965,1.,1.065),v.y);
     col=max(col,vec3(0.));
     vec3 high=max(col-.78,0.);
     col=min(col,.78)+.22*(1.-exp(-high/.22));
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
     gl_FragColor.rgb+=(noise(gl_FragCoord.yx)-.5)*.013;
   }`
 })));
 marble=surface(red,cream,'band');wood=surface(0xf5c27e,0xa45820,'wood');spots=surface(blue,cream,'dot');barber=surface(aqua,pine,'lines');
}
function bot(back){
 set(0xffc675,0xffcb84);
 const shape = new T.PlaneGeometry(150,1,1,50), attr=shape.attributes.position;
 for(let j=0;j<=50;j++)for(let i=0;i<2;i++){
   const u=j/50, a=PI*.5*u;
   attr.setXYZ(2*j+i,i?75:-75,6*(1-cos(a))+(j===50?35:0)-.014,-6.5-6*sin(a));
 }
 shape.setIndex(Array.from({length:50},(_,j)=>{let k=j*2;return [k,k+1,k+2,k+1,k+3,k+2]}).flat());
 shape.computeVertexNormals();
 mesh(stage,shape,mat(0xffcb84,.74)).castShadow=false;
 const bot=group(stage),torso=group(bot,0,1.62,0);
 for(const i of [-1,1]){
   let foot=group(bot,i*.52,0,0);foot.rotation.y=i*.14;
   box(foot,ink,.92,.22,1.22,.106,0,.115,.10);
   box(foot,blue,.91,.52,1.22,.23,0,.34,.10);
   box(foot,cream,.36,.056,.04,.02,0,.34,.713);
   cyl(foot,metal,.22,.65,0,.75,0);
   for(let j=0;j<3;j++)hoop(foot,pine,.23,.045,0,.6+.11*j,0);
 }
 box(torso,butter,2.06,1.83,1.45,.37);
 for(let i of [-1,1])for(let j of [-1,1]){
   wheel(torso,brass,.054,.05,i*.72,j*.64,.728);
   box(torso,ink,.067,.013,.012,.005,i*.72,j*.64,.757).rotation.z=.73;
 }
 cyl(torso,ink,.51,.34,0,1.01,0);
 hoop(torso,red,.55,.10,0,1.01,0);
 wheel(torso,pine,.729,.12,0,0,.756);tor(torso,cream,.635,.09,0,0,.83);
 wheel(torso,ink,.55,.11,0,0,.853);tor(torso,metal,.51,.035,0,0,.91);
 const aperture=group(torso,0,0,.92);
 for(let j=0;j<20;j++){
  let ang=TAU*j/20;
  box(aperture,j%5?brass:cream,.025,.085,.035,.011,.624*sin(ang),.624*cos(ang),0).rotation.z=-ang
 }
 const arms=[];
 for(const i of [-1,1]){
   const pivot=group(torso,i*1.05,.31,0);
   orb(pivot,pine,.31);
   const joint=group(pivot,i*.09,-.12,0);cyl(joint,ink,.164,1,0,-.49,0);
   for(let k=0;k<7;k++)hoop(joint,k%2?brass:butter,.167,.052,0,-.13*k,0);
   cyl(joint,cream,.25,.23,0,-.98,0);hoop(joint,red,.22,.042,0,-.95,0);
   orb(joint,red,.32,0,-1.22,0);orb(joint,red,.157,-i*.208,-1.13,.17);
   arms.push(pivot)
 }
 const head=group(torso,0,2.016,0);
 box(head,cream,2.91,1.75,1.66,.48);
 box(head,pine,2.53,1.39,.36,.18,0,0,.71);
 box(head,mat(ink,.26),2.41,1.28,.39,.195,0,0,.752);
 const eyes=[];
 for(let i of [-1,1]){
   let ear=group(head,i*1.423,0,0); ear.rotation.y=PI/2*i;
   wheel(ear,pine,.49,.18);wheel(ear,red,.414,.23,0,0,.115);
   tor(ear,cream,.22,.045,0,0,.236);wheel(ear,butter,.115,.038,0,0,.24);
   const eye=group(head,i*.523,.088,.96);
   box(eye,white,.223,.421,.073,.036).scale.x=.88;
   for(const s of [-1,1])orb(eye,white,.099,0,.174*s,0).scale.z=.038;
   eyes.push(eye);
   orb(head,rose,.11,i*.79,-.165,.958).scale.set(.135,.069,.028);
 }
 tube(head,cream,[[-.16,-.133,.967],[-.09,-.21,.967],[0,-.227,.967],[.09,-.21,.967],[.16,-.133,.967]],.03);
 const key=group(head,0,.86,0);cyl(key,pine,.276,.12,0,.04,0);hoop(key,butter,.218,.046,0,.104,0);
 cyl(key,metal,.08,.44,0,.25,0);
 for(let i of [-1,1])tor(key,metal,.237,.077,i*.236,.56,0);
 const b=ball(stage,.433);
 const bg=[];
 for(let j=0;j<12;j++){
   const i=j%2?1:-1, p=group(stage,i*(2.6+(j%3)*.62),0,-1-(j%5)*1.62);
   box(p,[aqua,rose,cream,red][j%4],.92,.92,.92,.13,0,.46,0);p.rotation.y=j*.6;
   if(j%2)orb(p,[blue,wood,red][j%3],.41,0,1.33,0);
   bg.push(p)
 }
 return t=>{
   let s=sin(TAU*t*.8),tilt=back?ease(t,.24,1.6):ease(t,1,2.25);
   torso.position.y=1.62+.037*s-.16*pressure(t-(back?1.875:4.375),.21);
   head.rotation.z=(back?1:-1)*(.08+.17*sin(t*2.35))*(1-ease(t,3.6,4.61));
   head.rotation.y=.18*sin(t*1.56+.25);
   head.rotation.x=back?-.25+.46*tilt:.04+.19*tilt;
   key.rotation.y=.39+t*1.1+TAU*ease(t,.43,2.8);
   eyes.forEach((e,j)=>{
     const blink=a=>exp(-pow((t-a)/.066,2));
     e.scale.y=1-.96*Math.max(blink(.62),blink(2.23),blink(3.8),back&&j?exp(-pow((t-3.12)/.19,2)):0);
     e.position.y=.1+ (back?.13-.22*tilt:-.14*tilt)+.032*s;
     e.position.x=(j?1:-1)*.523+.067*sin(t*2);
   });
   const grab=back?ease(t,.62,1.8)-ease(t,3.9,4.55):0;
   arms.forEach((p,j)=>{
     let i=j?1:-1;p.rotation.order='YXZ';
     p.rotation.y=-i*.45*grab;
     p.rotation.z=i*(.31+.19*sin(t*4+j)+.63*ease(t,3.71,4.45))*(1-grab);
     p.rotation.x=-.27-grab*1.34-.32*ease(t,3.8,4.4);
   });
   aperture.rotation.z=t*.74+ease(t,2.7,4.33)*5;
   const pop=pow(clamp((t-4.125)/.875),2);
   b.position.set(0,torso.position.y+.21*pop,.96+(back?5.91:6.43)*pop);
   if(back){
     const u=clamp(t/1.875);
     b.position.y+=.21+5.5*(1-u*u)+1.39*Math.max(0,(t-1.875)*(2.565-t));
     b.position.z+=.52;
   }
   b.rotation.set(t*1.26+.68*pop,0,-.49+t*.63+pop*4.3);
   let zoom=back?.16+.57*ease(t,2.5,4.7):.44*(1-ease(t,0,1.6))+.78*ease(t,2.64,4.83);
   let x=(back?-1:1)*(2.4-2.4*ease(t,0,3.91));
   view(x,4.3-2.36*ease(t,2.77,4.78)+(back?1.5*(1-tilt):0),8,0,back?2.65-.77*ease(t,3,4.44):2.54+.63*zoom-1.42*ease(t,2.85,4.8),.38,5.15-zoom*3.12,.035*s*(1-ease(t,0,1.25)));
 }
}
window.init=(w,h)=>{
 setup(w,h);
 let scene=-1,pose;
 return time=>{
  let id=Math.min(6,Math.floor(time/5));
  if(id!==scene){
    if(stage){world.remove(stage)}
    stage=group(world); scene=id;
    pose=[()=>bot(false),()=>rail(),()=>dial(),()=>keys(),()=>pins(),()=>bot(true),()=>title()][id]();
  }
  pose(time-id*5);
  post.children[0].material.uniforms.f.value=2*Math.tan(cam.fov*PI/360);
  gpu.setRenderTarget(target);gpu.render(world,cam);
  gpu.setRenderTarget(null);gpu.render(post,screen);
 }
}
function rail(){
 set(0x29b5aa);
 const path=z=>1.15*sin(.71*z-.4),yaw=z=>Math.atan(.8165*cos(.71*z-.4));
 const b=ball(stage,.43),rotations=[],flowers=[];
 let q=new T.Quaternion();
 for(let k=0;k<=300;k++){
   let z=k/15-10,dx=path(z)-path(z-1/15);
   if(k>0)q.premultiply(new T.Quaternion().setFromAxisAngle(V(1/15,0,-dx).normalize(),Math.hypot(1/15,dx)/.396));
   rotations.push(q.clone());
 }
 for(let i of [-1,1]){
   const pts=Array.from({length:181},(_,k)=>{
    const z=k/6-15,a=yaw(z);
    return [path(z)+i*.3*cos(a),1.025-.027*z,z-i*.3*sin(a)]
   });
   tube(stage,cream,pts,.092,350);
   tube(stage,blue,pts.map(([x,y,z])=>[x,y-.105,z]),.099,350);
 }
 for(let k=0;k<38;k++){
   const z=(k-19)*.76,g=group(stage,path(z),0,z);g.rotation.y=yaw(z);
   box(g,k%3?wood:butter,1.04,.195,.32,.055,0,.795-.027*z,0);
   if(k%2===0){
     const ht=.74-.027*z;
     cyl(g,pine,.177,ht,0,ht/2,0);
     cyl(g,butter,.344,.12,0,.06,0);hoop(g,cream,.294,.045,0,.12,0);
   }
   for(const i of [-1,1])wheel(g,metal,.048,.03,i*.4,.8-.027*z,.16);
 }
 for(let k=0;k<18;k++){
   let i=k%2?1:-1,z=k*1.65-14;
   let x=path(z)+i*(1.68+.54*abs(sin(k)));
   const g=group(stage,x,0,z);
   if(k%3===1){
     const h=1+.5*cos(k); cyl(g,wood,.105,h,0,h/2,0);
     cyl(g,cream,.33,.16,0,.08,0);
     const head=group(g,0,h,0);head.rotation.x=-.71;
     const petals=group(head);flowers.push([petals,k]);
     for(let j=0;j<7;j++){
       const leaf=group(petals);leaf.rotation.z=j*TAU/7;
       orb(leaf,k%2?rose:cream,1,0,.36,0).scale.set(.152,.267,.109);
     }
     orb(head,butter,.21,0,0,.064)
   }else{
     box(g,k%3?red:blue,.83,.76,.79,.16,0,.38,0).rotation.y=k;
     orb(g,k%3?butter:spots,.363,0,1.07,0);
   }
 }
 for(let k=0;k<70;k++){
  const z=(k%35-17)*.82,x=(k<35?-1:1)*(2.7+.52*sin(k*3.1));
  cyl(stage,k%3?pine:cream,.087,.035,x,0,z);
 }
 return t=>{
    let z=t*4-10,x=path(z),y=1.025+sqrt(.522*.522-.09)-.027*z;
    b.position.set(x,y,z);b.quaternion.copy(rotations[Math.round(t*60)]);
    for(let [p,k] of flowers)p.rotation.z=k+1.6*t+(k%2?-1:1)*ease(z,k*1.65-15,k*1.65-13)*3;
    const r=ease(t,0,.64),v=ease(t,3.8,5);
    view(x+1.35*sin(t*1.48),6.7+2*cos(t*1.57),z+4.1-2.3*v,x*.94,y-.11*r,z+.17*r,.44+r*(3.65+.48*sin(1.73*t))-v*2.05,.17*sin(t*1.61));
 }
}
function dial(){
 set(0xfa858f);
 const turn=group(stage),b=ball(stage,.43),dots=[],rings=[];
 cyl(stage,blue,2.87,.41,0,.204,0);hoop(stage,ink,2.84,.069,0,.19,0);
 cyl(stage,cream,2.79,.19,0,.45,0);
 hoop(stage,butter,2.69,.082,0,.558,0);cyl(stage,pine,2.55,.18,0,.531,0);
 for(let j=0;j<64;j++){
   const a=TAU*j/64,p=group(turn);p.rotation.y=a;
   box(p,j%4?cream:butter,j%4?.027:.081,.045,j%4?.113:.23,.012,0,.624,2.364);
 }
 for(let j=0;j<24;j++){
   const g=group(turn);g.rotation.y=j*TAU/24;
   const bead=orb(g,[red,cream,butter,rose][j%4],.169,0,.79,1.998);dots.push(bead)
 }
 for(let k=0;k<5;k++){
   const r=1.66-k*.268,p=group(stage,0,.63,0);rings.push(p);
   hoop(p,[blue,rose,aqua,butter,red][k],r,.135);
   for(let j=0;j<3;j++){
     const q=group(p);q.rotation.y=j*TAU/3;
     orb(q,cream,.056,0,.129,r);
   }
 }
 cyl(stage,metal,.5,.23,0,.691,0);
 for(let k=0;k<6;k++){
   const a=TAU*k/6,p=group(stage,3.5*cos(a),.06,3.5*sin(a));p.rotation.y=-a;
   box(p,k%2?wood:cream,.7,.28,1.2,.12);cyl(p,k%2?blue:pine,.216,.11,0,.16,0)
 }
 return t=>{
    const u=ease(t,0,1.42),v=ease(t,3.6,5);
    turn.rotation.y=t*1.34+.58*sin(t*2.3);
    for(let [j,g] of rings.entries()){
      const r=1.66-j*.268;
      g.rotation.y=(j%2?-1:1)*(1.7*t+.42*j);
      g.position.y=.647+.16*(1+sin(j*1.2+t*6.28))*u+.53*v;
      g.rotation.z=sin(t*4+j*.86)*(.19*u-.16*v)/r;
    }
    dots.forEach((d,j)=>{d.position.y=.766+.38*pow(.5+.5*sin(j*TAU/8+t*TAU*1.6),3)});
    let hop=1-abs((t/.625)%2-1);
    b.position.y=1.236+1.04*hop*(2-hop)+2.21*v;
    b.rotation.set(.52*t,.32*t,t*2.35);
    const arcAngle=.88*sin(t*1.04);
    const range=4.5-3.15*ease(t,1.28,4.85);
    view(range*sin(arcAngle),9.2,range*cos(arcAngle),0,1.06+.38*(b.position.y-1)+1.36*v,0,1.53+5.31*u-1.18*ease(t,2.36,3.84)-3.71*v,.1*sin(t*2)+t*.17)
 }
}
// Contact times are integers on a 60 fps clock, also read by score.py.
const keyFrames=[19,56,94,131,169,206,244,281];
const hits=keyFrames.map(x=>x/60);
function arc(t,times){
  let i=times.filter(x=>x<=t).length-1;
  if(i<0)return [-1,clamp(t/times[0]),1-(t/times[0])**2];
  let u=clamp((t-times[i])/((times[i+1]??(times[i]+.625))-times[i]));
  return [i,u,4*u*(1-u)]
}
function flicks(){
 const pop=group(stage);
 for(let j=0;j<8;j++){
  const ray=group(pop);ray.rotation.y=j*TAU/8;
  const s=orb(ray,j%2?cream:butter,.038,0,0,.51);s.castShadow=false;
 }
 return (age,x,y,z)=>{
   pop.position.set(x,y,z);pop.visible=age>=0&&age<.275;
   if(!pop.visible)return;
   const u=age/.275,amp=sin(PI*u);
   for(let ray of pop.children){
     const m=ray.children[0];m.position.z=.4+.48*(1-(1-u)**2);
     m.position.y=amp*.25;m.scale.set(.042*amp,.042*amp,.159*amp)
   }
 }
}
function keys(){
 set(0xffdc9c);
 const sparks=flicks(),bars=[],b=ball(stage,.38),cols=[red,0xff7c23,butter,0x95d452,aqua,pine,blue,lilac];
 for(let i of [-1,1]){
   box(stage,wood,.26,.44,10.14,.11,i*1.07,.24,0);
   for(let j of [-1,1])orb(stage,pine,.249,i*1.07,.22,4.76*j);
 }
 for(let j=0;j<8;j++){
   const p=group(stage,0,.647,(j-3.5)*1.12);bars.push(p);
   let len=4.15-j*.16;
   box(p,cols[j],len,.353,1.008,.132);
   for(let i of [-1,1]){
     const x=i*(len/2-.36);
     cyl(p,ink,.118,.028,x,.189,0);
     orb(p,metal,.10,x,.215,0).scale.y=.065;
     box(p,cream,.032,.02,.121,.01,x-i*.27,.179,0);
   }
   for(let k=0;k<j+1;k++)cyl(p,cream,.032,.026,(k-j/2)*.14,.175,-.322);
 }
 for(let j=0;j<14;j++){
   const x=(j%2?-1:1)*(2.74+.38*sin(j)),z=.87*j-5.7;
   let p=group(stage,x,0,z);p.rotation.y=.51*j;
   if(j%3){
     cyl(p,[blue,aqua,red][j%3],.36,.44,0,.22,0);hoop(p,cream,.32,.044,0,.44,0);
     cyl(p,butter,.115,.084,0,.49,0);
   }else box(p,spots,.73,.77,.75,.1,0,.384,0);
 }
 return t=>{
   const [i,u,h]=arc(t,hits);
   bars.forEach((p,j)=>{
     const v=pressure(t-hits[j],.116);p.position.y=.647-.126*v;p.rotation.z=.078*v*(j%2?1:-1);
   });
   const start=i<0,offset=start?u-1:i+u;
   let z=(offset-3.5)*1.12;
   const x=.49*sin(offset*PI*.5);
   const v=i<0?0:pressure(t-hits[i],.116);
   sparks(i<0?-1:t-hits[i],.49*sin(i*PI*.5),.88,(i-3.5)*1.12);
   b.position.set(x,1.204+(start?1.64:1.38)*h-.14*v,z);
   b.rotation.set(t*3.1,.32*t,-t*1.24);
   let k=squash(i<0?-1:t-hits[i],.068);b.scale.set(k.x,k.y,k.x);
   const zoom=ease(t,0,.8), pan=ease(t,2.49,4.98);
   view(3.07*cos(t*.71),9.42-1.47*sin(.89*t),z+4.96,.48*x,1.81+.21*h,z,2.95+2.84*zoom-2.26*pan,-.31+.37*pan);
 }
}
function pins(){
 set(0x104e62);
 const peg=[],b=ball(stage,.435),field=contactField('dot',1,0,7),pitch=.465;
 const coords=[[-2,-2],[2,-1],[-1,2],[1,0]],times=[.625,1.875,3.125,4.375];
 const colors=[pine,aqua,butter,cream,rose,red,blue];
 for(let j=-13;j<=13;j++)for(let i=-9;i<=9;i++){
   const x=i*pitch,z=j*pitch;
   const g=group(stage,x,0,z),color=colors[Math.floor(Math.hypot(i-1,j)*.96)%colors.length];
   const cap=cyl(g,color,.179,.94,0,-.40,0);
   const top=orb(g,color,.18,0,.06,0);top.scale.y=.069;
   hoop(g,color,.153,.027,0,.066,0);
   peg.push({i,j,g});
 }
 return t=>{
   let [i,u,h]=arc(t,times);
   let [x,z]=coords[Math.max(0,i)], [nx,nz]=coords[Math.min(3,i+1)];
   let xx=pitch*mix(x,nx,u),zz=pitch*mix(z,nz,u);
   const age=i<0?-1:t-times[i], active=new Map();
   if(i>=0)for(let m of field(age*.54))active.set((m.x+x)*100+(m.y+z),m.size);
   const swing=ease(t,3.54,4.99);
   for(const q of peg){
     const d=Math.hypot(q.i-x,q.j-z);
     const delay=d*.089;
     const lift=(active.get(q.i*100+q.j)||0)*.41+.62*pressure(age-delay,.196)*(d<1?-.14:1)*Math.max(.15,1-d/11);
     q.g.position.y=.22+lift;
   }
   const contact=pressure(age,.196);
   b.position.set(xx,.784+(i<0?1.9:i===3?3.6:2)*h-.073*contact,zz);
   b.rotation.set(t*2.44,.26*t,2.3*t+.8);
   let sq=squash(age,.058);b.scale.set(sq.x,sq.y,sq.x);
   const az=1.12*cos(t*1.23),rad=3.6-2.52*swing;
   view(rad*sin(az)+xx,8.5+sin(t),rad*cos(az)+zz,xx,.9+1.19*h+1.29*swing,zz,3.2+1.96*ease(t,0,.76)-3.22*swing,-.16*t);
 }
}
function letterP(){
 const p=new T.Shape();
 p.moveTo(-.566,-.713);p.quadraticCurveTo(-.566,-.833,-.443,-.833);p.lineTo(-.208,-.833);p.quadraticCurveTo(-.089,-.833,-.089,-.713);p.lineTo(-.089,-.271);p.lineTo(.028,-.271);
 p.bezierCurveTo(.83,-.271,.83,.829,.028,.829);
 p.lineTo(-.443,.829);p.quadraticCurveTo(-.566,.829,-.566,.71);p.closePath();
 const hole=new T.Path();hole.absarc(.008,.286,.198,0,TAU,true);p.holes.push(hole);return p;
}
function letterO(){
 const p=new T.Shape();p.absellipse(0,0,.654,.837,0,TAU,false,0);
 const h=new T.Path();h.absellipse(0,0,.277,.454,0,TAU,true,0);p.holes.push(h);return p;
}
function star(){
 const p=new T.Shape();
 for(let i=0;i<10;i++){
  const a=i*PI/5+PI/2,r=i%2?.535:1;
  p[i?'lineTo':'moveTo'](r*cos(a),r*sin(a));
 }
 p.closePath();return p
}
function raised(p,s,c,d,b,x,y,z){
 const o=mesh(p,new T.ExtrudeGeometry(s,{depth:d,bevelSegments:6,curveSegments:36,bevelThickness:b,bevelSize:b}),c,x,y,z);o.rotation.x=-PI/2;return o;
}
function title(){
 set(0x203ac0);
 const flakes=flicks(),letters=[],base=[-1.81,-.394,1.027],cols=[butter,cream,aqua];
 if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error('Invalid name');
fs.mkdirSync(dir+'proof',{recursive:true});
const times=[.625,1.25,1.875,2.5];
 const b=ball(stage,.30),decor=[];
 for(let j=0;j<3;j++){
   let p=group(stage,base[j],0,0);
   raised(p,j===1?letterO():letterP(),cols[j],.31,.058,0,.057,0);
   letters.push(p);
 }
 for(let j=0;j<12;j++){
   const a=j*TAU/12+.078;
   let p=group(stage,2.91*sin(a),0,3.29*cos(a));decor.push(p);
   if(j%3===0){raised(p,star(),j%2?rose:butter,.35,.082,0,.08,0).scale.setScalar(.46)}
   else if(j%3===1){hoop(p,j%2?red:cream,.339,.12,0,.124,0);orb(p,j%2?butter:rose,.135,0,.133,0)}
   else {box(p,j%2?barber:spots,.685,.684,.686,.092,0,.342,0);p.rotation.y=a}
 }
 return t=>{
   const [i,u,h]=arc(t,times),p=[...base,2.116];
   let x=i<0?mix(-2.28,p[0],u):mix(p[i],p[Math.min(3,i+1)],u);
   let z=i<0?-.26:mix([-.26,-.62,-.26,.596][i],[-.62,-.26,.596,.596][i],u);
   const age=i<0?-1:t-times[i],r=i===3?.36:i<0?3.4:1.42;
   const drop=i<2?0:i===2?u:1;
   flakes(age,p[i]||0,i===3?.11:.46,[-.26,-.62,-.26,.596][i]||0);
   const rebound=age-.625;
   b.position.set(x,.72+r*h-.42*drop+(i===3?.137*Math.max(0,4*rebound/.39*(1-rebound/.39)):0),z);
   b.rotation.set(1.53+Math.min(3.125,t)*2.5,0,-2.25*Math.min(3.125,t));
   letters.forEach((l,j)=>{
     const time=times[j];
     const inshot=land(t,time-.65,time,.64);
     l.position.y=-.03*pressure(t-time,.143);
     l.scale.set(Math.max(.001,inshot),Math.max(.001,inshot-.22*pressure(t-time,.112)),Math.max(.001,inshot));
     l.rotation.y=(1-inshot)*.48+.092*pressure(t-time,.15);
   });
   decor.forEach((g,j)=>{
      const v=land(t,1.43+(j%4)*.2,2.38+(j%4)*.2,.61);
      g.scale.setScalar(Math.max(.001,v*(.79+.107*sin(j+4*t))));
      g.rotation.y=t*.48+j*1.86;
   });
   const open=ease(t,0,1.64), close=ease(t,2.2,4.75),look=(1-open)*.91;
   const from=1-ease(t,0,.51);
   view(x*look+.36*(1-close),8.1,2.54-1.43*close,x*look,1.18*(1-open)+.29+2.44*from,z*look,3.86+3.47*open-.54*close-2.78*from,-.095*(1-open)+.036*(1-close))
 }
}
