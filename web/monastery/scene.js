// AI-Model: claude-opus-5-6, gpt-6.3-astra, gemini-neon
// Living 3D monastery connected to the real Orans prayer engine.
import * as T from "../vendor/three.js"
import { api, connect } from "../client.js"
import { date } from "../settings.js"
import { finishSignIn } from "../source.js"
import {
  HOME_AGENTS,
  MAX_AGENTS,
  captionFor,
  courtyardWeatherCraft,
  courtyardWeatherRest,
  courtyardWeatherStroll,
  linkSpacing,
  plural,
  residentForAgent,
  separateGroup,
  steerAround,
} from "./bridge.js"
import { createDrawer } from "./drawer.js"
import { createPrayerView } from "./prayers.js"

let engineState = null
let engineConnected = false
let engineProblem = ""
let engineOffline = ""
let engineBusy = false
let currentLang = "en"
let langSynced = false
let lastEngineAgents = null
let userResizedMonastery = false

// Solid obstacles for pairwise separation so walkers never get nudged into walls or desks.
const ABBEY_WALLS = [
  [-5.25, -16.1, -4.75, -4.5], [4.75, -16.1, 5.25, -4.5],
  [-7.75, -14.1, -7.25, -4.45], [7.25, -14.1, 7.75, -4.45],
  [-7.05, -1.85, -6.55, 1.55], [-7.05, 3.65, -6.55, 7.05],
  [6.55, -1.85, 7.05, 1.55], [6.55, 3.65, 7.05, 7.05],
  [-16.1, -4.75, -10.55, -4.25], [-8.45, -4.75, -7.45, -4.25],
  [7.45, -4.75, 8.45, -4.25], [10.55, -4.75, 16.1, -4.25],
  [-4.85, -4.75, -1.25, -4.25], [1.25, -4.75, 4.85, -4.25],
  [-16.1, -2.05, -6.65, -1.55], [6.65, -2.05, 16.1, -1.55],
  [-9.45, 7.15, -1.55, 7.55], [1.55, 7.15, 9.45, 7.55],
  [-0.65, 0.75, 0.65, 2.05], [-14.55, -8.25, -13.45, -7.65],
]
function segHitsBox(x0, z0, x1, z1, w) {
  let t0 = 0, t1 = 1
  const dx = x1 - x0, dz = z1 - z0
  for (const [p, q] of [[-dx, x0 - w[0]], [dx, w[2] - x0], [-dz, z0 - w[1]], [dz, w[3] - z0]]) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false
    } else {
      const r = q / p
      if (p < 0) {
        if (r > t1) return false
        if (r > t0) t0 = r
      } else {
        if (r < t0) return false
        if (r < t1) t1 = r
      }
    }
  }
  return t0 <= t1
}
function abbeySegClear(x0, z0, x1, z1) {
  if (x1 < -15.7 || x1 > 15.7 || z1 < -15.5 || z1 > 12.6) return false
  for (const w of ABBEY_WALLS) if (segHitsBox(x0, z0, x1, z1, w)) return false
  return true
}
function abbeyClear(c, x, z) {
  return abbeySegClear(c ? c.x : x, c ? c.z : z, x, z)
}
const COURT_WALLS = [
  [-2.05, -6.45, 2.05, -4.9],
  [-7.45, -4.65, -6.05, 3.05],
  [6.05, -4.65, 7.45, 3.05],
  [-7.45, 6.1, 5.85, 6.5],
  [-7.75, -5.65, -7.25, 1.95],
  [7.25, -5.65, 7.75, 1.95],
  [-7.75, 5.15, -7.25, 6.45],
  [7.25, 5.15, 7.75, 6.45],
  [-7.45, -6.45, -2.45, -5.95],
]
function courtClamp(c, x, z) {
  const h = c.at
  return [Math.max(h.x - 5.65, Math.min(h.x + 5.65, x)), Math.max(h.z - 4.75, Math.min(h.z + 5.75, z))]
}
function courtSegClear(c, x0, z0, x1, z1) {
  const ox = c.at.x, oz = c.at.z
  for (const w of COURT_WALLS) if (segHitsBox(x0 - ox, z0 - oz, x1 - ox, z1 - oz, w)) return false
  return true
}
function courtClear(c, x, z) {
  return courtSegClear(c, c ? c.x : x, c ? c.z : z, x, z)
}

const S=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.1,440),R=new T.WebGLRenderer({antialias:true,alpha:false});document.body.append(R.domElement); R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;S.background=new T.Color(0x0c1022);S.fog=new T.FogExp2(0x182043,.026);
const {sin,cos,PI,min,max,pow,abs}=Math, tau=PI*2, ease=n=>.5-.5*cos(PI*min(1,max(0,n))),pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))-ease((t-c)/(d-c));let seed=28;const rand=()=>((seed=seed*16807%2147483647)/2147483647)
function at(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}const group=(...a)=>at(a[0],new T.Group(),...a.slice(1)),stage=group(S),props=group(S),cube=new T.BoxGeometry(),materials={},geoms={};
function mat(c){return materials[c]??=(typeof c==='string'?new T.MeshBasicMaterial({color:parseInt(c,16)}):new T.MeshStandardMaterial({color:c,roughness:.77}))}
function mesh(p,geom,x,y,z,c){let m=at(p,new T.Mesh(geom,mat(c)),x,y,z);m.castShadow=typeof c!=='string';m.receiveShadow=true;return m}
function box(p,x,y,z,w,h,d,c){let m=mesh(p,cube,x,y,z,c);m.scale.set(w,h,d);return m}
function pillar(p,x,y,z,w,h,r,c,n=8){return mesh(p,geoms[[w,h,r,n]]??=new T.CylinderGeometry(w,r,h,n),x,y,z,c)}
function cut(p,x,y,z,w,h,d,b,c){let key='b'+[w,h,d,b];if(!geoms[key]){let s=new T.Shape(),a=w/2-b,j=h/2-b,r=b*.58; s.moveTo(-a+r,-j);for(let [u,v] of [[a-r,-j],[a,-j+r],[a,j-r],[a-r,j],[-a+r,j],[-a,j-r],[-a,-j+r]])s.lineTo(u,v);s.closePath();geoms[key]=new T.ExtrudeGeometry(s,{depth:d-2*b,steps:1,bevelThickness:b,bevelSize:b,bevelSegments:1}).center()}return mesh(p,geoms[key],x,y,z,c)}
function beam(p,x1,y1,x2,y2,z,w,d,c){let m=box(p,(x1+x2)/2,(y1+y2)/2,z,w,Math.hypot(x1-x2,y1-y2),d,c);m.rotation.z=-Math.atan2(x2-x1,y2-y1);return m}
function texture(shadow){let a=document.createElement('canvas');a.width=a.height=128;let c=a.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);for(let i=0;i<=20;i++){let f=i/20;g.addColorStop(f,`rgba(255,255,255,${shadow?Math.pow(1-f*f,3):Math.pow(1-f,4)})`)}c.fillStyle=g;c.fillRect(0,0,128,128);return new T.CanvasTexture(a)}
const emberMap=texture(false),groundMat=new T.MeshBasicMaterial({map:texture(true),color:0x0c0915,transparent:true,opacity:.82,depthWrite:false}),plane=new T.PlaneGeometry();function shadow(p,x,z,w,h=w,y=.025){let m=at(p,new T.Mesh(plane,groundMat),x,y,z);m.scale.set(w,h,1);m.rotation.x=-PI/2;return m}
function bloom(p,x,y,z,size,color=0xff8a26,opacity=.58){let l=at(p,new T.Sprite(new T.SpriteMaterial({map:emberMap,blending:T.AdditiveBlending,color,opacity,depthWrite:false,transparent:true})),x,y,z);l.scale.setScalar(size);return l}
const lamp=(p,x,y,z,color,power,r)=>at(p,new T.PointLight(color,power,r,2),x,y,z)
const stone=0x39384b,dark=0x191925,slab=0x54526a,trim=0x9f7451,gold=0xf5aa45,brass=0xbd742d,oak=0x4f2430,ash=0x272032,night=0x172447,cream=0xffdd94
const hemi=at(S,new T.HemisphereLight(0xb2c7ff,0xcc9c96,1.04));const sun=at(S,new T.DirectionalLight(0xffdaa0,1.7),-4,10,5);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-23,right:23,top:19,bottom:-19,near:.2,far:60});sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00028;sun.shadow.normalBias=.05;sun.shadow.radius=2.5;const rim=at(S,new T.DirectionalLight(0x739aff,1.1),1,4,-6)

function diamond(p,x,y,z,r,c){box(p,x,y,z,r,.98*r,.032,c).rotation.z=PI/4}
function cross(p,x,y,z,s){const q=group(p,x,y,z);q.scale.setScalar(s);box(q,0,0,0,.155,1.73,.14,brass);box(q,0,.28,0,1.09,.155,.14,brass);box(q,0,0,.08,.06,1.71,.02,cream);box(q,0,.28,.081,1.06,.06,.02,cream);diamond(q,0,.28,.11,.18,gold);for(let a of [-1,1])diamond(q,.54*a,.28,.07,.16,gold);diamond(q,0,.86,.07,.16,gold);diamond(q,0,-.86,.07,.16,gold)}

const flames=[];function candle(p,x,y,z,h,r=.047){let a=group(p,x,y,z);pillar(a,0,h/2,0,r,h,r,0xffdd91);pillar(a,0,h+.014,0,.01,.045,.01,ash);let flame=group(a,0,h+.084,0);pillar(flame,0,0,0,.005,.18,.056,'ffbf46',6);pillar(flame,0,-.044,0,.04,.089,.032,'fffddd',6);bloom(flame,0,.01,0,1.45);bloom(flame,0,0,0,.5,0xffb647,.87);flames.push(flame);return flame}

// AI-Model: claude-opus-5-6, gpt-6.3-astra (windows, altar)
// The place: chapel, scriptorium, refectory, dormitory, workshop, garth, garden and bell tower. Open towards the viewer, like a doll's house.
const CZ=-9.6,wood=0x7a4a2c,woodD=0x4c2c22,woodL=0xa06b3d,linen=0xe2d3b0,leafG=0x55733f,leafD=0x35523a,leafL=0x86a04c,soil=0x4a3028,wallC=0x827966,wallD=0x484044,capC=0xb2a386;
const fires=[],lanterns=[];
function fire(x,y,z,s=1,on=1){const f={x,y,z,s,on,k:on,p:rand()*9};fires.push(f);return f}
function taper(p,x,y,z,h,r=.05){p.updateWorldMatrix(true,false);const v=new T.Vector3(x,y+h+.1,z).applyMatrix4(p.matrixWorld);pillar(p,x,y+h/2,z,r,h,r,0xffdd91);return fire(v.x,v.y,v.z)}
const waxen=[];function wax(p,x,y,z,h,r=.05){p.updateWorldMatrix(true,false);const v=new T.Vector3(x,y,z).applyMatrix4(p.matrixWorld),f=fire(v.x,v.y+h+.1,v.z);waxen.push({x:v.x,y:v.y,z:v.z,h,r,f,left:.55+rand()*.45});return f}
function floor(x0,x1,z0,z1,cs,y=0,sz=1){const nx=Math.round((x1-x0)/sz),nz=Math.round((z1-z0)/sz),a=(x1-x0)/nx,b=(z1-z0)/nz;box(stage,(x0+x1)/2,y-.13,(z0+z1)/2,x1-x0,.16,z1-z0,dark);for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)box(stage,x0+a*(i+.5),y-.045,z0+b*(j+.5),a-.035,.09,b-.035,cs[Math.floor(rand()*cs.length)])}
const caps=[],solid=[];function wallX(x0,x1,z,h,t=.4){caps.push([(x0+x1)/2,h+.13,z,x1-x0+.1,t+.14]);solid.push([x0,0,z-t/2,x1,h+.13,z+t/2]);box(stage,(x0+x1)/2,h/2,z,x1-x0,h,t,wallC);box(stage,(x0+x1)/2,h+.06,z,x1-x0+.1,.14,t+.14,capC);box(stage,(x0+x1)/2,.14,z,x1-x0,.28,t+.12,wallD)}
function wallZ(x,z0,z1,h,t=.4){caps.push([x,h+.13,(z0+z1)/2,t+.14,z1-z0+.1]);solid.push([x-t/2,0,z0,x+t/2,h+.13,z1]);box(stage,x,h/2,(z0+z1)/2,t,h,z1-z0,wallC);box(stage,x,h+.06,(z0+z1)/2,t+.14,.14,z1-z0+.1,capC);box(stage,x,.14,(z0+z1)/2,t+.12,.28,z1-z0,wallD)}
function post(x,z,h){caps.push([x,h+.15,z,.74,.74]);solid.push([x-.3,0,z-.3,x+.3,h+.15,z+.3]);box(stage,x,h/2,z,.56,h,.56,wallC);box(stage,x,h+.07,z,.74,.16,.74,capC);box(stage,x,.17,z,.7,.34,.7,wallD)}
function table(x,z,w,d,h=.72){box(stage,x,h,z,w,.12,d,woodL);box(stage,x,h-.1,z,w-.16,.1,d-.12,woodD);for(let a of[-1,1])for(let b of[-1,1])box(stage,x+a*(w/2-.13),(h-.1)/2,z+b*(d/2-.13),.14,h-.1,.14,woodD)}
function bench(x,z,w,d,h=.42){box(stage,x,h,z,w,.1,d,wood);for(let s of[-1,1]){if(w>d)box(stage,x+s*(w/2-.18),h/2,z,.12,h,d-.06,woodD);else box(stage,x,h/2,z+s*(d/2-.18),w-.06,h,.12,woodD)}}
const ball=(p,x,y,z,r,c)=>mesh(p,geoms['ball'+r]??=new T.IcosahedronGeometry(r,1),x,y,z,c);
function windowSmall(x,z){box(stage,x,1.95,z+.2,1.02,1.5,.1,slab);const w=group(panes,x,0,z+.27);box(w,0,1.95,0,.78,1.26,.05,'1f4289');for(let i=0;i<3;i++)for(let s of[-1,1])diamond(w,s*.19,1.53+i*.41,.04,.24,(i+s)%2?'5286c6':'d7864c');box(stage,x,1.95,z+.32,.05,1.3,.05,slab);box(stage,x,1.95,z+.32,.82,.05,.05,slab)}
const panes=group(S),floorCloister=[0x827764,0x746957,0x958572],boards=[0x6b4430,0x734b33,0x603c2c],tiles=[0x6e4a49,0x7a5450,0x624249];

// ground and rock
const pines=[];let ground;
// Built after the walls, in abbey.js.

// Chapel
floor(-5,5,-16,-4.5,[0x464355,0x57556a,0x625e70]);const ch=group(stage,0,0,CZ);
box(ch,0,.012,1.25,2.7,.02,7.6,0x721935);for(let s of[-1,1]){box(ch,s*1.2,.028,1.25,.05,.01,7.6,brass);for(let j=0;j<7;j++)box(ch,s*1.02,.026,-2+j*1.1,.12,.01,.12,brass).rotation.y=PI/4}
for(let i=0;i<3;i++){box(ch,0,.11+i*.22,-4.95-i*.26,9.7,.22,4.9-i*.52-.6,i%2?stone:slab);box(ch,0,.191+i*.22,-2.79-i*.39,9.7,.034,.04,trim)}
for(let j=-1;j<=1;j++){
 const w=group(ch,j*3.12,0,-6.28),g=group(panes,j*3.12,0,-6.28+CZ);box(w,0,4.0,-.42,3.3,8,.65,0x3c3a58);box(w,0,1.03,0,3.11,2,.4,stone);box(w,0,2.05,.09,3.1,.14,.58,slab);
 for(let x of[-.6,.6]){box(g,x,3.65,.025,1.03,3.17,.11,'1f4289');for(let i=0;i<8;i++){let y=2.3+i*.403;diamond(g,x,y,.092,.28,i%3?'5286c6':'d7864c');for(let s of[-1,1]){diamond(g,x+s*.318,y+.2,.103,.223,i%2?'305b9b':'24396f');beam(w,x-.49*s,y-.12,x+.49*s,y+.51,.135,.036,.04,night)}}
 for(let s of[-1,1]){beam(w,x+.54*s,5.2,x+.4*s,5.58,.1,.12,.18,slab);beam(w,x+.4*s,5.58,x,6.04,.1,.12,.18,slab);beam(w,x+.55*s,2.05,x+.55*s,5.25,.1,.088,.2,stone)}
 for(let m=0;m<12;m++)box(g,x,5.24+m*.056,.011,1-.083*m,.071,.05,'3766aa')}
 for(let s of[-1,1]){beam(w,1.37*s,5,1.14*s,5.83,.21,.17,.25,stone);beam(w,1.14*s,5.83,.66*s,6.54,.21,.17,.25,stone);beam(w,.66*s,6.54,0,7.04,.21,.17,.25,stone);box(w,1.55*s,4,.4,.44,8,.84,stone);for(let n of[1,1.3,4.7,4.92,5.22,7.8])box(w,1.55*s,n,.41,.62,.17,.94,n==4.92?trim:slab)}
 diamond(w,0,6.35,.145,.45,brass);diamond(g,0,6.35,.184,.33,'a5d9ff');beam(w,-1.8,7.95,0,9.3,-.35,.3,.95,wallD);beam(w,1.8,7.95,0,9.3,-.35,.3,.95,wallD);for(let k=0;k<6;k++)box(w,0,8.05+k*.2,-.42,3-k*.53,.21,.6,0x3c3a58)
}
cross(ch,0,9.95,-6.7,.62);
wallZ(-5,-15.9,-4.5,1.5);wallZ(5,-15.9,-4.5,1.5);for(let s of[-1,1]){for(let z of[-12.4,-8.6])post(s*5,z,2.5);post(s*5,-4.6,2.5);wallX(s>0?1.25:-4.8,s>0?4.8:-1.25,-4.5,.5);post(s*1.25,-4.5,1.5)}
box(ch,0,1.22,-4.54,3.5,1.14,1.28,oak);box(ch,0,1.89,-4.54,3.8,.22,1.53,cream);box(ch,0,1.47,-3.77,1.1,1.12,.043,0x79172b);cross(ch,0,1.49,-3.714,.48);box(ch,0,2,-4.51,1.1,.04,1.56,0x79172b);cross(ch,0,3.04,-4.75,1.2);
const altar=[];for(let s of[-1,1]){for(let i=0;i<5;i++)altar.push(wax(ch,s*(.78+.23*i),2,-4.56+rand()*.38,.27+rand()*.55,.07));
 // choir stalls: a long bench, a tall back and a rail of votive lights
 box(stage,s*3.72,.42,-8.4,.5,.1,6.6,wood);box(stage,s*4.05,.75,-8.4,.12,1.5,6.6,woodD);box(stage,s*4.05,1.53,-8.4,.2,.1,6.7,woodL);for(let i=0;i<7;i++)box(stage,s*3.95,.75,-11.6+i*1.07,.24,1.5,.08,wood);
 for(let i=0;i<7;i++)altar.push(wax(stage,s*4.5,1.62-.0,-5.6-i*.95,.1+rand()*.2,.045));box(stage,s*4.5,1.56,-8.4,.24,.06,6.6,brass);
 for(let i=0;i<3;i++){pillar(ch,s*(3.3+i*.42),.76,-3.6,.13,.2,.16,brass);altar.push(wax(ch,s*(3.3+i*.42),.8,-3.6,.5+.28*i,.07))}}

// Scriptorium
floor(-16,-7.6,-14,-4.5,boards);wallX(-16.2,-7.4,-14,5.7);wallZ(-16.1,-14,-4.5,1.5);wallZ(-7.5,-14,-4.5,1.1);wallX(-16.1,-10.5,-4.5,.5);wallX(-8.5,-7.5,-4.5,.5);for(let x of[-10.5,-8.5])post(x,-4.5,1.4);post(-16.1,-4.5,1.7);
const books=[0x8e2b30,0x2f5d85,0x3b7a5c,0xc09043,0x6b4777,0xb4a37e,0x9c5530];
for(let k=0;k<3;k++){const x=-14.8+k*2.05;box(stage,x,1.25,-13.65,1.96,2.5,.12,woodD);for(let s of[-1,1])box(stage,x+s*.96,1.25,-13.4,.1,2.5,.6,wood);for(let y of[.08,.68,1.28,1.88,2.5])box(stage,x,y,-13.4,1.96,.09,.62,wood);for(let r=0;r<3;r++){let q=x-.84;while(q<x+.78){const w=.09+rand()*.09,h=.32+rand()*.16;if(rand()>.12)box(stage,q+w/2,.13+r*.6+h/2,-13.38,w-.012,h,.38,books[Math.floor(rand()*7)]);q+=w}}}
for(const x of[-14.3,-11.9]){box(stage,x,.42,-7.95,1.2,.84,.62,wood);const d=box(stage,x,.93,-8,1.4,.09,.92,woodL);d.rotation.x=-.2;const p=box(stage,x,.995,-8.02,.84,.03,.6,linen);p.rotation.x=-.2;for(let i=0;i<5;i++){const l=box(stage,x-.2+(i%2)*.02,1.024+.02*(2-i),-7.86-i*.085+.0,.3,.008,.02,0x93471f);l.rotation.x=-.2}pillar(stage,x+.58,1.0,-7.8,.07,.12,.08,0x2b2b45);taper(stage,x-.58,.96,-7.75,.3,.05);box(stage,x,.3,-9.55,.7,.1,.5,woodD)}
table(-13.2,-5.7,3.2,.9);for(let i=0;i<3;i++){const c=pillar(stage,-15.4+.21*(i%2)-.1,.12+(i>1?.18:0),-10.6+(i>1?.02:0),.1,.9,.1,linen);c.rotation.x=PI/2}
box(stage,-9.5,.012,-8,1.3,.02,5,0x34506b);

// Refectory
floor(7.6,16,-14,-4.5,tiles);wallX(7.4,16.2,-14,4.1);wallZ(16.1,-14,-4.5,1.5);wallZ(7.5,-14,-4.5,1.1);wallX(7.5,8.5,-4.5,.5);wallX(10.5,16.1,-4.5,.5);for(let x of[8.5,10.5])post(x,-4.5,1.4);post(16.1,-4.5,1.7);
box(stage,9,1.3,-13.7,2.2,2.6,.7,0x554a58);box(stage,9,.75,-13.33,1.4,1.3,.1,'120a10');box(stage,9,1.52,-13.3,1.75,.2,.34,capC);box(stage,9,3.2,-13.8,1.1,2.4,.6,0x554a58);box(stage,9,4.45,-13.8,1.3,.16,.8,capC);for(let i=0;i<4;i++)fire(8.62+i*.25,.42+.1*(i%2),-13.2,2.1);pillar(stage,9,.62,-12.95,.42,.48,.32,0x2a2734,10);pillar(stage,9,.87,-12.95,.4,.03,.4,0xb5763a,10);for(let s of[-1,1])box(stage,9+s*.5,.5,-12.95,.06,1,.06,iron0());function iron0(){return 0x302431}
for(const z of[-7.2,-11]){table(12.7,z,5.6,.95);bench(12.7,z-1.16,5.4,.5);bench(12.7,z+1.16,5.4,.5);for(const x of[11.8,13.6])taper(stage,x,.78,z,.3,.05)}
for(let i=0;i<3;i++)pillar(stage,15.4,.4,-13.2+i*.0-(-i*.86),.3,.8,.34,wood,10);

// Bell tower between chapel and refectory
solid.push([5.3,0,-8.1,7.2,10.9,-5.9],[-5,0,-16.6,5,8,-15.9]);{const x=6.25,z=-7;box(stage,x,3.2,z,1.9,6.4,2.2,wallC);box(stage,x,.2,z,2.1,.4,2.4,wallD);for(let y of[2.4,4.6,6.45])box(stage,x,y,z,2.1,.16,2.4,capC);box(stage,x,1.0,z+1.1,1,1.9,.08,0x1b1626);for(let a of[-1,1])for(let b of[-1,1])box(stage,x+a*.8,7.5,z+b*.95,.32,2.1,.32,wallC);box(stage,x,8.6,z,2.2,.2,2.5,capC);spire(x,8.72,z,2.42,3.2);box(stage,x,8.2,z,1.5,.14,.14,woodD)}
cross(stage,6.25,12.24,-7,.45);const bell=group(S,6.25,8.15,-7);{pillar(bell,0,-.16,0,.1,.2,.12,brass);pillar(bell,0,-.46,0,.24,.46,.4,gold,14);pillar(bell,0,-.74,0,.4,.14,.52,brass,14);ball(bell,0,-.86,0,.1,0x302431)}
const rope=box(S,6.25,1.5,-5.5,.045,2.6,.045,0xd9b27a);box(stage,6.25,2.82,-5.68,.3,.1,.4,woodD);

// Dormitory
floor(-16,-6.8,-1.8,7,boards);wallX(-16.2,-6.7,-1.8,.95);wallZ(-16.1,-1.8,7,1.2);wallZ(-6.8,-1.8,1.6,.9);wallZ(-6.8,3.6,7,.9);wallX(-16.2,-6.7,7,.45);for(let z of[1.6,3.6])post(-6.8,z,1.4);for(let z of[-1.8,7])post(-16.1,z,1.6);
const beds=[],hump=(d,o)=>{const q=[[-.62,-.02],[-.6,.2],[-.5,.46],[-.34,.66],[-.14,.75],[.14,.75],[.34,.66],[.5,.46],[.6,.2],[.62,-.02]],sh=new T.Shape();q.forEach(([x,y],i)=>sh[i?'lineTo':'moveTo'](x*(1+o),y+(y>0?o:0)));sh.closePath();return new T.ExtrudeGeometry(sh,{depth:d,steps:1,bevelEnabled:true,bevelThickness:.09,bevelSize:.07,bevelOffset:-.07,bevelSegments:2})},humpG=hump(1.12,0),foldG=hump(.12,.045);
for(let i=0;i<12;i++){const x=-15.25+1.42*(i%6),z=i<6?1.15:6.55,c=[0x7f3342,0x355b7d,0x3f7363,0x8a6a35][(i*3)%4];box(stage,x,.24,z-1.12,1.14,.18,2.36,wood);box(stage,x,.5,z-2.27,1.2,.95,.1,woodD);box(stage,x,.38,z-1.1,1.06,.16,2.2,linen);box(stage,x,.5,z-1.86,.8,.14,.5,cream);const folded=box(S,x,.53,z-.3,1.08,.16,.55,c),cover=group(S,x,.46,z-1.16);mesh(cover,humpG,0,0,0,c);mesh(cover,foldG,0,0,-.02,cream);cover.visible=false;beds.push({x,z,folded,cover})}
box(stage,-11.6,.012,2.7,7.6,.02,.95,0x4e3a5e);

// Workshop
floor(6.8,16,-1.8,7,tiles);wallX(6.7,16.2,-1.8,.95);wallZ(16.1,-1.8,7,1.2);wallZ(6.8,-1.8,1.6,.9);wallZ(6.8,3.6,7,.9);wallX(6.7,16.2,7,.45);for(let z of[1.6,3.6])post(6.8,z,1.4);for(let z of[-1.8,7])post(16.1,z,1.6);
pillar(stage,10.4,.25,1.05,.7,.5,.8,0x554a58,10);for(let i=0;i<5;i++)fire(10.05+i*.17,.32,1.72,1.3);pillar(stage,10.4,.72,1.05,.66,.5,.5,0x302431,12);pillar(stage,10.4,.98,1.05,.6,.03,.6,0xf0d492,12);
for(let k=0;k<3;k++){const x=12.4+k*1.35;for(let s of[-1,1])box(stage,x+s*.56,.95,-1.15,.09,1.9,.09,woodD);box(stage,x,1.86,-1.15,1.3,.09,.12,wood);}
table(13.5,3.35,2.6,.95);for(let i=0;i<5;i++)pillar(stage,12.55+i*.25,.96,3.5,.07,.36+.05*(i%3),.07,0xffe2a0);box(stage,14.3,.85,3.35,.62,.16,.5,0xe9b85a);box(stage,13.9,.83,3.15,.3,.08,.3,brass);
for(const[x,z,h]of[[15.2,5.9,.62],[15.2,5.0,.62],[15.15,5.5,1.2]]){box(stage,x,h-.31,z,.84,.58,.8,wood);box(stage,x,h-.03,z,.9,.06,.86,woodL)}for(let i=0;i<5;i++)pillar(stage,15,1.36,5.2+i*.14,.05,.4,.05,0xffe9b4);
box(stage,8.1,.35,6.3,1.5,.7,.6,woodD);for(let i=0;i<4;i++)ball(stage,7.6+i*.33,.8,6.3,.17,0xe2ad4f);

// Corridor, cloister walk and garth
floor(-16,16,-4.3,-2,floorCloister);floor(-6.6,-4,-2,7.1,floorCloister);floor(4,6.6,-2,7.1,floorCloister);floor(-4,4,4.9,7.1,floorCloister);
box(stage,0,-.06,1.45,8,.14,6.9,0x4d6b3f);for(let i=0;i<120;i++){const x=rand()*7.4-3.7,z=rand()*6.2-1.6;if(abs(x)<.8||Math.hypot(x,z-1.4)<1.6)continue;box(stage,x,.09,z,.05,.1+rand()*.14,.05,rand()<.5?leafL:leafG);if(rand()<.22)ball(stage,x,.24,z,.06,[0xf2dfa8,0xd8574c,0x9c86cc][i%3])}
for(let i=0;i<9;i++)box(stage,(rand()-.5)*.2,.02,4.6-i*.78+(i>2&&i<6?0:0),1,.05,.62,i>2&&i<6?0x8d849a:0x7c748b);for(let i=0;i<14;i++){const a=i*tau/14;box(stage,sin(a)*1.55,.02,1.4+cos(a)*1.55,.6,.05,.6,0x7c748b).rotation.y=a}
{pillar(stage,0,.38,1.4,.72,.76,.78,wallC,10);pillar(stage,0,.79,1.4,.8,.1,.8,capC,10);pillar(stage,0,.85,1.4,.58,.02,.58,0x24507a,10);for(let s of[-1,1])box(stage,s*.68,1.35,1.4,.12,1.2,.12,woodD);box(stage,0,1.92,1.4,1.7,.1,.14,wood);for(let s of[-1,1]){const r=box(stage,0,2.18,1.4+s*.33,1.9,.08,.8,0x6a4358);r.rotation.x=s*.62}}
{pillar(stage,-2.75,.95,-.1,.17,1.9,.28,wood);for(const[x,y,z,r]of[[-2.75,2.35,-.1,.98],[-3.35,2.1,.2,.66],[-2.15,2.05,.15,.66],[-2.7,2.95,-.3,.7],[-2.9,2.0,.45,.52]])ball(stage,x,y,z,r,r>.9?leafG:r>.68?leafL:leafD);for(let i=0;i<9;i++){const a=i*2.4;ball(stage,-2.75+cos(a)*.86,2.2+.3*sin(i*3),-.1+sin(a)*.86+.2,.1,0xd65238)}}
bench(2.9,-.55,1.7,.42);bench(-2.7,3.5,1.7,.42);
for(const x of[-4,4])for(let i=0;i<5;i++){const z=-1.9+i*1.7;pillar(stage,x,.62,z,.1,.95,.12,capC);box(stage,x,1.14,z,.36,.12,.36,slab)}
for(const x of[-4,4])box(stage,x,.12,1.5,.34,.24,7,wallD);for(const s of[-1,1]){box(stage,s*2.4,.12,4.95,3.2,.24,.34,wallD);box(stage,s*2.4,.12,-1.95,3.2,.24,.34,wallD);for(let i=0;i<2;i++)for(const z of[4.95,-1.95]){pillar(stage,s*(1.1+i*1.4),.62,z,.1,.95,.12,capC);box(stage,s*(1.1+i*1.4),1.14,z,.36,.12,.36,slab)}}
const LP=[[-4,-1.95],[4,-1.95],[4,4.95],[-4,4.95],[-6.35,-4.05],[6.35,-2.35],[-1.6,7.2],[1.6,7.2]];
for(const[x,z]of LP){pillar(stage,x,.85,z,.055,1.7,.085,0x302431);box(stage,x,1.72,z,.34,.06,.34,brass);box(stage,x,2.18,z,.4,.07,.4,brass);pillar(stage,x,2.3,z,.02,.2,.22,brass,4);for(let a of[-1,1])for(let b of[-1,1])box(stage,x+a*.15,1.95,z+b*.15,.025,.42,.025,brass);lanterns.push(fire(x,1.9,z,1.5,0))}

// Garden
for(const s of[-1,1]){wallX(s>0?1.6:-9.4,s>0?9.4:-1.6,7.35,.4,.3)}box(stage,0,-.03,9.8,1.6,.08,5.2,0x7a6a5c);
const rows=[];for(const s of[-1,1])for(let k=0;k<3;k++){const z=8.7+k*1.75;box(stage,s*4.9,.1,z+.5,6.5,.24,.08,wood);box(stage,s*4.9,.1,z-.5,6.5,.24,.08,wood);rows.push({x:s*4.9,z,type:(k+(s>0?1:0))%3,wet:0,grow:Array.from({length:9},()=>.35+rand()*.4)})}
for(const x of[-10.4,-11.5]){for(let i=0;i<4;i++)pillar(stage,x,.35+i*.2,9.4,.3-.06*i+.06,.2,.42-.06*i,0xd6a655,10);box(stage,x,.12,9.4,.9,.24,.9,wood);box(stage,x,.42,9.82,.16,.12,.05,'1a1018')}
// join everything that never moves
const batches={};
const abbeyG=group(S);function join(root,basic){root.updateMatrixWorld(true);const by=new Map();root.traverse(o=>{if(o.isMesh){const k=o.geometry.uuid+!!o.material.isMeshBasicMaterial;(by.get(k)||by.set(k,[]).get(k)).push(o)}});const m=basic?new T.MeshBasicMaterial({color:0xffffff}):new T.MeshLambertMaterial({color:0xffffff}),dim=new T.MeshBasicMaterial({color:0xffffff});
 for(const objs of by.values()){const b=objs[0].material.isMeshBasicMaterial,i=new T.InstancedMesh(objs[0].geometry,basic?m:b?dim:m,objs.length);abbeyG.add(i);i.castShadow=!b&&!basic;i.receiveShadow=!basic;i.frustumCulled=false;objs.forEach((o,n)=>{i.setMatrixAt(n,o.matrixWorld);i.setColorAt(n,o.material.color)})}S.remove(root);return m}

// AI-Model: gpt-6.3-astra
// The abbey on the pass. All buildings keep the same footprints and thresholds.
function spire(x,y,z,w,h){
 const roof=pillar(stage,x,y+h/2,z,.028,h,w*.707,0x294047,4);roof.rotation.y=PI/4;
 box(stage,x,y,z,w,.13,w,0x23323c);
 for(let s of [-1,1])beam(stage,x+s*w*.5,y,x,y+h,z,.055,.055,0x976135);
}
// A pair of ribs, also used on the open sides of the cloister.
function ogive(p,x,y,z,r,h,d,c){
 for(let s of [-1,1]){let a=x+s*r,b=y;for(let i=1;i<=5;i++){
  const u=i/5,l=x+s*r*(1-u*u),m=y+h*(1.38*u-.38*u*u);
  beam(p,a,b,l,m,z,d,d*1.38,c).scale.y+=.035;a=l;b=m;
 }}
}
const lampWindows=[];
function lancet(p,g,x,y,z,r,h,hue){
 box(p,x,y+h*.5,z,r*2+.14,h+.23,.16,0x24202a);
 const glass=group(g,x,y,z+.095);box(glass,0,h/2,0,r*2,h,.04,hue);
 for(let i=0;i<9;i++)box(glass,0,h+(i+.5)*r*.14,0,2*r*(1-(i/9)**1.55),r*.15,.04,hue);
 for(let s of [-1,1])box(p,x+s*r,y+h*.5,z+.12,.116,h,.19,slab);
 for(let i=0;i<3;i++)diamond(glass,0,(i+.45)*h/3,.04,min(h/3,r)*.68,i===1?'e78e37':'ffe497');
 box(p,x,y+h*.54,z+.165,.046,h*1.16,.06,night);box(p,x,y-.11,z+.12,2*r+.38,.15,.5,capC);
 ogive(p,x,y+h,z+.12,r,r*1.27,.122,slab);
}
function pier(x,z,h,w=.5){
 solid.push([x-w*.5,0,z-w*.5,x+w*.5,h+.15,z+w*.5]);caps.push([x,h+.1,z,w+.16,w+.14]);
 box(stage,x,h/2,z,w,h,w,wallD);box(stage,x,h*.5,z+w*.46,w*.6,h,w*.35,wallC);
 for(let y of [.24,h*.56,h-.28,h])box(stage,x,y,z,w+.2,.15,w+.2,capC);
}
{
 const saved=seed; seed=441;
 // Broken edge of the plateau, with an outcrop for the burial ground.
 const edge=[[-17,-16],[-12,-18],[-7,-17],[-4,-20],[3,-19],[7,-16],[14,-17],[17,-15],[18,-11],[20,-9],[18.7,-5],[21,-1],[19,5],[20,8],[17,8.9],[16,11.3],[12,10.9],[10,13.8],[6,13.6],[4,15],[.9,14],[-3,15.3],[-5,14.2],[-10,14.6],[-11,12.8],[-16,13],[-18,11],[-20,10],[-19.3,4],[-21,3],[-20,-1],[-23,-4],[-21,-9],[-21,-13]];
 const shape=new T.Shape(edge.map(([x,z])=>new T.Vector2(x,-z)));
 ground=at(S,new T.Mesh(new T.ShapeGeometry(shape),new T.MeshLambertMaterial({color:0x546336})),0,-.175);ground.rotation.x=-PI/2;ground.receiveShadow=true;
 const crag=new T.CylinderGeometry(1,.72,1,6,1),pineG=new T.CylinderGeometry(.015,1,1,7),rock=[0x373c40,0x28323b,0x555451,0x44484a];
 function pine(x,z,h){
  pines.push([x,z,h]);box(stage,x,h*.12,z,.17,h*.3,.17,woodD);
  for(let i=0;i<4;i++){
   const b=mesh(stage,pineG,x,h*(.29+i*.192),z,[0x152f2b,0x1b3933,0x21483a,0x34593f][i]);
   b.scale.set(h*(.236-.042*i),h*.405,h*(.236-.042*i));b.rotation.y=rand()*3;
  }
 }
 for(let k=0;k<edge.length;k++){
  const [x,z]=edge[k],[a,b]=edge[(k+1)%edge.length],n=Math.ceil(Math.hypot(a-x,b-z)/1.38);
  const tris=new T.BufferGeometry();tris.setAttribute('position',new T.Float32BufferAttribute([x,-.176,z,a,-.176,b,a,-17,b,x,-.176,z,a,-17,b,x,-17,z],3));tris.computeVertexNormals();mesh(stage,tris,0,0,0,rock[0]);
  for(let i=0;i<n;i++){
   const u=i/n,X=x+(a-x)*u,Z=z+(b-z)*u;
   for(let j=0;j<2;j++){
    const s=1+j*.079,r=1+rand()*.91,h=14+rand()*8,Y=j?-1.65-rand()*4:-.16-rand()*.62;
    const m=mesh(stage,crag,X*s,Y-h/2,Z*s,rock[Math.floor(rand()*4)]);m.scale.set(r,h,r);m.rotation.y=rand()*6;
   }
   if(abs(X)>2.1){for(let l=0;l<4;l++){
    const xx=X*.96+rand()*.42-.21,zz=Z*.96+rand()*.42-.21;
    const tuft=box(stage,xx,-.08,zz,.065,.16+rand()*.26,.08,l%2?0x8e903c:leafG);tuft.rotation.z=rand()-.5;
   }}
  }
 }
 for(const [x,z,h] of [[-18.6,-11,6.8],[-20,-10,4.2],[-18.1,-7.8,4.5],[-20,-6.4,6.3],[-21.5,-4.3,3.9],[-18,-5,2.8],[-17,-14.4,5.8],[-13,-16,6.2],[-8,-16,4],[-6,-15.8,6.6],[6.3,-15.4,4.4],[10.4,-15.2,4.4],[15,-15,6],[16.9,-13,4.8],[17.6,-10,7.7],[18.8,-8.6,5.5],[17.6,-6.6,3.8],[18.8,-2.6,2.7],[18,-1.9,5.6],[19.6,-.4,4.2],[17.6,2,3.4],[18,5.6,4.7],[17.6,7.6,2.8],[15.5,9.6,3.3],[13.7,9.7,2.6],[-18,5.8,3.2],[-16.7,10.5,2.7],[-14,11.6,1.9],[-12.2,11.8,2.3]])pine(x,z,h);
 // A path of worn slabs leads down to the bridge; its parapets have partly fallen.
 for(let i=0;i<39;i++){
  const z=12.6+i*.64,y=-.12-max(0,i-2)*.24;
  box(stage,0,y-.21,z,2.05,.49,.633,i%2?wallC:wallD);
  for(let s of [-1,1])if(i%5!==4)box(stage,s*1.03,y+.1,z,.32,i%5?.43:.9,.64,wallC);
 }
 for(let i=0;i<6;i++){const z=14+i*4.48;box(stage,0,-8-i*.84,z,2,15.56-i*1.68,1,wallD)}
 // Leaning stones and votive lanterns among yews, outside the dormitory.
 for(let i=0;i<13;i++){
  const x=i<9?-19.5+i%3*1.23:-15.8+(i-9)*1.04,z=i<9?-1.6+Math.floor(i/3)*2.2:8.3+rand()*.62;
  const g=group(stage,x,-.16,z);g.rotation.y=rand()*.38-.19;g.rotation.z=rand()*.14-.07;
  const h=.65+rand()*.5;box(g,0,.075,.54,.75,.18,1.5,wallD);box(g,0,.19,.52,.68,.085,1.44,wallC);
  box(g,0,h*.5,0,i%3?.18:.55,h,.18,capC);box(g,0,h*.72,0,.64,.15,.2,capC);
  if(i%3===0)cross(g,0,h*.68,.125,.26);if(i%4===2)taper(g,.15,.23,.64,.19);
 }
 // High library, low hall, and lancets in the west wall.
 for(let i=0;i<4;i++){
  const x=-15.08+i*2.16;ogive(stage,x,4.6,-13.72,1.04,1.18,.19,wallD);
  for(let s of [-1,1])lancet(stage,panes,x+s*.406,3.04,-13.7,.326,1.46,s<0?'df8442':'f7ba59');
  diamond(panes,x,5.21,-13.56,.3,'ffd77b');lampWindows.push([x,3.97,-13.46,1.5]);
 }
 for(let i=0;i<=4;i++)pier(-16.16+i*2.16,-13.84,5.88,.34);
 for(let i=0;i<3;i++){
  const x=11.05+i*1.92;lancet(stage,panes,x,1.5,-13.72,.56,1.72,i===1?'75a9bd':'ffb953');lampWindows.push([x,2.61,-13.52,1.02]);
 }
 for(let x of [7.53,10.03,13.92,16.06])pier(x,-13.84,4.4,.4);
 for(let s of [-1,1]){
  const x=16.1*s,p=group(stage,x,0,0),g=group(panes,x,0,0);p.rotation.y=g.rotation.y=-s*PI/2;
  const spring=s>0?2.64:3.5;
  for(let i=0;i<4;i++){
   const z=-13.72+i*3.06; pier(x,z,spring+.24);
   if(i<3){ogive(p,(z+1.53)*s,spring,0,1.53,1.78,.28,wallC);ogive(p,(z+1.53)*s,spring,.14,1.32,1.52,.09,capC)}
  }
  for(let i=0;i<3;i++){
   const z=-1.72+i*4.25; pier(x,z,s<0?3.18:2.7);
   if(i<2)ogive(p,(z+2.125)*s,s<0?3.1:2.62,0,2.125,1.94,.25,wallC);
  }
  // Chapel flying buttresses. Ribs are clear above the choir, never over the aisle.
  const wing=group(stage,s*5,0,0);wing.rotation.y=-s*PI/2;
  for(let i=0;i<2;i++){
   const z=-14.24+i*3.78;ogive(wing,z*s,3.12,0,1.93,2.33,.26,wallC);ogive(wing,z*s,3.13,-.15,1.76,2.07,.088,capC);
  }
  for(let z of [-12.4,-8.6]){pier(s*5,z,3.6);spire(s*5,3.75,z,.87,1.17)}
  pier(s*5,-15.88,8.48,.77);spire(s*5,8.57,-15.88,1.14,2.13);
  beam(stage,s*5,6.7,s*6.77,3.22,-15.42,.5,.6,capC);pier(s*6.75,-15.42,3.36);
  // Open cloister walk, stone arcade around the well.
  const arcade=group(stage,s*4,0,0);arcade.rotation.y=-s*PI/2;
  for(let i=0;i<4;i++)ogive(arcade,s*(-1.05+i*1.7),1.15,0,.85,.99,.14,capC);
  for(let i=0;i<2;i++)ogive(stage,s*(1.8+i*1.45),1.15,-1.95,.736,.97,.14,capC);
 }
 // A tall asymmetrical turret at the end of the library, a slate roof behind the parapet.
 {const x=-15.74,z=-14.98;
  for(let i=0;i<3;i++)pillar(stage,x,1.3+2.53*i,z,1.14,2.55,1.19,wallC,8);
  for(let y of [3.65,6.1,7.59])pillar(stage,x,y,z,1.35,.22,1.25,capC,8);
  pillar(stage,x,9.67,z,.028,4.1,1.48,0x244049,8);cross(stage,x,12.02,z,.47);
  for(let x1 of [-.42,.42])lancet(stage,panes,x+x1,6.36,z+1.08,.236,.74,'f3aa46');
  for(let s of [-1,1])box(stage,-11.35,6.28,z+s*.63,7.98,.19,1.94,0x30494a).rotation.x=s*.79;
 }
 // Chimney, finials and carved arch around the brass bell.
 box(stage,9,4.74,-13.8,1.08,1.38,.68,wallD);box(stage,9,5.48,-13.8,1.42,.21,1.02,capC);
 for(let s of [-1,1]){ogive(stage,6.25,7.96,-7+s*.95,.8,.72,.15,capC);for(let q of [-1,1])spire(6.25+.89*s,8.74,-7+q, .4,.97)}
 for(let i=0;i<3;i++){
  const x=(i-1)*3.12;ogive(stage,x,5.08,-15.31,1.43,2.23,.122,capC);
  for(let s of [-1,1]){beam(stage,x+s*1.68,8.06,x,9.48,-15.85,.124,.21,capC);box(stage,x+1.43*s,7.72,-15.46,.18,1.4,.26,capC)}
 }
 seed=saved;
}
// The gilt rim catches the light even when the tower is in shadow.
pillar(bell,0,-.766,0,.506,.061,.54,'ffce69',14);pillar(bell,0,-.35,0,.237,.047,.283,'ffd982',14);
bloom(bell,0,-.6,.34,2.64,0xffaa30,.72);

const colors=[[0xad2533,0x5c1529,0xec583a],[0x22579e,0x192f66,0x5394d7],[0x1f786e,0x0c3a44,0x51ada2],[0x76457f,0x401d50,0xab6d9a],[0xd69745,0x67332a,0xffd974],[0xc7b890,0x765341,0xffefc2]];
const raw=[];
function monk(x,z,dir,k,task,scale,kind,id,traits){let [cloth,deep,light]=colors[k],base=group(props,x,0,z);base.rotation.y=dir;base.scale.setScalar(scale);shadow(base,0,0,1.77,1.34,.028);let body=group(base,0,.12,0),chest=group(body,0,.58,0),head=group(chest,0,.599,0),hands=group(chest,0,.02,.32),feet=[],eyes=[],arms=[];
 for(let s of [-1,1]){feet.push(cut(base,.192*s,.12,.082,.292,.2,.46,.041,0x261c26));let arm=group(chest,.339*s,.116,.069);arms.push(arm);cut(arm,0,0,.42,.265,.273,.83,.048,cloth);box(arm,0,0,.809,.273,.28,.058,deep);box(arm,0,0,.748,.273,.28,.026,gold)}
let skirt=group(body),bits=[];if(kind===0){
 // flared cassock and stole
 pillar(skirt,0,.31,0,.375,.592,.515,deep,8).rotation.y=PI/8;pillar(skirt,0,.069,0,.514,.04,.518,brass,8).rotation.y=PI/8;box(skirt,0,.29,.413,.272,.526,.043,cloth).rotation.x=-.225;
 cut(chest,0,-.006,0,.706,.55,.63,.05,cloth);cut(chest,0,-.149,0,.743,.071,.67,.022,brass);cut(chest,0,.208,0,.884,.174,.73,.056,deep);cut(chest,0,.239,0,.865,.129,.756,.048,light);diamond(chest,0,.138,.386,.12,gold);
 // Helm, cowl and shadowed face
 cut(head,0,.123,-.04,1.114,.966,.956,.113,cloth);cut(head,0,.105,-.332,.974,.855,.523,.112,deep);cut(head,0,.117,.39,.987,.802,.205,.089,deep);cut(head,0,.119,.46,.901,.737,.115,.046,light);cut(head,0,.115,.497,.84,.676,.105,.045,0x100e20);cut(head,0,.11,.53,.77,.61,.061,.025,'090a15');
 for(let s of [-1,1]){let eye=group(head,s*.173,.111,.569);eyes.push(eye);cut(eye,0,0,0,.091,.209,.026,.012,'ffda74');box(eye,0,.039,.018,.048,.092,.008,'fffacd');bloom(eye,0,0,.043,.393,0xff9a24,.43);box(head,s*.511,.284,.253,.045,.047,.246,brass)}
 box(head,0,.49,.502,.1,.025,.026,cream);box(head,0,.49,.503,.022,.112,.027,gold);box(head,0,.603,-.063,.052,.013,.702,deep);box(head,0,.157,-.598,.042,.545,.027,brass)
}
// AI-Model: gpt-6.3-astra
const black='080a11',wax=0xf5dfb7, iron=0x302431;
function eyeAt(x,y,z,w,h,slant=0){let e=group(head,x,y,z);eyes.push(e);box(e,0,0,0,w,h,.019,'ffcf64').rotation.z=slant;box(e,0,.011,.013,w*.62,h*.56,.012,'fff5b9').rotation.z=slant;bloom(e,0,0,.036,.38,0xff9e24,.35)}
function pin(p,x,y,z,r,c){return mesh(p,geoms['ball'+r]??=new T.IcosahedronGeometry(r,1),x,y,z,c)}
function ring(p,x,y,z,r,t,c,n=40){return mesh(p,new T.TorusGeometry(r,t,6,n),x,y,z,c)}
function fabric(p,levels,c,fold=0,n=16){let points=[],faces=[];for(let [j,[y,a,b,z=0,w=0]] of levels.entries()){for(let i=0;i<n;i++){let angle=i*tau/n,mag=1+fold*(i%2);points.push(a*sin(angle)*mag,y+w*cos(angle),z+b*cos(angle)*mag);if(!j)continue;let u=n*j+i,l=n*j+(i+1)%n;faces.push(u-n,l-n,l,u-n,l,u)}}let geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(points,3));geom.setIndex(faces);geom=geom.toNonIndexed();geom.computeVertexNormals();const m=mesh(p,geom,0,0,0,c);m.userData.levels=levels;return m}
if(kind===1){
 // Square blocks, woollen scarf and a short veil
 for(let [y,w,h,d,c] of [[.09,.96,.14,.76,deep],[.18,.92,.06,.73,gold],[.29,.86,.17,.71,cloth],[.43,.8,.15,.69,deep]])box(skirt,0,y,0,w,h,d,c)
 box(chest,0,-.068,0,.79,.5,.64,cloth);box(chest,0,-.142,0,.81,.082,.65,deep);box(chest,0,.12,0,.94,.131,.737,wax);box(chest,0,.048,0,.87,.093,.766,cream);box(chest,-.216,-.152,.37,.169,.441,.076,wax);box(chest,-.216,-.278,.411,.169,.031,.014,brass);box(chest,0,-.043,-.396,.8,.56,.145,deep);box(chest,0,-.295,-.479,.8,.044,.019,brass)
 head.position.y=.527;box(head,0,.08,-.042,1.19,.891,.932,cloth);box(head,0,.575,-.063,.954,.132,.868,cloth);box(head,0,.642,-.15,.65,.087,.623,deep);box(head,0,.12,-.515,1.022,.84,.19,deep);box(head,0,-.345,-.54,.792,.134,.17,deep)
 box(head,0,.079,.445,1.048,.77,.09,wax);box(head,0,.081,.49,.949,.613,.06,black);box(head,0,.073,.493,.793,.718,.064,black)
 for(let s of [-1,1]){eyeAt(.211*s,.058,.54,.121,.174);box(head,s*.531,-.007,.45,.102,.716,.198,deep);box(head,s*.531,-.374,.419,.133,.105,.256,cloth);box(head,s*.577,.286,.403,.084,.193,.26,light);box(head,s*.61,.078,.22,.055,.095,.121,gold);box(head,s*.61,.078,.22,.055,.222,.061,gold);box(head,s*.281,-.117,.54,.121,.045,.018,'b64e33')}
 for(let i=-2;i<=2;i++)box(head,i*.107,.48,.418,.108,.11,.225,i===0?gold:light);box(head,0,.58,.389,.1,.12,.17,gold);box(head,0,.392,.503,.1,.072,.063,gold);box(head,0,.16,-.617,.086,.691,.032,brass);box(head,0,.299,-.617,.356,.083,.034,brass)
}
if(kind===2){
 // Ribbed habit. The seam turns over the crown and drops to the back.
 fabric(skirt,[[.011,.486,.427],[.12,.47,.412],[.61,.272,.27],[.73,.27,.24]],deep,.13,24);fabric(skirt,[[.07,.49,.435],[.098,.48,.431]],brass,.13,24);fabric(skirt,[[.125,.474,.421],[.137,.472,.42]],gold,.13,24)
 cut(chest,0,-.02,0,.643,.576,.57,.061,cloth);fabric(chest,[[-.144,.537,.453,0,-.078],[.156,.443,.389],[.31,.286,.264]],cloth,.03,16);fabric(chest,[[-.15,.552,.468,0,-.078],[-.12,.544,.463,0,-.078]],brass,.027,16);cross(skirt,0,.312,.432,.222);head.position.y=.545
 fabric(head,[[-.326,.555,.498,-.019,-.022],[-.052,.518,.459,-.035],[.337,.47,.427,-.04],[.587,.314,.32,-.089],[.786,.166,.226,-.161],[.921,.061,.118,-.279],[.95,.006,.007,-.406]],cloth,.035,16);
 const path=[[-.401,-.271],[-.396,.065],[-.339,.244],[-.212,.377],[0,.492],[.212,.377],[.339,.244],[.396,.065],[.401,-.271],[.219,-.348],[0,-.387],[-.219,-.348]];
 function aperture(p,f,z,c){let sh=new T.Shape(path.map(([x,y])=>new T.Vector2(f*x,f*y)));let m=mesh(p,new T.ExtrudeGeometry(sh,{depth:.043,bevelEnabled:false}),0,0,z,c);m.rotation.x=-.121;return m}
 aperture(head,1.13,.43,deep);aperture(head,1.065,.48,gold);aperture(head,.99,.515,iron);aperture(head,.914,.54,black)
 for(let s of [-1,1]){eyeAt(s*.145,.029,.605,.06,.169,-s*.056);let veil=cut(head,s*.464,-.254,.124,.102,.592,.573,.044,deep);veil.rotation.z=s*.116;veil.rotation.x=.092;for(let i=0;i<3;i++)pin(head,s*.436,-.328-i*.072,.436,.031,brass)}
 diamond(head,0,.533,.458,.085,cream);for(let s of [-1,1])beam(head,0,.53,.207*s,.413,.452,.026,.026,brass);for(let i=0;i<10;i++)pin(chest,-.356+.038*i,-.12-.21*sin(PI*i/10),.403,.027,i%3===0?gold:0x2c1b19)
}
if(kind===3){
 // A tiny travelling reliquary: enamel shutters, ribbed copper, a pilgrim's halo.
 const enamel=0x163b46,metal=0x593428,blue='60d2c9';
 for(let [y,r,h,c] of [[.092,.463,.173,deep],[.129,.484,.044,brass],[.205,.449,.054,gold],[.387,.408,.35,cloth]])pillar(skirt,0,y,0,r,h,r,c,8).rotation.y=PI/8;
 for(let j=0;j<8;j++){let o=group(skirt);o.rotation.y=j*PI/4;box(o,0,.323,.384,.147,.196,.032,deep);diamond(o,0,.306,.408,.075,brass)}
 cut(chest,0,.026,0,.78,.537,.65,.096,deep);cut(chest,0,.215,0,.927,.176,.798,.066,brass);cut(chest,0,.236,0,.974,.088,.832,.038,gold);cut(chest,0,-.094,0,.767,.112,.674,.035,metal);cross(chest,0,.041,-.368,.152);
 head.position.y=.621;cut(head,0,.099,0,1.018,.848,.817,.075,metal);cut(head,0,.105,.386,.977,.782,.166,.065,brass);cut(head,0,.11,.444,.864,.673,.108,.052,enamel);cut(head,0,.106,.501,.773,.606,.074,.031,black);
 for(let s of [-1,1]){
  eyeAt(s*.159,.106,.55,.077,.181);for(let yy of [-.185,.394])pin(head,s*.401,yy,.494,.03,gold);
  let f=group(head,s*.505,.111,-.002);f.rotation.y=s*PI/2;box(f,0,0,0,.657,.665,.042,gold);box(f,0,0,.017,.579,.607,.038,enamel);diamond(f,0,0,.045,.32,blue);diamond(f,0,0,.067,.216,brass);diamond(f,0,0,.09,.139,cloth);for(let d of [-1,1]){box(f,d*.23,0,.08,.035,.59,.043,brass);box(f,0,d*.25,.08,.614,.036,.043,brass)}
  let wing=group(chest,s*.259,.009,-.298);bits.push(wing);for(let i=0;i<4;i++){let u=group(wing,s*(.113+i*.016),-.081*i,-.085);u.rotation.z=-s*(.712+.286*i);cut(u,0,.265-i*.032,0,.156,.595-i*.066,.071,.029,i===0?cream:wax);box(u,0,.335-i*.041,.042,.021,.334-i*.045,.018,brass)}
 }
 for(let [y,w,h,d,c] of [[-.275,1.01,.068,.884,brass],[.478,1.13,.081,.939,gold],[.544,1.002,.073,.846,deep]])cut(head,0,y,0,w,h,d,.029,c)
 pillar(head,0,.612,0,.29,.145,.641,cloth,4).rotation.y=PI/4;pin(head,0,.703,0,.102,gold);diamond(head,0,.493,.503,.113,gold);diamond(head,0,.493,.533,.065,blue)
 ring(head,0,.258,-.396,.748,.021,'ffcd63');ring(head,0,.258,-.396,.691,.01,brass);for(let i=0;i<16;i++){let a=i*PI/8;let l=i%4===0?.875:.787;beam(head,.67*sin(a),.258+.67*cos(a),l*sin(a),.258+l*cos(a),-.394,.022,.021,cream)}
 cut(head,0,.078,-.42,.854,.67,.071,.029,deep);cross(head,0,.081,-.482,.281);
}
 let palms=[]; for(let s of [-1,1])palms.push(cut(hands,s*(task==='book'?.233:.068),.026,.224,.134,.21,.151,.035,0xffb768));
 let flame,page,book,tray;
 if(task==='book'){book=group(hands,0,.106,.224);book.rotation.x=.62;for(let s of [-1,1]){let leaf=group(book);leaf.rotation.z=.28*s;box(leaf,s*.228,-.036,0,.462,.063,.55,0x971a2a);box(leaf,s*.219,.026,0,.425,.083,.49,cream);for(let i=0;i<5;i++)box(leaf,s*.215,.072,i*.074-.163,.274-(i%3)*.035,.003,.016,0x93471f)}page=group(book,0,.073,0);box(page,.207,0,0,.41,.012,.472,0xffedbd)}
 if(task==='lamp'){tray=group(hands,0,.0,.236);pillar(tray,0,-.08,0,.15,.065,.164,brass);pillar(tray,0,.02,0,.036,.223,.052,gold);pillar(tray,0,.136,0,.164,.041,.12,brass);flame=candle(tray,0,.15,0,.369,.057)}
// AI-Model: gpt-6.3-astra
const {gaze,build,gait,beat,tilt,mark,iris}=traits,home=dir;
base.scale.x*=build;base.scale.z*=build;const onSteps=traits.height||0;base.position.y=onSteps;
const phase=id*1.884,point=kind===2?.624:.593,flourish=group(head),girdle=group(chest),extra=group(hands,0,.03,.261);
head.scale.set(traits.hood,traits.hood,traits.hood);for(let [i,e] of eyes.entries()){e.position.x*=gaze[0];e.scale.x=gaze[1];e.rotation.z=(i?1:-1)*gaze[3];e.traverse(el=>{if(el.isMesh)el.material=mat(iris)})}
if(mark==='glasses'){
 for(let side of [-1,1]){let x=side*.206;ring(flourish,x,.106,point,.174,.022,brass,24);ring(flourish,x,.106,point+.013,.174,.008,cream,24);box(flourish,.43*side,.127,point-.017,.13,.022,.035,gold);box(flourish,.541*side,.127,.337,.026,.033,.435,brass)}
 box(flourish,0,.12,point,.079,.02,.024,cream);for(let m=0;m<6;m++)pin(flourish,.458,.121-.049*m,point-.012,.013,gold)
}
if(mark==='olive'||mark==='poppy'){
 let s=mark==='olive'?1:-1;let a=group(flourish,s*.439,.269,.476);a.rotation.z=-s*.34;box(a,0,.163,0,.022,.47,.026,0x8d683a);
 for(let i=0;i<5;i++){const d=i%2?-1:1;cut(a,d*.055,i*.074,.008,.087,.167,.056,.024,i%2?0x6e9948:0x93b55a).rotation.z=-d*.91}
 if(s<0){for(let i=0;i<6;i++){let theta=i*PI/3;pin(a,.083*sin(theta),.05+.083*cos(theta),.065,.065,0xc92325)}pin(a,0,.05,.117,.057,cream)}else for(let y of [.029,.154,.26])pin(a,-.038,y,.05,.044,0xcd4123)
}
if(mark==='patch'){
 for(let s of [-1,1]){let patch=group(head,.598*s,.055,.04);patch.rotation.y=s*PI/2;patch.rotation.z=-.195;box(patch,0,0,0,.361,.29,.021,0x985734);for(let i=0;i<5;i++)for(let j of [-1,1])box(patch,-.137+.068*i,j*.114,.016,.037,.016,.022,cream)}
 box(flourish,.474,.286,.524,.196,.152,.058,0x503041);for(let j=0;j<3;j++)box(flourish,.412+j*.058,.285,.559,.02,.074,.01,cream).rotation.z=-.49
}
if(mark==='scarf'||mark==='ink'){
 let wool=mark==='scarf'?0x229590:0x76243e;cut(girdle,0,.191,.002,.946,.167,.796,.051,wool);cut(girdle,0,.124,.008,.883,.087,.786,.03,wool);let end=group(girdle,-.27,.192,.399);end.rotation.z=-.137;box(end,0,-.266,0,.198,.562,.067,wool);for(let i=0;i<2;i++)box(end,0,-.46-i*.043,.04,.199,.024,.016,cream);for(let i=0;i<5;i++)box(end,-.08+i*.04,-.57,0,.029,.088,.026,cream);
 if(mark==='ink'){const quill=group(head,-.56,.055,.161);quill.rotation.z=.41;box(quill,0,.291,0,.014,.705,.02,gold);for(let i=0;i<6;i++)box(quill,0,.2+i*.081,0,.124-.014*i,.119,.034,wax).rotation.z=-.27}
}
if(kind===3){
 if(mark==='dawn')for(let w of bits){w.scale.set(1.18,1.14,1)}
 if(mark==='midnight'){for(let w of bits)w.scale.set(.71,.72,1);diamond(head,0,-.193,.55,.061,'90dbe8');for(let q of [-1,1]){let f=group(head,.493*q,-.184,.339);for(let i=0;i<5;i++)pin(f,0,-i*.069,0,.033,brass);diamond(f,0,-.391,0,.113,'77ccda')}}
 if(mark==='scribe'){for(let w of bits)w.scale.set(.84,1,1);for(let el of head.children)if(el.geometry?.type==='TorusGeometry'||(el.geometry===cube&&el.position.z===-.394))el.visible=false;for(let i=-1;i<=1;i++)diamond(head,i*.14,.297,.553,.069,'ffc979')}
}
if(mark==='shell'){let f=group(head,.374,-.121,.545);for(let j=-2;j<3;j++){let a=group(f);a.rotation.z=j*.317;cut(a,0,.077,0,.04,.155,.04,.014,wax)}pin(f,0,0,.016,.035,brass)}
if(mark==='night'){for(let a=0;a<8;a++){let s=a%2?-1:1;diamond(head,s*(.255+.023*a),.402-.029*a,.487,.047,gold)}diamond(head,0,.572,.457,.088,'80d7c5')}
if(task==='rosary'){for(let i=0;i<15;i++){let a=i*tau/15;pin(extra,.104*sin(a),-.118+.164*cos(a),.037,.031,i%4?0x602726:gold)}cross(extra,0,-.371,.041,.119)}
if(task==='staff'){
 pillar(extra,0,.027,.016,.032,1.51,.042,0x74412a);pillar(extra,0,.702,.016,.069,.116,.058,gold);ring(extra,0,.897,.016,.159,.033,brass);cross(extra,0,.913,.015,.121);for(let i=0;i<5;i++)pin(extra,.167,.885-i*.052,.031,.022,brass);diamond(extra,.167,.617,.033,.079,'8bdbd8')
}
if(task==='scroll'){
 extra.rotation.z=.14;for(let i=0;i<2;i++){let p=group(extra,0,.149*i,.002);p.rotation.z=Math.PI/2;pillar(p,0,0,0,.083,.75,.083,cream,10);pillar(p,0,0,0,.091,.089,.091,0x932631);for(let s of [-1,1])pillar(p,0,s*.38,0,.049,.016,.049,0x765439)}pin(extra,0,.06,.089,.055,0xb63821)
}
const pt=traits.route;
const eyeWait=2.73+id*.169;
raw.push({base,id,task,body,chest,head,hands,feet,arms,eyes,palms,bits,skirt,page,book,tray,extra,flame,traits,kind})}

colors.push([0x41465c,0x17192e,0x8e95b3],[0xce6d41,0x722e24,0xf1a145],[0x828b42,0x394122,0xbfc46f],[0x76314f,0x43162a,0xba6382],[0x408797,0x21384e,0x83c7bc],[0xe7d4ad,0x6a3c2b,0xfff3c0]);
const ambers=['ffe295','a0edff','ffe6ae','ffc769','d4faff','fdd895','c1ffdb'];
// silhouette, tunic, activity, identifying detail, station, heading, proportions, eyes, tempo and path
const people=[
 [0,0,'book','glasses', -4.66,3.15,.51,1.05,.98,1,[1.12,.91,.86,0],.77,-.044],
 [1,8,'lamp','poppy',-3.31,3.47,-.72,.78,1.04,1.05,[.82,.95,1.11,0],1.23,.13],
 [2,2,'staff','shell',3.26,2.78,-.56,1.12,.941,.964,[.96,1.22,1.07,.046],.67,-.028],
 [3,1,'rosary','midnight',5.61,2.67,-.56,.89,.94,.92,[.82,.86,.83,-.09],1.11,.023],
 [1,7,'scroll','patch', .24,4.46,0,.72,1.12,1.06,[1.14,1.04,.78,.1],1.51,.1,[1.94,.48,15.4,.32,14]],
 [2,6,'rosary','night',-6.22,-.47,1.42,1.05,.97,1.02,[.92,1.11,1,0],.88,.015],
 [3,4,'lamp','dawn',-3.91,-.257,.946,.938,.98,.958,[1.06,.82,1.17,-.12],.96,-.065],
 [0,5,'scroll','ink',-1.31,-.659,0,.93,.93,.984,[1.07,.84,.96,.05],.97,.075,[1.041,.653,13.8,2.17,10]],
 [1,10,'book','olive',3.24,-.447,-.759,.891,1.01,.972,[1.04,.76,1.21,0],1.04,-.08],
 [0,9,'rosary','scarf',5.741,-.49,-1.39,.997,1.04,.963,[.87,1.16,.866,-.17],.742,.032],
 [3,11,'book','scribe',-3.78,-3.95,.299,.826,1,1,[.95,1.21,.911,0],.67,.047],
 [2,3,'lamp','night',3.513,-3.715,-.78,.88,.998,1.069,[1.06,.839,1.17,.049],1.098,-.136]
];

const cast=people.map((p,id)=>({id,base:{scale:{y:p[7]}},iris:ambers[id%7]}));

// Gilt portrait panels (Mads Mikkelsen, CC BY-SA 2.0 / 4.0)
const imageData = ["./assets/icons/mads-0.webp", "./assets/icons/mads-1.webp"]
const creditText = [
  "Mads Mikkelsen, portrait by Gage Skidmore. https://commons.wikimedia.org/wiki/File:Mads_Mikkelsen_(28019521524)_(cropped).jpg | Photo and adapted panel: CC BY-SA 2.0, https://creativecommons.org/licenses/by-sa/2.0/ | Cropped, reshaped and repainted as an icon for Orans: new expression, light, colors, armor, sword and gold ground.",
  "Mads Mikkelsen, portrait by Luca Fazzolari. https://commons.wikimedia.org/wiki/File:Mads_Mikkelsen_at_82nd_Venice_International_Film_Festival_(cropped_II).jpg | Photo and adapted panel: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/ | Cropped, reshaped and repainted as an icon for Orans: new expression, light, colors, invented scar, hood and gold ground.",
]
const paintings = []
const closeup = document.getElementById("iconDialog")
const art = closeup.querySelector("img")
const credit = closeup.querySelector("figcaption")
const framesReady = Promise.all(
  imageData.map(async (uri, n) => {
    const texture = await new T.TextureLoader().loadAsync(uri)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = Math.min(4, R.capabilities.getMaxAnisotropy())
    const s = n ? 1 : -1
    const frame = group(S, s * 3.12, 3.75, -15.4)
    frame.rotation.y = -s * 0.081
    const w = 2.14, h = (w * 1180) / 840
    box(frame, 0, 0, -0.085, w + 0.275, h + 0.307, 0.156, 0x39202a)
    box(frame, 0, 0, -0.024, w + 0.185, h + 0.195, 0.071, 0x995128)
    for (let d of [-1, 1]) {
      box(frame, (w * 0.5 + 0.061) * d, 0, 0.047, 0.071, h + 0.199, 0.11, brass)
      box(frame, 0, d * (h * 0.5 + 0.058), 0.044, w + 0.159, 0.076, 0.107, brass)
      box(frame, (w * 0.5 + 0.041) * d, 0, 0.104, 0.022, h + 0.182, 0.017, gold)
      box(frame, 0, d * (h * 0.5 + 0.042), 0.099, w + 0.153, 0.023, 0.022, gold)
      for (let dd of [-1, 1]) {
        diamond(frame, d * (w * 0.5 + 0.057), dd * (h * 0.5 + 0.061), 0.124, 0.124, gold)
        diamond(frame, d * (w * 0.5 + 0.057), dd * (h * 0.5 + 0.061), 0.148, 0.071, 0x7d131e)
      }
    }
    const plaque = at(frame, new T.Mesh(plane, new T.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false })), 0, 0, 0.022)
    plaque.scale.set(w, h, 1)
    plaque.userData.panel = n
    paintings[n] = plaque
  })
)
function panelHit(e) {
  ray.setFromCamera({ x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight }, cam)
  return ray.intersectObjects(paintings.filter(Boolean), false)[0]?.object.userData.panel ?? -1
}
function showImage(n) {
  art.src = imageData[n]
  const a = document.createElement("a")
  const lic = document.createElement("a")
  ;[a.href, lic.href] = creditText[n].match(/https:\/\/[^ ]+/g)
  a.textContent = ["Gage Skidmore", "Luca Fazzolari"][n]
  lic.textContent = ["CC BY-SA 2.0", "CC BY-SA 4.0"][n]
  for (const link of [a, lic]) {
    link.target = "_blank"
    link.rel = "noreferrer"
    link.style.color = "inherit"
  }
  credit.replaceChildren("Portrait adapted from a photograph by ", a, " (", lic, ").")
  closeup.showModal()
}
closeup.onclick = (e) => {
  if (!e.target.closest("a")) closeup.close()
}

// AI-Model: claude-opus-5-6
// What changes: weather and feasts from day to day, and everything the agents' work leaves behind.
const DAYS=[['Clear','clear'],['Rain','rain'],['Feast day','feast'],['Fog','fog'],['Snow','snow'],['Clear','clear']];
let day=0;const weather=()=>DAYS[day%DAYS.length][1],wx={rain:0,snow:0,fog:0,feast:0,cover:0};
const O3=new T.Object3D(),CL=new T.Color();
function pool(geo,n,color,basic=false){const m=at(S,new T.InstancedMesh(geo,basic?new T.MeshBasicMaterial({color:0xffffff}):new T.MeshLambertMaterial({color:0xffffff}),n));m.castShadow=!basic;m.receiveShadow=!basic;m.frustumCulled=false;for(let i=0;i<n;i++)m.setColorAt(i,CL.set(Array.isArray(color)?color[i%color.length]:color));
 const p={m,put(i,x,y,z,sx=1,sy=sx,sz=sx,ry=0,rx=0,rz=0){O3.position.set(x,y,z);O3.scale.set(max(sx,1e-4),max(sy,1e-4),max(sz,1e-4));O3.rotation.set(rx,ry,rz);O3.updateMatrix();m.setMatrixAt(i,O3.matrix);m.instanceMatrix.needsUpdate=true},hide(i){p.put(i,0,-9,0,0)},tint(i,c){m.setColorAt(i,CL.set(c));m.instanceColor.needsUpdate=true}};for(let i=0;i<n;i++)p.hide(i);return p}
const cyl=new T.CylinderGeometry(1,1,1,10),cup=new T.CylinderGeometry(1,.6,1,10),orb=new T.IcosahedronGeometry(1,1);

// work done so far
const made={pages:0,books:3,candles:5,laid:0,cleared:0,carried:0,snowman:0};
const FLOWER=[0xd8574c,0xf0c35c,0x9c86cc];
const soilP=pool(cube,6,soil),leafP=pool(orb,54,[leafL,0x7d9a48,0x93ac52]),heartP=pool(orb,54,0xa9c06a),stemP=pool(cyl,54,leafG),bloomP=pool(orb,54,FLOWER),bladeP=pool(cube,162,[leafG,0x628549]);
function drawRow(b){const r=rows.indexOf(b);soilP.put(r,b.x,.08,b.z,6.4,.22,.9);soilP.tint(r,CL.set(soil).lerp(new T.Color(0x24161a),b.wet*.75).getHex());
 b.grow.forEach((g,i)=>{const n=r*9+i,x=b.x-2.8+i*.7,z=b.z;if(b.type===0){leafP.put(n,x,.18+.17*g,z,.29*g);heartP.put(n,x,.2+.27*g,z,.17*max(0,g-.25))}else if(b.type===1){stemP.put(n,x,.18+.28*g,z,.024,.56*g,.024);bloomP.put(n,x,.2+.58*g,z,.15*max(0,g-.3)*1.5)}else for(let q=0;q<3;q++)bladeP.put(n*3+q,x+(q-1)*.13,.18+.26*g,z+(q-1)*.2,.05,.5*g,.05,0,0,(q-1)*.35)})}
const nearRow=(x,z)=>rows.reduce((a,b)=>Math.hypot(max(0,abs(b.x-x)-3.2),b.z-z)<Math.hypot(max(0,abs(a.x-x)-3.2),a.z-z)?b:a);

// drying pages, new books, candles on the racks
const pageP=pool(cube,4,[cream,linen]),bookP=pool(cube,30,[0xc79a3f,0x8e2b30,0x2f5d85,0x3b7a5c,0x6b4777,0xb4a37e]),bandP=pool(cube,30,gold),hungP=pool(cyl,18,[0xffe9b4,0xf3d58e]),wickP=pool(cube,18,woodD);
function drawWork(){for(let i=0;i<4;i++)i<made.pages?pageP.put(i,-14.3+i*.72,.8,-5.7,.5,.025,.62,(i*7%5-2)*.06):pageP.hide(i);
 for(let i=0;i<30;i++){const k=Math.floor(i/10),x=-14.8+k*2.05-.82+(i%10)*.178,h=.36+(i*7%4)*.035;if(i<made.books){bookP.put(i,x,1.93+h/2,-13.38,.155,h,.38);bandP.put(i,x,1.93+h*.72,-13.185,.158,.03,.012)}else{bookP.hide(i);bandP.hide(i)}}
 for(let i=0;i<18;i++){const x=12.4+Math.floor(i/6)*1.35-.44+(i%6)*.175;if(i<made.candles){hungP.put(i,x,1.42,-1.15,.05,.66,.05);wickP.put(i,x,1.79,-1.15,.012,.1,.012)}else{hungP.hide(i);wickP.hide(i)}}}

// tables: bowls are laid before noon, emptied by those who eat, and cleared afterwards
const place12=Array.from({length:12},(_,i)=>{const z=i<6?-7.2:-11,s=i%2?1:-1;return{x:[10.9,12.7,14.5][(i%6)>>1],z,s,bowl:0,soup:0}});
const bowlP=pool(cup,12,0xb9875a),soupP=pool(cyl,12,0xc9612f),cupP=pool(cyl,12,brass),breadP=pool(cube,4,0xc58a45),fruitP=pool(orb,24,[0xd65238,0xe7a03c,0x8d3f63]),dishP=pool(cup,4,0xb5763a);
function drawTable(){place12.forEach((p,i)=>{if(p.bowl){bowlP.put(i,p.x,.83,p.z+p.s*.29,.18,.1,.18);p.soup>.03?soupP.put(i,p.x,.80+.065*p.soup,p.z+p.s*.29,.11+.055*p.soup,.02,.11+.055*p.soup):soupP.hide(i);cupP.put(i,p.x+.33,.86,p.z+p.s*.25,.055,.16,.055)}else for(const q of[bowlP,soupP,cupP])q.hide(i)});
 for(let i=0;i<4;i++){const x=i%2?14:11.4,z=i<2?-7.2:-11,on=place12.some((p,j)=>p.bowl&&(j<6)===(i<2));on?breadP.put(i,x,.85,z,.42,.15,.24):breadP.hide(i);const f=wx.feast>.5&&on;f?dishP.put(i,12.7+(i%2?-.5:.5),.83,z,.24,.1,.24):dishP.hide(i);for(let k=0;k<6;k++)f?fruitP.put(i*6+k,12.7+(i%2?-.5:.5)+cos(k*1.26)*.12*(k<5),.92+(k===5?.12:0),z+sin(k*1.26)*.12*(k<5),.09):fruitP.hide(i*6+k)}}
const waxP=pool(cyl,waxen.length,[0xffdd91,0xf9d183]);
function drawWax(){waxen.forEach((w,i)=>{const h=w.h*(.22+.78*w.left);waxP.put(i,w.x,w.y+h/2,w.z,w.r,h,w.r);w.f.y=w.y+h+.1;w.f.moved=true})}

// snow lies on whatever is under the open sky
const drifts=[...caps.map(c=>[c[0],c[1],c[2],c[3]*.96,.17,c[4]*.92]),[-2.4,.02,1.5,2.9,.13,6.4],[2.4,.02,1.5,2.9,.13,6.4],[0,-.12,13.6,20,.15,1.4],[-4.9,-.12,9.6,6.4,.14,.62],[4.9,-.12,9.6,6.4,.14,.62],[-4.9,-.12,11.3,6.4,.14,.62],[4.9,-.12,11.3,6.4,.14,.62],[6.25,8.72,-7,2.3,.15,2.6],[0,2.2,1.07,1.9,.12,.8],[0,2.2,1.73,1.9,.12,.8]];
const driftP=pool(cube,drifts.length,0xe9eefb),flakeP=pool(new T.CylinderGeometry(.12,1,1,7),pines.length*3,0xe4ebfa),bare=ground.material.color.clone(),white=new T.Color(0xc9d3ea);let covered=-1;
function drawSnow(k){if(abs(k-covered)<.012&&!(k===0&&covered!==0))return;covered=k;drifts.forEach((d,i)=>k>.02?driftP.put(i,d[0],d[1]+d[4]*k/2,d[2],d[3],d[4]*k,d[5],0,i===drifts.length-1?.62:i===drifts.length-2?-.62:0):driftP.hide(i));pines.forEach(([x,z,h],i)=>{for(let j=0;j<3;j++)k>.02?flakeP.put(i*3+j,x,h*(.42+j*.2),z,h*(.25-.05*j)*k,h*.2*k,h*(.25-.05*j)*k):flakeP.hide(i*3+j)});ground.material.color.lerpColors(bare,white,k)}
const man=group(S,2.55,0,3.35);ball(man,0,.42,0,.5,0xeef2fb);ball(man,0,1.08,0,.36,0xeef2fb);ball(man,0,1.6,0,.27,0xeef2fb);box(man,0,1.6,.3,.07,.07,.24,0xd9722e);for(const s of[-1,1]){box(man,s*.1,1.7,.24,.05,.07,.05,'14121c');beam(man,s*.3,1.15,s*.8,1.45,0,.04,.04,woodD)}ring3(man,0,1.6,0,.34);function ring3(p,x,y,z,r){const m=mesh(p,new T.TorusGeometry(r,.025,6,28),x,y+.32,z-.03,gold);m.rotation.x=1.35}man.visible=false;

// feast: garlands over the garth and the chapel gate
const flags=[];for(const[a,b]of[[[-4,2.25,4.95],[4,2.25,4.95]],[[-4,2.25,-1.95],[4,2.25,-1.95]],[[-4,2.25,-1.95],[-4,2.25,4.95]],[[4,2.25,-1.95],[4,2.25,4.95]],[[-5,2.6,-4.3],[5,2.6,-4.3]]])for(let i=0;i<16;i++){const k=(i+.5)/16;flags.push([a[0]+(b[0]-a[0])*k,a[1]-.62*sin(PI*k),a[2]+(b[2]-a[2])*k,a[0]===b[0]?PI/2:0])}
const flagP=pool(new T.ConeGeometry(.17,.36,3),flags.length,[0xb52b3a,0xe7a93c,0x2f6d9c,0xe9ddc0,0x3f7f63]),cordP=pool(cube,flags.length,woodD);
function drawFeast(k,t){flags.forEach(([x,y,z,r],i)=>{if(k<.03){flagP.hide(i);cordP.hide(i);return}flagP.put(i,x,y-.17,z,k,k,.18*k,r,PI+.16*sin(t*2+i));cordP.put(i,x,y,z,.62,.025,.025,r)})}

// rain and snow fall only where there is no floor under a missing roof
const rooms=[[-5.3,-16.5,5.3,-4.3],[-16.4,-14.3,-7.2,-4.3],[7.2,-14.3,16.4,-4.3],[-16.4,-2,-6.6,7.3],[6.6,-2,16.4,7.3]],indoors=(x,z)=>rooms.some(r=>x>r[0]&&x<r[2]&&z>r[1]&&z<r[3]);
let skyBox=[-21,-17,42,32,0,11],covers=()=>false;const spot=()=>{let x,z;do{x=skyBox[0]+rand()*skyBox[2];z=skyBox[1]+rand()*skyBox[3]}while(indoors(x,z)||covers(x,z));return[x,z]};
// the sky is as wide as the settlement
function rainRoom(){const b=courts?box3:null;skyBox=b?[b.min.x-4,b.min.z-4,b.max.x-b.min.x+8,b.max.z-b.min.z+8,min(0,b.min.y),b.max.y+6]:[-21,-17,42,32,0,11];covers=b?(x,z)=>{for(let i=0;i<courts;i++){const p=plots[i];if(abs(x-p.x)<HX&&abs(z-p.z)<HZ)return true}return false}:()=>false;RL=b?min(RN,Math.round(620+courts*45)):620;for(const d of drops){[d.x,d.z]=spot();d.y=skyBox[4]+rand()*(skyBox[5]-skyBox[4])}}
const RN=2600;let RL=620;const rg=new T.BufferGeometry(),rp=new Float32Array(RN*6),drops=Array.from({length:RN},()=>{const[x,z]=spot();return{x,z,y:rand()*11,v:.8+rand()*.4}});rg.setAttribute('position',new T.BufferAttribute(rp,3));const rainM=at(S,new T.LineSegments(rg,new T.LineBasicMaterial({color:0xa9c6e8,transparent:true,opacity:.42,depthWrite:false})));rainM.frustumCulled=false;
const sg=new T.BufferGeometry(),sp3=new Float32Array(RN*3);sg.setAttribute('position',new T.BufferAttribute(sp3,3));const snowM=at(S,new T.Points(sg,new T.PointsMaterial({size:.2,map:emberMap,color:0xffffff,transparent:true,depthWrite:false,opacity:.9})));snowM.frustumCulled=false;
function fall(dt){rainM.visible=wx.rain>.03;snowM.visible=wx.snow>.03;if(!rainM.visible&&!snowM.visible)return;drops.forEach((d,i)=>{const snow=wx.snow>wx.rain;d.y-=dt*d.v*(snow?1.5:15);if(d.y<skyBox[4]){[d.x,d.z]=spot();d.y=skyBox[5]-1+rand()}const on=i<RL*(snow?wx.snow:wx.rain);if(snow){sp3[i*3]=d.x+.4*sin(t*.8+i);sp3[i*3+1]=on?d.y:-9;sp3[i*3+2]=d.z+.3*cos(t*.7+i)}else{rp.set([d.x,on?d.y:-9,d.z,d.x+.05,on?d.y+.55:-9,d.z],i*6)}});(wx.snow>wx.rain?sg:rg).attributes.position.needsUpdate=true}

let wt=9;function age(dt,now=false){const w=weather(),k=now?1:min(1,dt*.35);for(const n of['rain','snow','fog','feast'])wx[n]+=((w===n?1:0)-wx[n])*k;wx.cover+=((w==='snow'?1:0)-wx.cover)*(now?1:min(1,dt*.09));if(wx.cover<.015&&w!=='snow')wx.cover=0;fall(dt);
 for(const x of waxen)x.left=max(.05,x.left-dt/560);for(const b of rows){b.wet=min(1,max(0,b.wet+dt*(w==='rain'?.08:-.006)));if(w!=='snow')b.grow.forEach((g,i)=>b.grow[i]=min(1.12,g+dt*(.00008+.0003*b.wet)))}
 wt+=dt;if(wt>1||now){wt=0;rows.forEach(drawRow);drawWax();drawTable()}drawSnow(wx.cover);drawFeast(wx.feast,t);man.visible=made.snowman>.05;man.scale.setScalar(max(.01,made.snowman))}
// the place remembers, also after the page is closed
const KEY='orans-monastery-1';function keep(){try{localStorage.setItem(KEY,JSON.stringify({day,made,grow:rows.map(r=>r.grow),wax:waxen.map(w=>w.left)}))}catch{}}
try{const o=JSON.parse(localStorage.getItem(KEY));if(o){day=o.day|0;Object.assign(made,o.made,{laid:0,snowman:0});o.grow.forEach((g,i)=>rows[i].grow=g);o.wax.forEach((l,i)=>{if(waxen[i])waxen[i].left=l})}}catch{}
drawWork();

// a cat, who belongs to nobody
const cat=group(S,0,0,0);{const c=0xc77a3a,d=0x8f4f26,w=0xf0dfc2;cat.b=group(cat,0,.24,0);cut(cat.b,0,0,0,.26,.24,.52,.05,c);box(cat.b,0,.125,-.05,.2,.02,.07,d);box(cat.b,0,.125,.1,.2,.02,.07,d);cat.h=group(cat.b,0,.17,.3);cut(cat.h,0,0,0,.29,.24,.23,.04,c);box(cat.h,0,-.05,.12,.13,.09,.03,w);for(const s of[-1,1]){pillar(cat.h,s*.095,.16,0,.005,.12,.07,d,4);box(cat.h,s*.07,.02,.118,.045,.06,.012,'b9e28a')}cat.eyes=cat.h.children.filter(o=>o.material.isMeshBasicMaterial);cat.t=group(cat.b,0,.05,-.27);box(cat.t,0,.18,-.05,.06,.42,.06,c);box(cat.t,0,.4,-.05,.062,.08,.062,w);cat.l=[-1,1].flatMap(s=>[-1,1].map(q=>box(cat,s*.08,.07,q*.17,.07,.15,.07,q>0?w:c)))}
// doves in the garth
const doves=Array.from({length:5},(_,i)=>{const g=group(S),c=[0xe6e2ec,0xbfc3d8,0xd8cfd2][i%3];ball(g,0,.12,0,.11,c);ball(g,0,.24,.1,.065,c);box(g,0,.235,.18,.025,.025,.06,brass);box(g,0,.12,-.14,.09,.025,.14,c);const w=[-1,1].map(s=>{const q=group(g,s*.08,.15,0);box(q,s*.09,0,-.01,.2,.02,.15,0x9da5c4);return q});return{g,w,hx:-1.3+(i*1.37%3),hz:3+(i*.71%1.5)-(i%2?0:.2),px:[-5,5,-1.25,1.25,5][i],py:2.66,pz:[-8.6,-8.6,-4.5,-4.5,-12.4][i],k:0,up:0,wait:0,s:i*1.7}});

// AI-Model: claude-opus-5-6, gpt-6.3-astra
// The life: who walks where, what the hands do, the bell and the common prayer.
const N={A0:[0,-4.6],A1:[0,-6.2],A2:[0,-8.4],A3:[0,-10.6],C0:[0,-3.15],CW1:[-5.3,-3.15],CW2:[-9.5,-3.15],CE1:[5.3,-3.15],CE2:[9.5,-3.15],B0:[6.25,-4.3],
SD:[-9.5,-4.6],S1:[-9.5,-6.4],S2:[-9.6,-10.6],RD:[9.5,-4.6],R1:[9.2,-6.1],R2:[9.2,-9.1],R3:[9.2,-11.9],W1:[-5.3,2.6],SW:[-5.3,6],S0:[0,6],SE:[5.3,6],E1:[5.3,2.6],DD:[-6.8,2.6],D1:[-8.1,2.7],D2:[-11.6,2.7],D3:[-15,2.7],KD:[6.8,2.6],K1:[8.3,2.6],K2:[8.6,0],K3:[12.1,2.1],K4:[11.6,4.9],G0:[0,7.35],G1:[0,9.55],G2:[0,11.35],G3:[-8.9,9.6],Y1:[0,3.7],YW:[-1.9,1.5],YE:[1.9,1.5],Y2:[0,-.8]};
const E={};for(const l of['A0 C0','A0 A1','A1 A2','A2 A3','C0 CW1','CW1 CW2','C0 CE1','CE1 CE2','CE1 B0','CE2 B0','CW2 SD','SD S1','S1 S2','CE2 RD','RD R1','R1 R2','R2 R3','CW1 W1','W1 SW','SW S0','S0 SE','SE E1','E1 CE1','W1 DD','DD D1','D1 D2','D2 D3','E1 KD','KD K1','K1 K2','K1 K3','K1 K4','S0 G0','G0 G1','G1 G2','G1 G3','S0 Y1','Y1 YW','Y1 YE','YW Y2','YE Y2','Y2 C0']){const[a,b]=l.split(' ');(E[a]??=[]).push(b);(E[b]??=[]).push(a)}
function way(a,b){const d={[a]:0},p={},q=new Set(Object.keys(N));while(q.size){let u=null;for(const k of q)if(k in d&&(u===null||d[k]<d[u]))u=k;if(u===null||u===b)break;q.delete(u);for(const v of E[u]){const l=d[u]+Math.hypot(N[u][0]-N[v][0],N[u][1]-N[v][1]);if(!(v in d)||l<d[v]){d[v]=l;p[v]=u}}}const r=[b];while(r[0]!==a)r.unshift(p[r[0]]);return r}
// station: node, x, z, heading, act, seconds, words
const H=PI/2,st=(n,x,z,dir,act,time,say)=>({n,x,z,dir,act,time,say});
const desk=[st('S2',-14.3,-9.05,0,'write',22,'Copying a psalm'),st('S2',-11.9,-9.05,0,'write',22,'Gilding an initial')],shelf=[st('S2',-14.6,-12.45,PI,'reach',9,'Looking for a book'),st('S2',-12.4,-12.45,PI,'reach',8,'Putting a book back')],dry=st('S1',-12.6,-6.75,0,'inspect',9,'Checking the ink');
const bed=(x,z,d,say='Watering the beds')=>st('G1',x,z,d,'water',9,say),hoe=(n,x,z,d)=>st(n,x,z,d,'hoe',11,'Hoeing between the rows');
const WORK=[
 [desk[0],shelf[1],desk[0],dry],
 [bed(-3.6,9.6,PI),hoe('G2',-5.4,11.3,PI),st('G3',-10.3,10.6,PI,'inspect',9,'Listening to the bees'),bed(-6.6,9.6,0),st('G2',-4,11.3,0,'pick',9,'Picking cabbages')],
 [st('YW',-1.75,2.6,1.9,'own',9,'Resting by the well'),st('SW',-5.3,5.9,PI*.75,'own',6,'Walking the cloister'),st('CE1',5.2,-3.2,-2.2,'own',6,'Walking the cloister'),st('S1',-10.6,-7.1,-1,'own',8,'Visiting the scriptorium'),st('G1',.2,9.2,0,'own',8,'Looking over the valley')],
 [st('A3',-1.1,-11,PI,'pray',16,'Praying alone'),st('YE',2.9,.1,0,'pray',12,'Praying in the garth'),st('S2',-10.7,-12.4,PI,'reach',7,'Looking for a book')],
 [st('S1',-11.2,-6.8,0,'take',5,'Collecting finished prayers'),st('A3',.9,-11,PI,'offer',8,'Bringing prayers to the altar'),st('K1',9.2,4.2,1,'take',5,'Fetching candles'),st('R1',10,-5.7,.6,'offer',5,'Delivering candles')],
 [st('CW2',-12.8,-3.2,0,'sweep',12,'Sweeping the walk'),st('CE2',12.8,-3.2,0,'sweep',12,'Sweeping the walk'),st('W1',-5.3,1.2,H,'sweep',10,'Sweeping the cloister')],
 [st('A3',2.2,-11.1,PI-.4,'light',7,'Trimming the altar lights'),st('A3',-2.2,-11.1,PI+.4,'light',7,'Trimming the altar lights'),st('K2',12.4,-.1,PI,'reach',8,'Choosing candles'),st('E1',5.3,4,-H,'own',6,'Checking the lanterns')],
 [desk[1],st('S2',-12.9,-11.1,.4,'own',7,'Reading a line aloud'),desk[1],dry],
 [hoe('G1',3.7,9.6,0),bed(6.4,9.6,PI),st('G2',4.7,11.3,PI,'pick',9,'Picking herbs'),st('G1',-3.2,9.6,PI,'pick',9,'Picking flowers'),st('YE',2.9,.15,0,'read',14,'Reading on a break')],
 [st('R3',9,-12.1,PI,'stir',15,'Stirring the soup'),st('R2',12.7,-9.1,PI,'serve',8,'Laying the table'),st('R3',9,-12.1,PI,'stir',12,'Tasting the soup'),st('G2',2.6,11.3,PI,'pick',8,'Picking cabbages')],
 [shelf[0],st('S1',-10.6,-8.4,-.4,'read',16,'Reading the rule'),shelf[1],st('S2',-14.6,-11.1,.3,'read',12,'Comparing two books')],
 [st('K2',10.4,-.12,0,'dip',16,'Dipping candles'),st('K2',13.4,-.1,PI,'reach',8,'Hanging candles to dry'),st('K3',13.4,2.35,0,'inspect',11,'Trimming wicks')]];
// Two antiphonal choirs. Staggered stalls leave a sight line between the hoods.
const choir=people.map((_,i)=>{const s=i%2?1:-1,k=i>>1,outer=k%2===0;
 return st(k<2?'A1':k<4?'A2':'A3',s*(outer?3.02:1.35),[-5.54,-6.36,-8.13,-8.91,-10.63,-11.43][k],-s*(outer?.91:.83),'office',0,'Praying together')});
const seat=people.map((_,i)=>{const z=i<6?-7.2:-11,s=i%2?1:-1,x=[10.9,12.7,14.5][(i%6)>>1];return st(z>-8?(s>0?'R1':'R2'):(s<0?'R3':'R2'),x,z+s*1.16,s>0?PI:0,'eat',0,'Eating in silence')});
const rest=[st('Y1',-.95,3.5,H,'chat',0,'Talking about the day'),st('G3',-10.4,10.6,PI,'inspect',0,'Saying good night to the bees'),st('Y1',.35,3.5,-H,'chat',0,'Talking about the day'),st('YE',2.9,.15,0,'pray',0,'Praying in the garth'),st('G1',-.62,9.5,H,'chat',0,'Asking for advice'),st('G1',.62,9.5,-H,'chat',0,'Giving advice'),null,st('YE',2.4,2.6,-.4,'own',0,'Watching the sky'),st('YW',-2.7,4.15,0,'read',0,'Reading under the tree'),st('SE',5.3,4.7,PI,'chat',0,'Telling a joke'),st('W1',-5.3,3.4,H,'read',0,'Reading in the cloister'),st('SE',5.3,3.4,0,'chat',0,'Laughing quietly')];
const lampWalk=[['CW1',-5.9,-3.3],['CW1',-4.6,-2.75],['CE1',4.6,-2.75],['CE1',5.9,-3],['SE',4.75,5.6],['G0',1.1,6.6],['G0',-1.1,6.6],['SW',-4.75,5.6]].map(([n,x,z],i)=>{const k=[4,0,1,5,2,7,6,3][i],l=LP[k];return{...st(n,x,z,Math.atan2(l[0]-x,l[1]-z),'light',1.5,'Lighting the lanterns'),lantern:k}});
const lie=people.map((_,i)=>{const b=beds[i];return st(b.x<-13?'D3':b.x<-9.9?'D2':'D1',b.x,i<6?1.75:3.55,0,'sleep',0,'Sleeping')});
const vigil=st('A3',0,-11.05,PI,'pray',0,'Keeping the night vigil');
// the day: start second, name, clock at start, kind
const DAY=[[0,'Lauds',6,'office'],[42,'Morning work',7,'work'],[126,'Sext',12,'office'],[166,'Midday meal',12.7,'meal'],[208,'Afternoon work',13.7,'work'],[286,'Vespers',18,'office'],[328,'Recreation',19,'rest'],[384,'Compline',20.6,'office'],[422,'Night',21.5,'night'],[470,'',30,'']],LEN=470;
let clock=96,block=-1,bellT=9,together=0,chorus=0;const pilot=people.map(()=>0);
const V=T.MathUtils?.lerp??((a,b,k)=>a+(b-a)*k),turn=(a,b,k)=>a+Math.atan2(sin(b-a),cos(b-a))*k;
const say={go:'On the way',bell:'Ringing the bell'};
for(const c of cast){c.bed=beds[c.id];c.s=null;c.path=[];c.wait=0;c.walk=0;c.step=rand()*6;c.i=c.id%3;c.lie=0;c.mix={};c.sit=c.greet=c.startle=c.nap=0;c.hail=rand()*6;c.prayer=0;c.v=1.45+.09*((c.id*5)%7);c.dir=0;c.node='C0'}
const kind=()=>DAY[max(block,0)][3];
function goal(c,s,delay=0){c.next=s;c.wait=delay;c.pending=true}
function nearClearNode(c){let best=c.node,bd=1e9;for(const[k,[nx,nz]]of Object.entries(N)){const d=Math.hypot(nx-c.x,nz-c.z);if(d<bd&&abbeySegClear(c.x,c.z,nx,nz)){bd=d;best=k}}return best}
function depart(c){const s=c.next;c.pending=false;if(!s||s===c.s&&c.there)return;if(kind()!=='office')c.hurry=false;const p0=c.path[0],from=p0?.n&&abbeySegClear(c.x,c.z,p0.x,p0.z)?p0.n:nearClearNode(c),w=s.via?[...way(from,s.via[0]),...s.via.slice(1).flatMap((v,i)=>way(s.via[i],v).slice(1)),...way(s.via.at(-1),s.n).slice(1)]:way(from,s.n);c.march=!!s.via;c.path=w.map(n=>({n,x:N[n][0]+(c.id%3-1)*.22,z:N[n][1]+(c.id%2?.2:-.2)}));
 if(c.there&&c.path.length>1){const[a,b]=c.path,u=Math.hypot(a.x-c.x,a.z-c.z)+Math.hypot(b.x-a.x,b.z-a.z);}
 c.path.push({x:s.x,z:s.z});c.s=s;c.there=false}
function pick(c){const k=kind();if(k==='office')return choir[c.id];if(k==='meal')return seat[c.id];if(k==='night')return c.id===(day*5+3)%12?vigil:lie[c.id];if(k==='rest'){if(c.id===6){const j=lampWalk.find(l=>!lanterns[l.lantern].on);return j||st('E1',5.3,1.2,-H,'own',0,'Watching the lanterns')}return restFor(c)}
 return workFor(c)}
const rope0=st('B0',6.25,-4.72,PI,'ring',0,say.bell);
// what each day asks of them
let late=-1;const ROUND=['A0','C0','CW1','W1','SW','S0','SE','E1','CE1','C0'],OUT=/^[GY]/,FIELD=new Set(['water','hoe','pick']);
const LAY={...st('R2',12.7,-9.1,PI,'serve',13,'Laying the table'),task:'lay'},CLEAR={...st('R2',12.7,-9.1,0,'serve',11,'Clearing the table'),task:'clear'},BIND={...st('S1',-12.6,-6.75,0,'inspect',9,'Binding a new book'),task:'bind'},SHELVE={...st('S2',-13.4,-12.45,PI,'reach',7,'Shelving the new book'),task:'shelve'};
const RAINY={1:[st('R2',11.4,-9.1,PI,'serve',12,'Sorting beans out of the rain'),st('K4',12.7,5.7,H,'inspect',12,'Mending the garden tools')],8:[st('K4',11,4.7,0,'read',14,'Reading about herbs'),st('S1',-10.5,-6.8,-.3,'own',11,'Listening to the rain')],2:[st('CW2',-10.6,-3.2,.3,'own',9,'Watching the rain'),st('S1',-10.6,-7.1,-1,'own',8,'Visiting the scriptorium'),st('K1',9.2,4,.8,'own',8,'Visiting the workshop')],3:[st('A3',-1.1,-11,PI,'pray',16,'Praying alone')],9:[]};
const SNOWY={1:[st('G1',.1,9.3,PI,'sweep',12,'Clearing snow off the path'),st('S0',1.3,6,PI,'sweep',10,'Clearing snow off the walk')],8:[st('Y1',0,3.9,PI,'sweep',11,'Clearing snow off the path'),st('K4',11,4.7,0,'read',14,'Reading about herbs')],9:[]};
const helpers=[['stir',1.25,.1,-H,'inspect','Helping in the kitchen'],['dip',1.3,.75,-H*1.3,'inspect','Helping with the candles'],['hoe',1.5,0,-H,'pick','Helping in the garden'],['water',1.5,0,-H,'pick','Helping in the garden']];
function workFor(c){const wet=weather()==='rain'||weather()==='snow',laid=place12.filter(p=>p.bowl).length,used=place12.some(p=>p.bowl&&p.soup<.2);
 if(c.id===9){if(used)return CLEAR;if(block===1&&laid<12&&c.s!==LAY)return LAY}
 if(c.id===10){if(c.carry){return SHELVE}if(made.pages>=3)return BIND}
 if(c.id!==5&&c.id!==9&&rand()<.17){const o=cast.find(o=>o!==c&&o.there&&o.left>7&&helpers.some(h=>h[0]===o.s.act)&&!cast.some(q=>q.next?.help===o));if(o){const h=helpers.find(h=>h[0]===o.s.act);return{...st(o.s.n,o.x+h[1],o.z+h[2],h[3],h[4],10,h[5]),help:o}}}
 const alt=wet&&(weather()==='rain'?RAINY:SNOWY)[c.id],list=[...WORK[c.id].filter(s=>!wet||!(weather()==='rain'?OUT.test(s.n):OUT.test(s.n)&&FIELD.has(s.act))),...(alt||[])];c.i=(c.i+1)%list.length;return list[c.i]}
function restFor(c){const w=weather();if(w==='rain'){if(c.id===4)return st('R3',10.3,-12.3,-.5,'chat',0,'Telling a story by the fire');return{...seat[c.id],act:c.id%4===1?'read':'chat',sit:true,say:c.id%4===1?'Reading while it rains':'Waiting out the rain together'}}
 if(w==='snow'){if(c.id===7)return{...st('Y1',1.55,3.65,H,'pick',0,'Building a snowman'),task:'snowman',bare:1};if(c.id===1)return{...st('YE',2.75,2.3,0,'pick',0,'Building a snowman'),task:'snowman',bare:1}}
 if(c.id===8)return{...st('YW',-2.45,4.3,PI,'pick',0,'Petting the cat'),bare:1};return rest[c.id]}
// while they work, and when they finish
function labour(c,dt){const s=c.s,k=1-c.left/(s.time||1);if(s.task==='lay'){const n=Math.floor(k*12.5);for(let i=0;i<min(12,n);i++)if(!place12[i].bowl){place12[i].bowl=1;place12[i].soup=1;drawTable()}}
 else if(s.task==='clear'){const n=Math.floor(k*12.5);for(let i=0;i<min(12,n);i++)if(place12[i].bowl){place12[i].bowl=0;drawTable()}}
 else if(s.act==='eat'){const p=place12[c.id];if(!p.bowl){p.bowl=1;p.soup=1}if(together<.05)p.soup=max(0,p.soup-dt/24)}
 else if(s.task==='snowman')made.snowman=min(1,made.snowman+dt/44);
 // some doze off over a book, and a friend comes to wake them
 if(kind()==='work'&&(s.act==='write'||s.act==='read')){if(!c.nap&&c.left<s.time-5&&c.left>4&&rand()<dt*.03&&!cast.some(o=>o.nap)){c.nap=.01}
  if(c.nap){c.nap+=dt;if(c.nap>6&&!cast.some(o=>o.next?.wake===c)){let b=null,bd=99;for(const o of cast){const d=Math.hypot(o.x-c.x,o.z-c.z);if(o!==c&&o.id!==5&&o.id!==9&&o.there&&!o.pending&&!o.nap&&d<bd){b=o;bd=d}}if(b){const side=OUT.test(c.s.n)?-1.15:1.1;goal(b,{...st(c.s.n,c.x+side,c.z-.1,side>0?-H:H,'chat',2.6,'Waking a friend'),wake:c})}}if(c.nap>34){c.nap=0;c.startle=1}}}}
function done(c){const s=c.s;if(s.act==='write')made.pages=min(4,made.pages+1);if(s.task==='bind'){made.pages=0;c.carry=true}if(s.task==='shelve'){c.carry=false;made.books=min(30,made.books+1)}
 if(s.act==='dip')made.candles=min(18,made.candles+4);if(s.say==='Fetching candles')made.candles=max(0,made.candles-3);if(s.say==='Trimming the altar lights'){for(const w of waxen)if(w.x*s.x>0)w.left=1;drawWax()}
 if(s.act==='water')nearRow(c.x,c.z).wet=1;if(s.act==='pick'&&OUT.test(s.n)&&!s.bare){const b=nearRow(c.x,c.z);b.grow.map((g,i)=>[g,i]).sort((a,b)=>b[0]-a[0]).slice(0,5).forEach(([g,i])=>{if(g>.6)b.grow[i]=.14})}
 if(s.wake?.nap){s.wake.nap=0;s.wake.startle=1;s.wake.seen=c;s.wake.greet=2}drawWork()}
// passing each other, they nod
function meet(){for(let i=0;i<12;i++)for(let j=i+1;j<12;j++){const a=cast[i],b=cast[j];if(a.hail>0||b.hail>0||a.walk+b.walk<.6||a.lie>.1||b.lie>.1||a.nap||b.nap)continue;const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>2||d<.3)continue;const f=(sin(a.dir)*dx+cos(a.dir)*dz)/d,g=-(sin(b.dir)*dx+cos(b.dir)*dz)/d;if(f>.35&&g>.1){a.greet=b.greet=1.5;a.seen=b;b.seen=a;a.hail=9+rand()*8;b.hail=9+rand()*8;hails++}}}let hails=0;
// the cat keeps its own hours
const CATS=[['R3',10.35,-12.75,0,-.6],['S2',-13.1,-9.6,0,.4],['Y1',-2.45,3.5,.47,.2],['A3',1.75,-11.3,0,PI],['K1',9.3,3.5,0,-.8],['D2',-12.41,.72,.6,2.4],['W1',-4.75,1.4,0,1.2]].map(([n,x,z,y,dir])=>({n,x,z,y,dir}));
Object.assign(cat,{s:CATS[1],node:'S2',path:[],left:26,x:-13.1,z:-9.6,dir:.4,down:1,step:0});
function catGoes(s){if(cat.s===s)return;if(weather()==='rain'&&s===CATS[2])s=CATS[0];const w=way(cat.path[0]?.n||cat.node,s.n);cat.path=[...w.map(n=>({n,x:N[n][0]+.35,z:N[n][1]+.2})),{x:s.x,z:s.z}];cat.s=s}
function catLives(dt){let go=0;if(cat.path.length){const p=cat.path[0],dx=p.x-cat.x,dz=p.z-cat.z,d=Math.hypot(dx,dz),v=1.9;go=1;if(d<max(.08,v*dt)){cat.x=p.x;cat.z=p.z;if(p.n)cat.node=p.n;cat.path.shift();if(!cat.path.length)cat.left=28+rand()*30}else{cat.x+=dx/d*v*dt;cat.z+=dz/d*v*dt;cat.dir=turn(cat.dir,Math.atan2(dx,dz),min(1,dt*9))}}else{cat.dir=turn(cat.dir,cat.s.dir,min(1,dt*4));if(kind()!=='night'&&kind()!=='rest'&&(cat.left-=dt)<0)catGoes(CATS[Math.floor(rand()*7)])}
 cat.down+=((go?0:1)-cat.down)*min(1,dt*3);cat.step+=go*dt*13;const k=cat.down,y=go&&cat.path.length>1?0:cat.s.y*(cat.path.length?max(0,1-Math.hypot(cat.s.x-cat.x,cat.s.z-cat.z)/.7):1);cat.position.set(cat.x,y,cat.z);cat.rotation.y=cat.dir;cat.b.position.y=.25-.11*k+.008*sin(t*2.2);cat.h.rotation.x=.38*k*(kind()==='night'?1.4:.4+.6*max(0,sin(t*.21)));cat.h.rotation.y=(1-k)*.1*sin(t)+k*.4*sin(t*.37);cat.t.rotation.set(-.5*k-.2,0,.4*sin(t*(1.1+go)));for(const e of cat.eyes)e.scale.y=.06*(kind()==='night'||sin(t*.21)>.55&&k>.8?.15:1);cat.l.forEach((l,i)=>{l.position.y=.07-.04*k;l.rotation.x=(1-k)*.6*sin(cat.step+(i%3?PI:0))})}
function dovesLive(dt){const h=hour(),ok=h>6.6&&h<18.6&&weather()!=='rain'&&weather()!=='snow';for(const d of doves){let near=99;for(const c of cast)near=min(near,Math.hypot(c.x-d.hx,c.z-d.hz));near=min(near,Math.hypot(cat.x-d.hx,cat.z-d.hz)+.4);d.wait-=dt;if(!ok||near<1.55){d.up=1;d.wait=9+d.s*2}else if(near>2.6&&d.wait<0)d.up=0;const mv=d.up!==Math.round(d.k)||abs(d.k-d.up)>.01;d.k+=max(-dt/1.5,min(dt/1.1,d.up-d.k));const e=ease(d.k),fly=sin(PI*e),hop=d.up?0:max(0,sin(t*.9+d.s))**12;d.g.position.set(V(d.hx,d.px,e)+hop*.25,V(.03,d.py,e)+fly*1.5+hop*.1,V(d.hz,d.pz,e));d.g.rotation.set(fly<.1&&!d.up?.5*max(0,sin(t*4.3+d.s))*(sin(t*.7+d.s)>0?1:0):0,mv&&fly>.05?Math.atan2((d.px-d.hx)*(d.up?1:-1),(d.pz-d.hz)*(d.up?1:-1)):d.s+.6*sin(t*.3+d.s),0);d.w.forEach((w,i)=>w.rotation.z=(i?1:-1)*(fly>.05?.9*sin(t*26+d.s):-1.25))}}
function advance(dt){clock+=dt;if(clock>=LEN){clock-=LEN;day++;block=-1;made.snowman=0;keep()}
 let b=0;while(DAY[b+1][0]<=clock)b++;
 if(b!==block){block=b;const k=kind();for(const c of cast){c.hurry=false;if(c.nap){c.nap=0;c.startle=1}}
  if(k==='office'){bellT=0;late=DAY[b][1]!=='Compline'&&rand()<.7?[0,1,2,3,4,6,7,8,9,10,11][Math.floor(rand()*11)]:-1;for(const c of cast){const l=c.id===late;c.hurry=l;goal(c,c.id===5?rope0:choir[c.id],c.id===5?0:l?12.5+rand()*2:.7+rand()*3)}}
  else if(k==='rest'&&weather()==='feast'){for(const c of cast)c.id===6?goal(c,pick(c),0):goal(c,{...rest[c.id],via:ROUND},(c.id>6?c.id-1:c.id)*1.25)}
  else for(const c of cast)goal(c,pick(c),rand()*4.5);if(k==='rest')catGoes(CATS[2]);if(k==='night')catGoes(CATS[5]);if(b===1)for(const l of lanterns)l.on=0}
 if(k5()){bellT+=dt;if(bellT>8&&cast[5].next===rope0)goal(cast[5],choir[5])}
 // the ringer sets out before the hour
 const nextB=DAY[block+1];if((nextB[3]||'office')==='office'&&nextB[0]-clock<16&&kind()!=='night'&&cast[5].next!==rope0)goal(cast[5],rope0);if(kind()==='night'&&LEN-clock<17&&cast[5].next!==rope0)goal(cast[5],rope0);
 let inChoir=0;
 for(const c of cast){if(c.pending){c.wait-=dt;if(c.wait<=0)depart(c)}
  let sp=0;const lying=c.s?.act==='sleep'&&c.there&&!c.pending;c.lie+=((lying?1:0)-c.lie)*min(1,dt*2.6);
  if(c.path.length&&c.lie<.08){sp=c.v*(kind()==='office'?c.hurry?1.75:1.32:c.march?.84:1)*c.base.scale.y**.4*(c.greet>0?.55:1);
   while(c.path.length>1){const q=c.path[0],qd=Math.hypot(q.x-c.x,q.z-c.z);if(qd>=.45)break;const nx2=c.path[1];if(!abbeySegClear(c.x,c.z,nx2.x,nx2.z)&&qd>=max(.08,sp*dt))break;if(q.n)c.node=q.n;c.path.shift()}
   const p=c.path[0],dx=p.x-c.x,dz=p.z-c.z,d=Math.hypot(dx,dz);if(p!==c.toward){c.toward=p;c.best=d;c.stuck=0}else if(d<c.best-.05){c.best=d;c.stuck=0}else c.stuck+=dt;
   if(c.stuck>.8&&!abbeySegClear(c.x,c.z,p.x,p.z)&&c.s){const u=nearClearNode(c),w=way(u,c.s.n);c.path=[...w.map(n=>({n,x:N[n][0]+(c.id%3-1)*.22,z:N[n][1]+(c.id%2?.2:-.2)})),{x:c.s.x,z:c.s.z}];c.stuck=0;c.toward=null}
   else if(d<=max(.06,sp*dt)){c.x=p.x;c.z=p.z;if(p.n)c.node=p.n;c.path.shift();if(!c.path.length){c.there=true;c.left=c.s.time||1e9;c.node=c.s.n}}
   else{const st2=steerAround(c,dx/d,dz/d,cast,{lookAhead:1.25,radius:.68,canMove:abbeyClear});let ux=st2.ux,uz=st2.uz;sp*=st2.slow;const step=sp*dt,nx=c.x+ux*step,nz=c.z+uz*step,gx=c.x+dx/d*step,gz=c.z+dz/d*step;if(abbeyClear(c,nx,nz)){c.x=nx;c.z=nz;c.dir=turn(c.dir,Math.atan2(ux,uz),min(1,dt*7))}else if(abbeyClear(c,gx,gz)){c.x=gx;c.z=gz;c.dir=turn(c.dir,Math.atan2(dx,dz),min(1,dt*7))}else{const sx=c.x+(dx>=0?1:-1)*step,sz=c.z+(dz>=0?1:-1)*step,canX=abs(dx)>.05&&abbeyClear(c,sx,c.z),canZ=abs(dz)>.05&&abbeyClear(c,c.x,sz);if(canZ&&(!canX||abs(dz)>=abs(dx))){c.z=sz;c.dir=turn(c.dir,dz>=0?0:PI,min(1,dt*7))}else if(canX){c.x=sx;c.dir=turn(c.dir,dx>=0?H:-H,min(1,dt*7))}else{const px1=c.x-dz/d*step,pz1=c.z+dx/d*step,px2=c.x+dz/d*step,pz2=c.z-dx/d*step;if(abbeyClear(c,px1,pz1)){c.x=px1;c.z=pz1;c.dir=turn(c.dir,Math.atan2(-dz,dx),min(1,dt*7))}else if(abbeyClear(c,px2,pz2)){c.x=px2;c.z=pz2;c.dir=turn(c.dir,Math.atan2(dz,-dx),min(1,dt*7))}}}}
  }else if(c.there){c.dir=turn(c.dir,c.s.dir,min(1,dt*5));if(!c.pending&&c.s.act!=='sleep'){labour(c,dt);if(!c.nap)c.left-=dt;if(c.left<=0){done(c);if(c.s.lantern!==undefined)lanterns[c.s.lantern].on=1;const n=pick(c);if(n===c.s)c.left=c.s.time||1e9;else goal(c,n,0)}}}
  c.sit+=((c.there&&(c.s.act==='eat'||c.s.sit)&&!c.path.length?1:0)-c.sit)*min(1,dt*4);c.greet=max(0,c.greet-dt);c.hail-=dt;c.startle=max(0,c.startle-dt*1.3);c.walk+=((sp>0?1:0)-c.walk)*min(1,dt*8);c.step+=sp*dt*3.5/c.base.scale.y;if(c.s?.act==='office'&&c.there)inChoir++}
 separateGroup(cast,{minSep:.62,passes:2,maxPush:min(.14,max(.06,dt*3)),canMove:abbeyClear});meet();catLives(dt);dovesLive(dt);
 const want=kind()==='office'&&bellT>8?pow((inChoir+chorus)/(12+souls.length),1.6):0;together+=(want-together)*min(1,dt*.9)}
function k5(){return kind()==='office'}
function place(){for(const c of cast){const s=pick(c);c.s=c.next=s;c.x=s.x;c.z=s.z;c.dir=s.dir;c.node=s.n;c.there=true;c.path=[];c.left=(s.time||1e9)*(.25+.7*rand());c.pending=false}}

// hands
const actHands={ // x, y, z, spread
 write:[0,.03,.44,.2],read:[0,-.03,.56,.22],reach:[0,.42,.5,.24],inspect:[0,.05,.5,.24],water:[.1,.02,.52,.1],hoe:[0,.02,.46,.11],sweep:[0,0,.46,.11],stir:[.05,.1,.54,.08],serve:[0,.02,.56,.26],take:[0,-.1,.52,.24],offer:[0,.3,.52,.24],light:[.12,.46,.6,.07],ring:[0,.6,.34,.06],dip:[0,.2,.62,.3],pick:[0,-.22,.56,.24],eat:[0,.0,.5,.14],pray:[0,.12,.38,.066],office:[0,.12,.38,.066],chat:[0,.02,.42,.24],sleep:[0,-.02,.3,.1],own:[0,0,.45,.07],march:[0,.1,.46,.066]};
const toolOf={write:'quill',read:'tome',water:'can',hoe:'hoe',sweep:'broom',stir:'ladle',serve:'bowl',eat:'spoon',dip:'rack',light:'wick',march:'wick',pick:'basket'},holds={own:1,chat:1,offer:1,take:1};
const T0=new T.Vector3(),T1=new T.Vector3(),FZ=new T.Vector3(0,0,1);
function animate(m,q){const{c,own,tools,base,body,chest,head,hands,feet,arms,eyes,palms,bits,skirt,page,book,traits,kind:form,task}=q,{gaze,beat,tilt}=traits;
 const u=t*beat+m.id*1.884,b=sin(u*2.54),act=m.there&&m.walk<.35?m.s.act:m.march&&m.walk>.2?'march':'own',moving=m.walk,lp=m.lie,sit=m.sit;
 const A=actHands[act];q.h??=[...A];for(let i=0;i<4;i++)q.h[i]+=(A[i]-q.h[i])*q.k;let[hx,hy,hz,spread]=q.h;
 const prayerful=act==='pray'||act==='office',sync=act==='office'?together:0;
 // everyone in the choir bows with one breath
 const lag=m.lag||0,chant=pulse((bellT-lag+18)%9,1,2.6,4.1,5.8),alone=pulse(u%11.5,1.1,2.4,5.2,6.8),nod=act==='office'?chant*sync:act==='pray'?alone*.8:0;
 const look=pulse(u%8.6,.3,.95,1.8,2.7),sway=sin(m.step)*moving;
 for(const[k,g]of Object.entries(tools))g.visible=toolOf[act]===k&&lp<.05&&!(m.s?.bare&&act==='pick');const ownOn=(act==='own'||holds[act])&&lp<.05;for(const o of own)if(o)o.visible=ownOn||(task==='rosary'&&prayerful);
 if(act==='own'&&task==='book'){hz=.61;spread=.23;hy=-.048}if(ownOn&&task==='staff'){hx=.36}if(ownOn&&task==='scroll')spread=max(spread,.19);
 let headX=.03+.03*b+.22*nod,headY=.1*sin(u*.92)+look*(m.id%2?.42:-.33)*(prayerful?.15:1);
 if(sync){const lift=pulse((bellT-lag+18)%9,4.2,6.3,7.8,9)*sync;headX-=.3*lift+.096*sync;hy+=.28*lift;hz+=.11*lift;spread+=.13*lift}
 let lean=0,hop=0;if(m.greet>0&&m.seen){const g=sin(PI*min(1,m.greet/1.5));headY+=max(-1,min(1,Math.atan2(sin(Math.atan2(m.seen.x-m.x,m.seen.z-m.z)-m.dir),cos(Math.atan2(m.seen.x-m.x,m.seen.z-m.z)-m.dir))))*g;headX+=.3*pow(max(0,sin(PI*min(1,m.greet/1.5)*2)),2)}
 if(act==='write'){headX+=.32;headY*=.25;lean=.12}
 if(act==='read'||act==='own'&&task==='book'){headX+=.24-.2*look}
 if(act==='reach'){hy+=.16*sin(u*1.7);hx=.2*sin(u*.8);headX-=.2;headY=.25*sin(u*.8)}
 if(act==='inspect'||act==='serve'||act==='take'){headX+=.28;lean=.1+.04*sin(u*1.4);hx=.12*sin(u*1.1)}
 if(act==='pick'){lean=.38+.08*sin(u*1.6);headX+=.2;hx=.15*sin(u*1.6)}
 if(act==='water'){headX+=.2;hx=.1+.22*sin(u*.8);tools.can.rotation.x=.42+.12*sin(u*1.6)}
 if(act==='hoe'){const s=pow(max(0,sin(u*2.3)),2);lean=.1+.2*(1-s);hy+=.22*s;tools.hoe.rotation.x=.5-.45*s;headX+=.2}
 if(act==='sweep'){hx=.2*sin(u*2.1);tools.broom.rotation.z=.38*sin(u*2.1);headX+=.18;lean=.08}
 if(act==='stir'){hx=.05+.11*cos(u*2.6);hz+=.08*sin(u*2.6);tools.ladle.rotation.set(.12*sin(u*2.6),0,.2*cos(u*2.6));headX+=.25;lean=.08}
 if(act==='dip'){hy+=.17*sin(u*1.3);headX+=.3}
 if(act==='eat'){const s=pulse(u%3.4,.6,1.2,1.7,2.3);hy+=.3*s;hz-=.12*s;headX+=.24*(1-s);lean=.05}
 if(act==='ring'){const s=sin(t*3.1);hy=.5+.3*s;lean=.12-.12*s;headX-=.18;hop=max(0,s)*.05;tools.can.visible=false}
 if(act==='light'){headX-=.24;hy+=.05*sin(u*2)}
 if(act==='offer'){headX+=.16*sin(u)}
 if(act==='office'&&late>=0&&m.id<12&&late!==m.id&&cast[late].path.length&&cast[late].z<-4.2){const l=cast[late],g=Math.atan2(l.x-m.x,l.z-m.z)-m.dir;headY=max(-.9,min(.9,Math.atan2(sin(g),cos(g))))*(m.id%3?1:.25)}
 if(act==='chat'){const on=sin(t*.55+(m.id%2?PI:0)+m.id)>0;headX+=on?.05*sin(t*6.2+m.id):.12*pow(max(0,sin(t*1.8)),6);headY=.06*sin(u);if(on&&task!=='scroll'){hy+=.12*abs(sin(t*3.1));}}
 if(m.nap){headX=.62+.05*sin(t*1.5);headY=.12;lean=.16;hy=-.04}if(m.startle>0){hop+=.22*sin(PI*m.startle);headX-=.35*m.startle}
 base.position.set(m.x,0,m.z);const g=base.position;let y=0;if(m.lie>.001){const bd=m.bed;g.x=V(m.x,bd.x,lp);g.z=V(m.z,bd.z-max(0,1-base.scale.y)*1.75,lp);y=lp*((bd.h??.5)+.4*base.scale.z)+sin(PI*lp)*.35}g.y=y+hop+(m.y||0);base.rotation.set(-H*ease(lp),turn(m.dir,0,lp),0);
 q.dark.visible=lp<.3;{const bd=m.bed;bd.cover.visible=lp>.72;bd.cover.scale.set(.93*traits.build,(.55+.45*base.scale.y)*(1+.022*sin(t*1.25+m.id)),1);bd.folded.visible=lp<.1}
 body.position.y=.128+.019*b+moving*.058*abs(cos(m.step))+sit*(.49/base.scale.y-.128);body.rotation.z=.046*sway+.014*b*(1-lp);body.rotation.x=lean*(1-moving);chest.position.y=.58-.21*nod-.27*sit;chest.rotation.x=.23*nod;skirt.scale.y=(1-.314*nod)*(1-.47*sit);skirt.scale.x=1+.112*nod;
 head.rotation.set((headX+.03*moving)*(1-lp),(headY+.058*sway)*(1-lp),(tilt+look*tilt+.025*sway)*(1-lp)+lp*.12*sin(m.id));
 if(page){page.rotation.z=.296+2.543*ease(((u%6.3)-4.01)/1.01);book.rotation.x=.634+.069*b}
 hands.position.set(hx,hy+.017*b,hz);
 const nap=lp>.6;for(let i=0;i<2;i++){const s=i?1:-1;feet[i].position.z=.063+.23*sway*s+.36*sit;feet[i].position.y=.112+.15*moving*max(0,s*cos(m.step))+sit*(.2+.03*sin(u*1.3+i*2));eyes[i].scale.y=nap||m.nap||nod>.55?.09:((t+m.id*1.884)%(2.7+m.id*.17))<.15?.1:gaze[2];
  let px=s*spread,py=.026,pz=.224;if(act==='write'&&i){px=.05+.13*sin(u*5.1)*.6+.1*sin(u*.9);pz=.27;py=.05}if(act==='ring')py+=s*.09;palms[i].position.set(px,py,pz);palms[i].rotation.z=s*(spread>.17?-.26:.073);
  T0.set(px+hx,hands.position.y+py,hz+pz).sub(arms[i].position);arms[i].scale.z=T0.length()*1.088;arms[i].quaternion.setFromUnitVectors(FZ,T0.normalize());if(form===3)bits[i].rotation.y=s*(.35+.193*sin(u*2.9+i*.116))}
 if(act==='write')tools.quill.position.set(palms[1].position.x,.1,.3);
}

// light of the day
const col=h=>new T.Color(h),SKY=[[0,0x0a0e20,0x5a6cb4,.62,0x7f9ae0,.75,.1],[5,0x10142b,0x6473b4,.7,0x8fa0e4,.8,.2],[6.2,0x4a3f5f,0xa99ac4,.95,0xffb27a,1.7,.55],[8,0x6c7793,0xd3cfe0,1.35,0xffe0ae,2.5,1],[13,0x74849f,0xdcdce6,1.45,0xfff0d0,2.7,1],[17,0x6d6680,0xd8c0c4,1.3,0xffc98a,2.5,.85],[18.6,0x503c60,0xb796b8,1.05,0xff9a5c,2,.45],[20,0x1f2143,0x7d83c0,.85,0x9aa6e8,1.05,.2],[21.5,0x0c1024,0x5c6cb4,.66,0x7f9ae0,.8,.1],[24,0x0a0e20,0x5a6cb4,.62,0x7f9ae0,.75,.1]].map(r=>[r[0],col(r[1]),col(r[2]),r[3],col(r[4]),r[5],r[6]]);
const hour=()=>{const a=DAY[block],b=DAY[block+1];return(a[2]+(b[2]-a[2])*(clock-a[0])/(b[0]-a[0]))%24};
let dayness=1;const GREY=new T.Color();function heaven(){const h=hour();let i=0;while(SKY[i+1][0]<=h)i++;const a=SKY[i],b=SKY[i+1],k=(h-a[0])/(b[0]-a[0]);S.background.lerpColors(a[1],b[1],k);S.fog.color.copy(S.background);hemi.color.lerpColors(a[2],b[2],k);const calm=1-.55*together;S.background.multiplyScalar(calm);S.fog.color.copy(S.background);hemi.intensity=V(a[3],b[3],k)*calm;sun.color.lerpColors(a[4],b[4],k);sun.intensity=V(a[5],b[5],k)*(1-.5*together);dayness=V(a[6],b[6],k)*(1-.55*together);
 const grey=wx.rain*.5+wx.fog*.62+wx.snow*.35;S.background.lerp(GREY.set(0x7f8794).multiplyScalar(.12+.88*dayness),grey);S.fog.color.copy(S.background);sun.intensity*=1-.62*wx.rain-.5*wx.fog-.3*wx.snow;hemi.intensity*=1-.12*wx.rain+.05*wx.snow;dayness*=1-.4*wx.rain-.2*wx.fog;
 const w=h>5.4&&h<19.4?(h-5.4)/14:h<6?(h+4.6)/10:(h-19.4)/10;
 sun.position.set(V(-22,12,w),V(10,19,sin(PI*w)),-17);
 daylight(h,grey)}

// words of prayer: sparks that leave each agent and meet above the cross
const PN=440,sparks=Array.from({length:PN},()=>({a:0,l:0})),pg=new T.BufferGeometry(),pp=new Float32Array(PN*3),pc=new Float32Array(PN*3);pg.setAttribute('position',new T.BufferAttribute(pp,3));pg.setAttribute('color',new T.BufferAttribute(pc,3));const dots=at(S,new T.Points(pg,new T.PointsMaterial({size:1.03,map:emberMap,vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})));dots.frustumCulled=false;
let si=0,owed=0;function emit(c,joint){const p=sparks[si=(si+1)%PN];p.a=0;p.l=joint?5.2:3.4;p.joint=joint;p.x=c.x+sin(c.dir)*.62*c.base.scale.y;p.y=.99*c.base.scale.y;p.z=c.z+cos(c.dir)*.62*c.base.scale.y;p.s=rand()*6;p.c=col(parseInt(c.iris,16)).lerp(col(0xffa02b),.72)}
function drift(dt){owed+=dt*(together>.25?together*69:0);while(owed>1){owed--;const l=cast.filter(c=>c.there&&c.s.act==='office');if(l.length)emit(l[Math.floor(rand()*l.length)],true)}for(const c of cast)if(c.there&&c.s.act==='pray'&&rand()<dt*1.5)emit(c,false);
 if(engineState&&engineConnected){const pop=12+souls.length;for(const a of engineState.agents){if(a.phase!=='praying'&&a.phase!=='thinking')continue;const rid=residentForAgent(a.id,pop);if(rid<12&&rand()<dt*(a.phase==='praying'?4.2:1.4))emit(cast[rid],false)}}
 sparks.forEach((p,i)=>{let g=0;if(p.a<p.l){p.a+=dt;const k=p.a/p.l;if(p.joint){const r=.048+.31*k+.62*max(0,k-.55);thread(pp,i*3,p.x,p.y,p.z,k);pp[i*3]+=sin(p.a*3+p.s)*r;pp[i*3+2]+=cos(p.a*3+p.s)*r}else{pp[i*3]=p.x+.2*sin(p.a*2+p.s);pp[i*3+1]=p.y+p.a*.85;pp[i*3+2]=p.z}g=sin(PI*pow(min(1,k),.63))*(p.joint?1.47:2.2)}pc[i*3]=p.c?p.c.r*g:0;pc[i*3+1]=p.c?p.c.g*g:0;pc[i*3+2]=p.c?p.c.b*g:0});pg.attributes.position.needsUpdate=pg.attributes.color.needsUpdate=true}

// AI-Model: gpt-6.3-astra
// A painted valley: each ridge is a different cut of the same mountain range.
const valley=(()=>{
 const saved=seed;seed=381;const c=document.createElement('canvas');c.width=4096;c.height=1024;
 const g=c.getContext('2d'),w=c.width,h=c.height;
 function wash(y,y2,a,b){const l=g.createLinearGradient(0,y,0,y2);l.addColorStop(0,a);l.addColorStop(1,b);g.fillStyle=l;g.fillRect(0,y,w,y2-y)}
 wash(0,322,'#548eaf','#ffefd7');wash(322,h,'#ffefd7','#b5c6bb');
 for(let layer=0;layer<6;layer++){
  const hi=199+layer*87,color=['#98a8a5','#72949b','#476773','#354d53','#243b40','#172e31'][layer];
  const points=[];
  function cut(a,y,b,z){if(b-a<5){points.push([a,y]);return}const mid=(y+z)*.5+(rand()-.5)*Math.pow(b-a,.82)*1.78;cut(a,y,(a+b)/2,mid);cut((a+b)/2,mid,b,z)}
  for(let x=0;x<w;x+=256)cut(x,hi+47*sin(x/151+layer*4),x+256,hi+47*sin((x+256)/151+layer*4));points.push([w,hi]);
  g.fillStyle=color;g.beginPath();g.moveTo(0,h);for(const [x,y]of points){g.lineTo(x,y);if(layer>1&&rand()<.79){const l=layer*layer*(.33+rand());g.lineTo(x+1.2,y-l*.66);g.lineTo(x+4,y+2)}}g.lineTo(w,h);g.fill();
  wash(hi-37,hi+160,'#d6d7cc00','#b0c3bb');wash(hi+160,h,'#b0c3bb','#bac5b1');
 }
 wash(613,940,'#9bb6af00','#8fa9a9');wash(940,1024,'#8fa9a9','#9bb2aa');seed=saved;
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 const m=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{angle:{value:0},map:{value:tex},tint:{value:col(0xffffff)},mist:{value:0},pan:{value:new T.Vector2()},fogTint:{value:col(0xffffff)}},
  vertexShader:`varying vec2 st;void main(){st=position.xy;gl_Position=vec4(st,1.,1.);}`,
  fragmentShader:`uniform sampler2D map;uniform vec3 tint,fogTint;uniform float mist,angle;uniform vec2 pan;varying vec2 st;
  void main(){vec2 uv=vec2(.5+pan.x+st.x*pan.y,.51+angle+st.y*.315);vec3 c=texture2D(map,uv).rgb*tint;
  gl_FragColor=vec4(mix(c,fogTint,mix(mist,1.,1.-smoothstep(.17,.49,uv.y))),1.);
  #include <colorspace_fragment>
  }`});
 const back=at(S,new T.Mesh(new T.PlaneGeometry(2,2),m));back.frustumCulled=false;back.renderOrder=-100;
 return m.uniforms;
})();
// World-space projection painted once. Red: skylight; green: shafts; blue: contact shadows.
const shade=(()=>{
 const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d');g.scale(20,20);g.translate(25.6,25.6);
 g.fillStyle='red';g.fillRect(-26,-26,52,52);
 for(const [a,b,x,z] of rooms){const l=g.createLinearGradient(0,b,0,z);l.addColorStop(0,'#100000');l.addColorStop(.7,'#350000');l.addColorStop(1,'#790000');g.fillStyle=l;g.fillRect(a,b,x-a,z-b)}
 g.globalCompositeOperation='lighter';
 function spot(x,z,w,d,k,channel=2){g.save();g.translate(x,z);g.scale(w,d);const l=g.createRadialGradient(0,0,0,0,0,1);const v=channel===2?'0,0,255':'0,255,0';l.addColorStop(0,`rgba(${v},${k})`);l.addColorStop(1,`rgba(${v},0)`);g.fillStyle=l;g.fillRect(-1,-1,2,2);g.restore()}
 for(const [x,z,h] of pines)spot(x,z,h*.52,h*.52,.9);
 for(const [a,,b,x,,z]of solid){const n=Math.ceil(Math.hypot(x-a,z-b)*2);for(let i=0;i<=n;i++)spot(V(a,x,i/n),V(b,z,i/n),1.1,1.1,.36)}
 for(const [x,z,w,d] of [[-2.8,0,2,2],[0,1.4,1.5,1.4],[10.4,1,1.6,1.5],[13.5,3.35,2.2,1.1],[12.7,-7.2,4,1.88],[12.7,-11,4,1.8],[-13.2,-5.7,2.4,1.28],[-14,-8,1.3,1.3],[-12,-8,1.3,1.3],...beds.map(b=>[b.x,b.z-1,1.1,2])])spot(x,z,w,d,.89);
 // Shadows of the mullions fall across the desks, dining tables and the aisle.
 for(const [x,y,z,w]of lampWindows){
  const l=y*1.42;g.save();g.translate(x+.29*l,z+l);g.transform(1,0,.29,1,0,0);spot(0,0,w*1.28,3.8,.58,1);
  g.fillStyle='#00b100';for(const s of [-1,1])for(let i=0;i<3;i++)g.fillRect(s*w*.224-w*.189,(i-1.5)*1.21,w*.378,1.13);g.restore();
 }
 for(let [x,z]of [[-15,1],[-15,4.7],[9,.1],[13,1.1],[2,1],[-2,-9],[1,-7]]){
  g.save();g.translate(x,z);g.rotate(-.71);spot(0,0,1.72,4.3,.74,1);g.fillStyle='#00a800';for(let i of [-1,1])g.fillRect(i*.4-.32,-1.8,.64,3.8);g.restore();
 }
 const tex=new T.CanvasTexture(c);tex.flipY=false;return tex;
})();
const mistLow={value:0},sunlight={value:1},answer={value:0},phase={value:0};
function illumine(material){material.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{atlas:{value:shade},sunlight,answer,phase,mistLow,skyMist:valley.fogTint});
 s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
 vec4 atSite=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 atSite=instanceMatrix*atSite;
 #endif
 site=(modelMatrix*atSite).xyz;`);
 s.fragmentShader='varying vec3 site;uniform sampler2D atlas;uniform vec3 skyMist;uniform float sunlight,answer,phase,mistLow;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
 vec3 chart=texture2D(atlas,site.xz/51.2+.5).rgb;
 float height=smoothstep(.14,3.,site.y),lit=mix(chart.r,1.,height),ray=chart.g*(1.-height)*sunlight;
 outgoingLight*=mix(.49,1.,lit)*(1.-.75*chart.b*(1.-height));
 outgoingLight+=ray*(diffuseColor.rgb+.052)*vec3(2.7,1.41,.38);
 float dist=length(site.xz-vec2(0.,-11.));
 float tide=.5+.5*cos(dist*.4-phase);
 outgoingLight+=answer*(.09+.91*tide*tide*tide)*(diffuseColor.rgb+.033)*vec3(1.43,.74,.19)*(.43+.57*max(0.,normal.y))*(1.-.49*chart.b);
 outgoingLight=mix(outgoingLight,skyMist,smoothstep(.65+mistLow,9.5+mistLow*1.55,-site.y)*.96);
 #include <opaque_fragment>`);
}}
// Thin planes of light, feathered on both axes. The floor pattern is part of the lighting pass.
const shafts=(()=>{
 const P=[],uv=[];
 function sheet(x,y,z,x1,y1,z1,w,w1){
  for(const [u,v]of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){P.push(V(x,x1,v)+(u-.5)*V(w,w1,v),V(y,y1,v),V(z,z1,v));uv.push(u,v)}
 }
 for(let [x,y,z,w]of lampWindows){const l=y*1.42;sheet(x,y+.72,z,x+.29*l,.05,z+l+1,w,w*1.64)}
 for(let s of [-1,1])sheet(.6*s,5.36,-15.58,s*1.46+.8,.1,-7.4,1.04,2.54);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const m=new T.ShaderMaterial({uniforms:{power:{value:1}},side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 u;uniform float power;void main(){float f=sin(u.x*3.14159);float s=.52+.35*pow(sin(u.x*9.425),4.)+.13*abs(cos(u.x*32.));gl_FragColor=vec4(1.,.79,.42,power*f*s*(1.-u.y));}`});m.forceSinglePass=true;at(S,new T.Mesh(g,m));return m;
})();
const dayGold=col(0xffdb88),blueFill=col(0x97bdcb),nightSky=col(0x243251),haze=col(0xa9baba),dusk=col(0xe7917b),warmWhite=col(0xfff6e2);
function daylight(h,grey){
 const day=ease((h-5.25)/2.5)*ease((20.1-h)/2.65),sunset=4*day*(1-day),dry=1-min(1,grey*1.68);
 sunlight.value=day*dry*(1-.9*together);answer.value=together*(.81+.19*cos((bellT-6.7)*tau/9));phase.value=bellT*tau/9;
 shafts.uniforms.power.value=.54*sunlight.value+.1*together;
 sun.color.lerp(dayGold,day*.73);sun.intensity*=1+day*.84*dry;
 hemi.color.lerp(blueFill,.65*day);hemi.intensity*=1-.24*day;hemi.groundColor.set(0x926451);
 rim.position.set(-3,3,7);rim.color.lerpColors(blueFill,dayGold,together);rim.intensity=.94-.07*day+.44*answer.value;
 valley.tint.value.lerpColors(nightSky,warmWhite,day).lerp(dusk,sunset*.68).multiplyScalar(1-.69*together);
 S.fog.color.lerpColors(nightSky,haze,day).lerp(dusk,.45*sunset).multiplyScalar(1-.5*together);valley.fogTint.value.copy(S.fog.color);
 valley.mist.value=.04+.89*grey;
}
// Twelve streams, one upward flight. The lower end is anchored to the praying hands.
function thread(a,i,x,y,z,k){
 const f=min(1,k/.56),u=ease(f),b=max(0,(k-.56)/.44),s=sin(f*PI);
 a[i]=x*(1-u)+.13*s* sin(z+t*1.8)+b*.34*sin(12*b-t);
 a[i+1]=V(y,4.47,f)+.39*s+b*5.1+b*b*6.3;
 a[i+2]=V(z,-12.84,u)+.14*s*cos(t*1.25+x)+b*.49*cos(12*b-t);
}
const ascension=(()=>{
 const n=64,P=new Float32Array(12*n*3),C=new Float32Array(P.length),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('color',new T.BufferAttribute(C,3));
 const m=at(S,new T.Points(g,new T.PointsMaterial({size:.86,map:emberMap,vertexColors:true,blending:T.AdditiveBlending,transparent:true,fog:false,depthWrite:false})));m.frustumCulled=false;
 const dust=at(S,new T.Points(pg,new T.PointsMaterial({size:.061,vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})));dust.frustumCulled=false;
 // Three braided filaments above the altar, punctuated by points of light.
 const turns=136,braid=new Float32Array(3*turns*3),hue=new Float32Array(braid.length),plume=new T.BufferGeometry();
 plume.setAttribute('position',new T.BufferAttribute(braid,3));plume.setAttribute('color',new T.BufferAttribute(hue,3));
 const strands=at(S,new T.Points(plume,m.material));strands.frustumCulled=false;
 const flare=document.createElement('canvas');flare.width=flare.height=64;const ink=flare.getContext('2d');ink.fillStyle='#fff';ink.beginPath();ink.moveTo(32,0);ink.quadraticCurveTo(34,30,57,32);ink.quadraticCurveTo(34,34,32,64);ink.quadraticCurveTo(30,34,7,32);ink.quadraticCurveTo(30,30,32,0);ink.fill();
 const glints=at(S,new T.Points(pg,new T.PointsMaterial({map:new T.CanvasTexture(flare),size:.29,vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})));glints.frustumCulled=false;
 const halo=bloom(S,0,4.47,-12.84,5.3,0xffad35,0),star=bloom(S,0,4.47,-12.84,1.73,0xffec8b,0);
 return ()=>{
  const k=distant?0:answer.value;star.visible=halo.visible=m.visible=strands.visible=glints.visible=k>.008;if(!m.visible)return;
  for(let l=0;l<3;l++)for(let j=0;j<turns;j++){
   const b=j/turns,i=(turns*l+j)*3,a=b*13+l*tau/3-t*1.65,w=(.12+.47*b)*(.68+.32*cos(b*10-t*2.1));
   thread(braid,i,0,0,0,.56+b*.44);braid[i]+=cos(a)*w;braid[i+2]+=sin(a)*w;
   const light=k*(.25+.64*pow(.5+.5*sin(16*b-t*4),4))*(1-ease((b-.69)/.31));
   hue[i]=light;hue[i+1]=light*.68;hue[i+2]=light*.21;
  }
  plume.attributes.position.needsUpdate=plume.attributes.color.needsUpdate=true;
  halo.material.opacity=.83*k;star.material.opacity=k;star.scale.setScalar(1.73+.39*sin(t*3));
  for(const c of cast){
   const scale=c.base.scale.y,lift=pulse(bellT%9,4.2,6.3,7.8,9),x=c.x+sin(c.dir)*(.63+.11*lift)*scale,z=c.z+cos(c.dir)*(.63+.11*lift)*scale,y=(.89+.28*lift-.23*pulse(bellT%9,1,2.6,4.1,5.8))*scale;
   for(let j=0;j<n;j++){
    const u=j/(n-1),i=(c.id*n+j)*3,f=u*.56;
    thread(P,i,x,y,z,f);
    const ribbon=sin(u*PI)*.091;P[i]+=ribbon*sin(t*1.6+u*9+z);P[i+1]+=ribbon*cos(t+u*6+x);
    const crest=max(0,cos(t*2.44-u*7+c.id*.11)),v=c.s.act==='office'&&c.there?k*(.15+.43*crest**5+1.46*max(0,1-j/6)**2):0;
    C[i]=v;C[i+1]=v*.55;C[i+2]=v*.13;
   }
  }
  g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
 };
})();

// Real recordings only (web/assets/sounds, CC0 from Freesound). Loaded lazily only when sound is toggled on.
const SOUND_NAMES = ["bell", "birds", "fire", "night", "page", "rain", "step1", "step2", "step3", "step4", "wind"]
let heard = false, ac = null, master, noisy = false
const loops = {}, shots = {}, lastStep = new Map()
let lastSwing = 0, pageT = 0
async function sound(on) {
  noisy = on
  if (on && !ac) {
    ac = new AudioContext()
    master = ac.createGain()
    master.gain.value = 0
    const lim = ac.createDynamicsCompressor()
    master.connect(lim).connect(ac.destination)
    await Promise.all(
      SOUND_NAMES.map(async (k) => {
        const res = await fetch(`./assets/sounds/${k}.webm`)
        const b = await ac.decodeAudioData(await res.arrayBuffer())
        if (["birds", "rain", "night", "wind", "fire"].includes(k)) {
          const s = ac.createBufferSource(), g = ac.createGain()
          s.buffer = b
          s.loop = true
          g.gain.value = 0
          s.connect(g).connect(master)
          s.start()
          loops[k] = g
        } else shots[k] = b
      })
    )
    heard = true
  }
  if (ac) {
    await ac.resume()
    master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.25)
  }
}
function shot(k, vol, x = 0, speed = 1) {
  if (!noisy || !shots[k] || vol < 0.012) return
  const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner()
  s.buffer = shots[k]
  s.playbackRate.value = speed
  g.gain.value = vol
  p.pan.value = max(-0.8, min(0.8, x))
  s.connect(g).connect(p).connect(master)
  s.start()
}
const hearths = [[9, -13, 1], [10.4, 1, 0.8], [0, -14, 0.45]]
function listen() {
  if (!noisy || !ac || !heard) return
  const now = ac.currentTime
  const set = (k, v) => loops[k].gain.setTargetAtTime(rate ? v : 0, now, 0.5)
  const h = hour(), light = h > 5.2 && h < 20 ? 1 : 0, near = max(0.12, min(1, 16 / r)), dry = 1 - max(wx.rain, wx.snow, wx.fog * 0.6)
  set("birds", light * dry * (h < 9 ? 0.5 : 0.26))
  set("night", (1 - light) * dry * 0.3)
  set("rain", wx.rain * 0.62)
  set("wind", 0.05 + wx.snow * 0.3 + wx.fog * 0.2 + (1 - light) * 0.05)
  let f = 0
  for (const [x, z, k] of hearths) f = max(f, k * max(0, 1 - Math.hypot(center.x - x, center.z - z) / 7))
  set("fire", f * near * 0.55)
  if (!rate) return
  const sw = Math.floor((t * 3.1) / PI)
  if (ringA > 0.35 && sw !== lastSwing && sw % 2 === 0) shot("bell", 0.55 * ringA * (0.55 + 0.45 * near), (6.25 - center.x) / 24)
  lastSwing = sw
  for (const c of cast) {
    const n = Math.floor(c.step / PI)
    if (n !== lastStep.get(c) && c.walk > 0.4) {
      const d = Math.hypot(c.x - center.x, c.z - center.z)
      if (r < 24 && d < 7 && rate <= 1) shot("step" + (1 + ((n + c.id) % 4)), 0.32 * near * (1 - d / 7) * (follow === c.id ? 1.3 : 0.7), (c.x - center.x) / 9, 0.9 + c.id * 0.02)
    }
    lastStep.set(c, n)
  }
  if (now > pageT) {
    pageT = now + 4 + rand() * 5
    const c = cast.find((c) => c.there && (c.s.act === "read" || c.s.act === "write") && !c.nap && Math.hypot(c.x - center.x, c.z - center.z) < 5)
    if (c && r < 20 && rate <= 1) shot("page", 0.3 * near, (c.x - center.x) / 9)
  }
}

// AI-Model: claude-opus-5-6
// The mountain around the abbey. Every thirty-two newcomers found a court on the next ledge: its own shrine, two crafts, a common hall.
const CAP=32,CW=16,CD=13.5,PW=15.4,PD=12.9,HX=PW/2,HZ=PD/2;
const near2=(a,b,c=1e-3)=>abs(a-b)<c,hash=(a,b=0)=>{let h=Math.imul(a+101,374761393)^Math.imul(b+57,668265263);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};

// One light for all terraces and for everybody who lives there.
const TU={hemiSky:{value:col(0xffffff)},hemiLow:{value:col(0xffffff)},sunCol:{value:col(0xffffff)},sunDir:{value:new T.Vector3(0,1,0)},rimCol:{value:col(0xffffff)},rimDir:{value:new T.Vector3(0,0,1)},night:{value:0},pane:{value:1},answer,phase,mistLow,fogTint:valley.fogTint,fogD:{value:.002},snow:{value:0},shadeMap:{value:null},shadeM:{value:new T.Matrix4()},shadeOn:{value:0},reach:{value:40}};
const LIGHT=`uniform vec3 hemiSky,hemiLow,sunCol,sunDir,rimCol,rimDir,fogTint;uniform float night,pane,answer,phase,mistLow,fogD,snow,shadeOn,reach;uniform sampler2D shadeMap;uniform mat4 shadeM;
float shade1(vec3 p){return step(p.z,texture2D(shadeMap,p.xy).r);}
float shadeAt(vec3 w){if(shadeOn<.5)return 1.;vec4 q=shadeM*vec4(w,1.);vec3 p=q.xyz*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;p.z-=.0011;vec2 f=fract(p.xy*2048.-.5),b=(floor(p.xy*2048.-.5)+.5)/2048.;const float e=1./2048.;
 return mix(mix(shade1(vec3(b,p.z)),shade1(vec3(b+vec2(e,0.),p.z)),f.x),mix(shade1(vec3(b+vec2(0.,e),p.z)),shade1(vec3(b+vec2(e,e),p.z)),f.x),f.y);}
vec3 lit(vec3 alb,vec3 n,vec3 w,float ao,float warm,float glow,float open){
 alb=mix(alb,vec3(.62,.68,.83),snow*open*smoothstep(.3,.62,n.y));
 vec3 c=alb*(mix(hemiLow,hemiSky,.5+.5*n.y)+rimCol*max(0.,dot(n,rimDir))+sunCol*max(0.,dot(n,sunDir))*shadeAt(w+n*.09))*.3183*ao;
 c+=alb*warm*vec3(1.7,.74,.2)*(.12+.88*night+.7*answer);
 float d=length(w.xz-vec2(0.,-11.)),tide=.5+.5*cos(d*.4*min(1.,40./reach)-phase);
 c+=answer*(.07+.8*tide*tide*tide)*(alb+.033)*vec3(1.43,.74,.19)*(.43+.57*max(0.,n.y))*ao;
 if(glow>1.5)c=alb*pane;else if(glow>.5)c=alb;
 c=mix(c,fogTint,smoothstep(.65+mistLow,9.5+mistLow*1.55,-w.y)*.96);
 float f=fogD*gl_FragCoord.z/gl_FragCoord.w;return mix(fogTint,c,exp(-f*f));}`;
const townM=new T.ShaderMaterial({uniforms:TU,vertexShader:`attribute vec3 color;attribute vec4 k;varying vec3 vC,vN,vW;varying vec4 vK;void main(){vec4 p=vec4(position,1.);vec3 n=normal;
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
 #endif
 vC=color;
 #ifdef USE_INSTANCING_COLOR
 if(k.z<.5)vC*=instanceColor;
 #endif
 vN=normalize(n);vK=k;vW=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
 fragmentShader:LIGHT+`varying vec3 vC,vN,vW;varying vec4 vK;void main(){gl_FragColor=vec4(lit(vC,normalize(vN),vW,vK.x,vK.y,vK.z,vK.w),1.);
 #include <colorspace_fragment>
 }`});

// Melt a group into one geometry. The view never turns behind the buildings, so faces that look away are left out.
function melt(root,lamps=[],{open=1,keepBack=false,least=0}={}){root.updateMatrixWorld(true);const P=[],Q=[],C=[],K=[],n=new T.Vector3(),v=new T.Vector3(),N=new T.Matrix3(),c0=new T.Color();
 const bs=new T.Vector3(),bt=new T.Vector3();root.traverse(o=>{if(!o.isMesh)return;if(least){o.geometry.boundingBox||o.geometry.computeBoundingBox();const b=o.geometry.boundingBox.getSize(bs).multiply(bt.setFromMatrixScale(o.matrixWorld)).toArray().sort((a,b)=>b-a);if(b[0]*b[1]<(o.userData.g?least*.4:least))return}const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry,a=g.attributes,m=o.material,gl=o.userData.g??(m.isMeshBasicMaterial?1:0),op=o.userData.o??open;N.getNormalMatrix(o.matrixWorld);
  for(let i=0;i<a.position.count;i+=3){n.fromBufferAttribute(a.normal,i).applyMatrix3(N).normalize();if(n.y<-.7||!keepBack&&n.z<-.72)continue;
   for(let j=0;j<3;j++){n.fromBufferAttribute(a.normal,i+j).applyMatrix3(N).normalize();v.fromBufferAttribute(a.position,i+j).applyMatrix4(o.matrixWorld);P.push(v.x,v.y,v.z);Q.push(n.x,n.y,n.z);const u=min(1,max(0,v.y/1.3)),ao=v.y<-.05?.86:n.y>.6?1:.6+.4*u;let w=0;for(const[x,y,z,s]of lamps){const d=((v.x-x)**2+(v.y-y)**2+(v.z-z)**2)/(s*s);const f=max(0,.35+.65*(n.x*(x-v.x)+n.y*(y-v.y)+n.z*(z-v.z))/Math.hypot(x-v.x,y-v.y,z-v.z,.01));w+=.9*f/(1+3*d)*max(0,1-d/5)}
    c0.copy(m.color);C.push(c0.r,c0.g,c0.b);K.push(o.userData.ao??ao,min(1.3,w),gl,op)}}});
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(Q,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('k',new T.Float32BufferAttribute(K,4));return g}
const tint=(o,g,open)=>{o.userData.g=g;if(open!==undefined)o.userData.o=open;return o};
const archShape=(w,h,s)=>{const q=new T.Shape();q.moveTo(-w,0);q.lineTo(w,0);q.lineTo(w,h);for(let i=1;i<=4;i++){const u=i/4;q.lineTo(w*(1-u*u),h+s*(1.38*u-.38*u*u))}for(let i=3;i>=0;i--){const u=i/4;q.lineTo(-w*(1-u*u),h+s*(1.38*u-.38*u*u))}q.closePath();return new T.ShapeGeometry(q)};
function glassAt(p,x,y,z,w,h,hue,s=w*1.3){mesh(p,archShape(w+.13,h+.05,s+.13),x,y-.07,z,wallD);const m=tint(mesh(p,archShape(w,h,s),x,y,z+.03,hue),2);box(p,x,y+h*.55,z+.05,.05,h*1.1+s,.03,night);for(const u of[.32,.72])box(p,x,y+h*u,z+.05,w*2,.045,.03,night);const d=tint(mesh(p,cube,x,y+h+s*.25,z+.045,'ffe9a8'),2);d.scale.set(w*.62,w*.62,.02);d.rotation.z=PI/4;box(p,x,y-.12,z+.08,w*2+.4,.12,.3,capC);return m}
function roofSpire(p,x,y,z,w,h,c=0x294047){const m=pillar(p,x,y+h/2,z,.02,h,w*.707,c,4);m.rotation.y=PI/4;box(p,x,y,z,w+.06,.12,w+.06,0x23323c)}
function gable(p,x,y,z,w,h,d,c=0x30494a){for(const s of[-1,1]){const l=Math.hypot(w/2,h),m=box(p,x+s*w/4,y+h/2,z,l+.12,.14,d,c);m.rotation.z=-s*Math.atan2(h,w/2)}}
const prism=(p,x,y,z,w,h,d,c)=>{const q=new T.Shape();q.moveTo(-w/2,0);q.lineTo(w/2,0);q.lineTo(0,h);q.closePath();return mesh(p,new T.ExtrudeGeometry(q,{depth:d,bevelEnabled:false}),x,y,z-d/2,c)};
function pierT(p,x,z,h,w=.5,top=1){box(p,x,h/2,z,w,h,w,wallC);box(p,x,h,z,w+.18,.14,w+.18,capC);box(p,x,.16,z,w+.16,.32,w+.16,wallD);if(top)roofSpire(p,x,h+.1,z,w+.1,top)}
function lantern(p,x,z){pillar(p,x,.75,z,.05,1.5,.08,0x302431,6);box(p,x,1.52,z,.32,.06,.32,brass);tint(box(p,x,1.72,z,.22,.32,.22,'ffb64a'),1);box(p,x,1.93,z,.36,.07,.36,brass);pillar(p,x,2.04,z,.02,.16,.2,brass,4)}
function candles(p,list,r=.05){for(const[x,y,z,h]of list){pillar(p,x,y+h/2,z,r,h,r,0xffdd91,5);tint(pillar(p,x,y+h+.09,z,.006,.18,r*.85,'ffc552',5),1)}}

// the hall floor, with the undercroft that carries it
function baseTile(v,least=0){const g=new T.Group(),tilesC=[[0x827764,0x746957,0x958572],[0x6b4430,0x734b33,0x603c2c],[0x6e4a49,0x7a5450,0x624249]][v],lamps=[[-5.6,1.7,6.05,2.4],[4.9,1.7,6.05,2.4],[0,1.6,-4.4,3.8]];seed=77+v;
 // undercroft: buttresses and small lit windows in the retaining wall
 box(g,0,-12,HZ-.22,PW-.3,23.9,.4,0x625c55);box(g,0,-.12,HZ-.1,PW,.2,.5,capC);box(g,0,-3.1,HZ-.08,PW-.2,.18,.3,wallD);
 for(const s of[-1,1]){box(g,s*(HX-.15),-12,0,.4,23.8,PD-.2,0x57534f);box(g,s*(HX-.1),-.12,0,.5,.2,PD,capC)}
 for(let i=0;i<5;i++){const x=-6.9+i*3.45;box(g,x,-1.75,HZ+.02,.52,3.3,.42,wallC);box(g,x,-7.7,HZ+.02,.62,8.8,.62,wallD);box(g,x,-3.32,HZ+.05,.74,.2,.66,capC);if(i<4){const X=x+1.725;glassAt(g,X,-2.45,HZ,.36,.86,['f0a040','ffc35c','e88a3a'][(i+v)%3]);if(i%2===v%2)mesh(g,archShape(.8,1.7,.9),X,-6.6,HZ,0x35343a)}}
 // parapets, gates and corner piers; the right front corner stays open for the stair
 for(const s of[-1,1]){box(g,s*(HX-.2),.36,-1.9,.34,.72,7.6,wallC);box(g,s*(HX-.2),.74,-1.9,.46,.1,7.7,capC);for(const z of[1.95,3.45,5.35])pierT(g,s*(HX-.22),z,z>5?1:1.35,.42,z<2&&v!==1?.7:0);pierT(g,s*(HX-.35),-HZ+.45,2.5+.3*v,.56,1.25);
  if(v===1)for(let i=0;i<3;i++){const x=s*(HX-.2),z=-4.7+i*2.2;box(g,x,1.2,z,.24,1.1,.24,wallC);box(g,x,1.78,z,.36,.1,.36,capC)}if(v===1)box(g,s*(HX-.2),1.88,-2.5,.3,.16,5,wallD)}
 box(g,-.75,.24,HZ-.2,13.4,.48,.3,wallC);box(g,-.75,.5,HZ-.2,13.5,.09,.42,capC);lantern(g,-5.6,6.05);lantern(g,4.9,6.05);
 box(g,-4.9,.36,-HZ+.25,5,.72,.36,wallC);box(g,-4.9,.76,-HZ+.25,5.1,.1,.48,capC);box(g,4.9,.18,-HZ+.2,5,.36,.3,wallD);
 const geo=melt(g,lamps,{least}),P=[],Q=[],C=[],K=[],solids=[[-HX,-6.5,-5.9,3.2,.8],[5.9,-4.8,HX,3.2,.8],[-2.2,-6.4,2.2,-4.9,1],[-HX,5.9,6,6.6,.5]],c=new T.Color();const nx=15,nz=13;
 const aoAt=(x,z)=>{let a=1;for(const[x0,z0,x1,z1,k]of solids){const d=Math.hypot(max(x0-x,0,x-x1),max(z0-z,0,z-z1));a*=1-k*.55*max(0,1-d/1.35)}return a},warmAt=(x,z)=>lamps.reduce((w,[a,b,d,s])=>{const q=((x-a)**2+b*b+(z-d)**2)/(s*s);return w+.9*(.35+.65*b/Math.sqrt((x-a)**2+b*b+(z-d)**2))/(1+3*q)*max(0,1-q/5)},0);
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const g2=.02,x0=-HX+i*PW/nx+g2,x1=-HX+(i+1)*PW/nx-g2,z0=-HZ+j*PD/nz+g2,z1=-HZ+(j+1)*PD/nz-g2,carpet=v!==1&&abs(x0+x1)<1.2&&j>1&&j<11;c.set(carpet?[0x6d2836,0,0x34506b][v]:tilesC[Math.floor(rand()*3)]);for(const[x,z]of[[x0,z0],[x0,z1],[x1,z1],[x0,z0],[x1,z1],[x1,z0]]){P.push(x,0,z);Q.push(0,1,0);C.push(c.r,c.g,c.b);K.push(aoAt(x,z),min(1.3,warmAt(x,z)),0,0)}}
 c.set(dark);for(const[x,z]of[[-HX,-HZ],[-HX,HZ],[HX,HZ],[-HX,-HZ],[HX,HZ],[HX,-HZ]]){P.push(x,-.03,z);Q.push(0,1,0);C.push(c.r*1.6,c.g*1.6,c.b*1.6);K.push(.8,0,0,0)}
 return fuse(geo,P,Q,C,K)}
function fuse(g,P,Q,C,K){const o=new T.BufferGeometry(),a=g.attributes;for(const[n,x,s]of[['position',P,3],['normal',Q,3],['color',C,3],['k',K,4]]){const t=new Float32Array(a[n].array.length+x.length);t.set(a[n].array);t.set(x,a[n].array.length);o.setAttribute(n,new T.BufferAttribute(t,s))}return o}

const shrineLamps=[[0,1.5,-3.9,2.8]];
function altarT(p,w=1.7){box(p,0,.1,-5.1,w+1.7,.2,2,slab);box(p,0,.28,-5.35,w+1,.2,1.5,stone);box(p,0,.74,-5.5,w,.72,.72,oak);box(p,0,1.13,-5.5,w+.2,.12,.86,cream);box(p,0,.76,-5.12,.5,.62,.03,0x79172b);const l=[];for(let s of[-1,1])for(let i=0;i<3;i++)l.push([s*(.38+.2*i),1.19,-5.42,.2+.13*((i*2+(s>0?1:0))%3)]);candles(p,l)}
const shrines=[
 g=>{altarT(g);box(g,0,2.7,-6.1,4,5.4,.4,0x3c3a58);prism(g,0,5.4,-6.1,4,2,.4,0x3c3a58);gable(g,0,5.45,-6.1,4.3,2.15,.62);for(const s of[-1,1]){pierT(g,s*2.05,-6,4.9,.5,1.5);glassAt(g,s*1.02,1.75,-5.88,.36,2,s<0?'3a6cb0':'4a86c4')}glassAt(g,0,1.75,-5.88,.44,2.7,'e0913c');cross(g,0,8.05,-6.1,.5)},
 g=>{altarT(g);box(g,0,1.6,-6.1,3.9,3.2,.44,wallC);box(g,0,3.25,-6.1,4.1,.14,.6,capC);for(const s of[-1,1]){glassAt(g,s*1.15,1.35,-5.86,.38,1.15,'ffba57');box(g,s*.55,4.3,-6.1,.3,2.1,.5,wallC);roofSpire(g,s*1.72,3.35,-6.1,.5,1.1)}box(g,0,5.36,-6.1,1.6,.16,.76,capC);roofSpire(g,0,5.45,-6.1,1.5,2.5);pillar(g,0,4.62,-6,.12,.55,.36,brass,8);tint(pillar(g,0,4.33,-6,.37,.07,.4,'ffce69',8),1);cross(g,0,8.2,-6.1,.36);cross(g,0,2,-5.8,.62)},
 g=>{altarT(g);box(g,0,2.4,-6.1,3.3,4.8,.4,0x413c50);const R0=1.12;pillar(g,0,3.2,-5.92,R0+.16,.2,R0+.16,capC,16).rotation.x=PI/2;const d=tint(mesh(g,new T.CircleGeometry(R0,16),0,3.2,-5.8,'2c5a9e'),2);for(let i=0;i<8;i++){const a=i*PI/4,m=tint(mesh(g,new T.CircleGeometry(.23,6),.7*sin(a),3.2+.7*cos(a),-5.78,i%2?'d8573f':'f0a948'),2);beam(g,0,3.2,R0*sin(a+PI/8),3.2+R0*cos(a+PI/8),-5.77,.05,.03,wallD)}tint(mesh(g,new T.CircleGeometry(.3,8),0,3.2,-5.75,'ffe39a'),2);for(const s of[-1,1]){pillar(g,s*1.95,2.9,-6.05,.42,5.8,.46,wallC,8);pillar(g,s*1.95,5.8,-6.05,.55,.18,.5,capC,8);pillar(g,s*1.95,6.9,-6.05,.02,2.1,.6,0x294047,8);glassAt(g,s*1.95,4.1,-5.6,.13,.8,'ffb953')}prism(g,0,4.8,-6.1,3.3,1.2,.4,0x413c50);gable(g,0,4.82,-6.1,3.5,1.3,.6);cross(g,0,6.6,-6.1,.4)},
 g=>{altarT(g,1.3);for(const s of[-1,1])for(const z of[-6.15,-4.5])pierT(g,s*1.75,z,3.1,.34,0);for(const s of[-1,1])ogive(g,s*0,3.05,s<0?-6.15:-4.5,1.6,1.25,.16,capC);roofSpire(g,0,4.35,-5.35,3.5,2.5,0x3b3047);for(const s of[-1,1])for(const z of[-6.15,-4.5])roofSpire(g,s*1.75,3.2,z,.5,1.2);cross(g,0,2.35,-5.75,.95);cross(g,0,7.15,-5.35,.42)}];
// eight crafts for the side aisles; right-hand ones are the same rooms turned about
const crafts=[
 ['garden',g=>{for(let i=0;i<4;i++){const z=-4+i*2;box(g,-6.65,.14,z,1.35,.28,1.45,wood);box(g,-6.65,.27,z,1.2,.06,1.3,soil);for(let a=0;a<3;a++)for(let b=0;b<3;b++){const x=-7.05+a*.4,y=z-.42+b*.42;if(i%3===0)pin3(g,x,.38,y,.17,[leafL,0x7d9a48,0xa9c06a][(a+b)%3]);else if(i%3===1){box(g,x,.45,y,.04,.36,.04,leafG);pin3(g,x,.68,y,.1,[0xd8574c,0xf0c35c,0x9c86cc][(a*2+b)%3])}else box(g,x,.46,y,.05,.42,.05,b%2?leafG:0x628549)}}}],
 ['scriptorium',g=>{box(g,-7.32,1.2,-2.9,.14,2.4,3.6,woodD);for(const y of[.08,.72,1.36,2,2.4])box(g,-7.05,y,-2.9,.5,.08,3.6,wood);for(let r=0;r<3;r++)for(let q=0;q<9;q++)if((q*7+r*3)%10)box(g,-7,.34+r*.64,-4.5+q*.4,.36,.36+.06*((q+r)%3),.3,books[(q*3+r*2)%7]);for(const z of[.1,2.1]){box(g,-6.5,.42,z,.62,.84,1.1,wood);const d=box(g,-6.45,.92,z,.86,.09,1.3,woodL);d.rotation.z=.18;const l=box(g,-6.4,.98,z,.56,.03,.8,linen);l.rotation.z=.18;candles(g,[[-6.75,.98,z-.55,.24]])}},[[-6.6,1.5,.6,1.9]]],
 ['kitchen',g=>{box(g,-6.95,.9,-2.9,1,1.8,2.6,0x554a58);box(g,-6.95,1.86,-2.9,1.2,.14,2.8,capC);box(g,-7.05,2.9,-2.9,.7,2.1,.9,0x554a58);box(g,-7.05,4,-2.9,.9,.16,1.1,capC);for(const z of[-3.6,-2.2]){tint(box(g,-6.42,.72,z,.04,.62,.8,'ff8a30'),1);box(g,-6.44,1.09,z,.06,.12,1,capC)}box(g,-6.55,.66,1.1,1,.1,3.4,woodL);for(const z of[-.4,2.6])box(g,-6.55,.32,z,.8,.62,.12,woodD);for(let i=0;i<5;i++)pin3(g,-6.55+.2*(i%2),.82,-.2+i*.62,.17,[0xc58a45,0xd6a655][i%2]);pillar(g,-6.7,.86,2.4,.26,.34,.2,0x302431,8)},[[-6,.7,-2.9,2.2]]],
 ['candles',g=>{pillar(g,-6.75,.3,-3.4,.6,.6,.7,0x554a58,8);pillar(g,-6.75,.75,-3.4,.55,.4,.45,0x302431,8);pillar(g,-6.75,.96,-3.4,.49,.03,.49,0xf0d492,8);tint(box(g,-6.1,.28,-3.4,.05,.26,.5,'ff9a35'),1);for(const z of[-1.6,.6]){for(const q of[-.85,.85])box(g,-6.9,.95,z+q,.1,1.9,.1,woodD);box(g,-6.9,1.86,z,.1,.09,1.8,wood);for(let i=0;i<8;i++)pillar(g,-6.9,1.46,z-.7+i*.2,.05,.62,.05,i%2?0xffe9b4:0xf3d58e,5)}box(g,-6.65,.62,2.4,.9,.1,1.3,woodL);for(let i=0;i<4;i++)candles(g,[[-6.6,.67,1.95+i*.3,.24+.08*(i%3)]])},[[-6.2,.7,-3.2,1.7],[-6.4,1.2,2.4,1.7]]],
 ['stone yard',g=>{box(g,-6.75,.35,-3.7,1,.7,1,0x958f80);box(g,-6.75,.9,-3.7,.62,.5,.62,0xa8a190);box(g,-6.75,1.55,-1.6,.6,1.7,.5,0xa8a190);box(g,-6.75,2.6,-1.6,.42,.46,.42,0xa8a190);box(g,-6.75,.3,-1.6,1,.6,.9,0x827d70);for(const q of[-.8,.8]){box(g,-7.2,1.6,-1.6+q,.09,3.2,.09,woodD)}box(g,-7.1,2.1,-1.6,.6,.08,1.9,wood);cross(g,-6.75,1.3,.5,.75);box(g,-6.75,.25,.5,.9,.5,.8,0x8d8778);for(let i=0;i<4;i++)box(g,-6.9+.5*(i%2),.2+.36*(i>>1),2.3+.15*(i>>1),.46,.36,.7,[0x958f80,0x89846f][i%2])}],
 ['orchard',g=>{for(const[z,c,f]of[[-3.6,leafG,0xd65238],[-.3,leafL,0xe7a03c],[2.4,leafD,0xd65238]]){pillar(g,-6.75,.7,z,.12,1.4,.2,wood,6);pin3(g,-6.75,1.9,z,.8,c);pin3(g,-6.4,1.6,z+.45,.48,leafL);pin3(g,-6.9,2.4,z-.2,.5,c);for(let i=0;i<6;i++)pin3(g,-6.55+.55*cos(i*1.9),1.75+.35*sin(i*2.3),z+.62*sin(i*1.9)+.15,.1,f)}for(let i=0;i<3;i++)pillar(g,-6.6,.2+i*.18,1,.28-.07*i,.18,.36-.07*i,0xd6a655,8)}],
 ['weaving hall',g=>{for(const[z,c]of[[-3.6,0x7f3342],[-1,0x355b7d],[1.7,0x8a6a35]]){for(const q of[-.75,.75])box(g,-6.75,.95,z+q,.12,1.9,.14,woodD);box(g,-6.75,1.85,z,.16,.12,1.7,wood);box(g,-6.75,.35,z,.16,.12,1.7,wood);box(g,-6.75,1.1,z,.05,1.4,1.25,cream);box(g,-6.74,.7,z,.09,.62,1.25,c);for(let i=0;i<3;i++)box(g,-6.68,.5+i*.2,z,.05,.05,1.25,[gold,cream,brass][i])}pillar(g,-6.3,.2,.35,.24,.4,.2,0xb98545,8);for(let i=0;i<3;i++)pin3(g,-6.35+.13*i,.46,.35-.1*(i%2),.14,[0xad2533,0x22579e,0xd69745][i])}],
 ['cellar',g=>{for(let i=0;i<4;i++){const z=-4+i*1.15,b=pillar(g,-6.8,.52,z,.5,1.1,.5,wood,9);b.rotation.z=PI/2;for(const q of[-.35,.35]){const r=pillar(g,-6.8+q,.52,z,.53,.08,.53,0x302431,9);r.rotation.z=PI/2}if(i<3){const c=pillar(g,-6.8,1.4,z+.58,.48,1.1,.48,0x8a5a33,9);c.rotation.z=PI/2}}for(let i=0;i<3;i++){pillar(g,-6.7,.42,1+i*.72,.33,.84,.36,[wood,0x8a5a33,wood][i],8);pillar(g,-6.7,.85,1+i*.72,.3,.03,.3,[0x5a2233,0xa9662c,0x5a2233][i],8)}}]];
function pin3(p,x,y,z,r,c){return mesh(p,geoms['pin'+(r>.3)]??=new T.IcosahedronGeometry(1,r>.3?1:0),x,y,z,c).scale.setScalar(r)}
function trestle(){const g=new T.Group();for(const z of[-1.6,2.6]){box(g,0,.7,z,10.2,.1,.86,woodL);for(let i=0;i<4;i++)box(g,-4.4+i*2.93,.34,z,.12,.68,.7,woodD);for(const s of[-1,1]){box(g,0,.42,z+s*1.12,10.2,.09,.42,wood);for(let i=0;i<4;i++)box(g,-4.4+i*2.93,.2,z+s*1.12,.1,.4,.36,woodD)}for(let i=0;i<8;i++){const x=-4.55+1.3*i;for(const s of[-1,1]){pillar(g,x,.8,z+s*.25,.17,.1,.11,0xb9875a,7);pillar(g,x,.855,z+s*.25,.14,.01,.14,0xc9612f,7)}if(i%3===1)box(g,x+.62,.81,z,.36,.14,.22,0xc58a45)}candles(g,[[-2.6,.75,z,.3],[2.6,.75,z,.3]])}return melt(g,[[-2.6,1.3,-1.6,1.8],[2.6,1.3,-1.6,1.8],[-2.6,1.3,2.6,1.8],[2.6,1.3,2.6,1.8]],{open:0})}
// stairs, one unit of rise, along the back of the lower court
function stairT(){const g=new T.Group(),n=11;for(let i=0;i<n;i++)box(g,2.75+i*.4,(i+1)/n/2,-5.85,.42,(i+1)/n,1.1,i%2?wallC:0x8d8570);box(g,7.1,.5,-6.35,.95,1,1.9,wallC);return melt(g,[],{open:1})}
function sideStep(s){const g=new T.Group();for(let i=0;i<5;i++)box(g,s*(5.95+i*.36),(i+1)/10,4.4,.38,(i+1)/5,1.5,i%2?wallC:0x8d8570);return melt(g,[],{open:1})}

const town=group(S);town.visible=false;const shadowTown=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:`void main(){vec4 p=vec4(position,1.);
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;
 #endif
 gl_Position=projectionMatrix*viewMatrix*p;}`,fragmentShader:'void main(){gl_FragColor=vec4(1.);}'});
let parts=null,lite=null,plain=false;
// seen from very far the courts leave out their small things
function simplify(on){if(on===plain)return;plain=on;if(on)lite??=carve(.17);for(const k in meshes){const m=meshes[k],n=k.replace(/\d+$/,''),i=+k.slice(n.length);if('base shrine left right'.includes(n))m.geometry=(on?lite:parts)[n][i]}}
function carve(least=0){const saved=seed,mk=f=>{const g=new T.Group();f(g);return g};const strip=(f,l,turn)=>{const g=new T.Group(),q=group(g,0,0,turn?-1.6:0);f(q);if(turn)q.rotation.y=PI;return melt(g,(l||[]).map(([x,y,z,s])=>turn?[-x,y,-1.6-z,s]:[x,y,z,s]),{least})};
 const list={base:[0,1,2].map(v=>baseTile(v,least)),shrine:shrines.map(f=>melt(mk(f),shrineLamps,{least})),left:crafts.map(([,f,l])=>strip(f,l,false)),right:crafts.map(([,f,l])=>strip(f,l,true)),table:[trestle()],stair:[stairT()],step:[sideStep(1),sideStep(-1)]};
 {const g=new T.Group();mesh(g,new T.CylinderGeometry(1,.72,1,6,1),0,-.5,0,0xffffff);list.crag=[melt(g,[],{keepBack:true})]}
 {const g=new T.Group();box(g,0,.12,0,.05,.3,.05,woodD);for(let i=0;i<4;i++)mesh(g,new T.CylinderGeometry(.015,.236-.042*i,.405,6),0,.29+i*.192,0,[0x152f2b,0x1b3933,0x21483a,0x34593f][i]);list.pine=[melt(g,[],{keepBack:true})]}
 {const g=new T.Group();box(g,0,0,0,1,1,1,0xffffff);list.block=[melt(g,[],{keepBack:true})]}
 seed=saved;return list}
const meshes={};
function batch(name,i,n){const key=name+i;let m=meshes[key];if(!m||m.cap<n){const cap=max(8,Math.ceil(n*1.5));if(m){town.remove(m);m.dispose()}m=new T.InstancedMesh((plain&&'base shrine left right'.includes(name)?lite:parts)[name][i],townM,cap);m.cap=cap;m.frustumCulled=false;m.setColorAt(0,WHITE);meshes[key]=m;town.add(m)}m.count=0;return m}
const WHITE=new T.Color(1,1,1),TC=new T.Color();
const putAt=(m,x,y,z,sx=1,sy=sx,sz=sx,ry=0,c=WHITE)=>{O3.position.set(x,y,z);O3.scale.set(sx,sy,sz);O3.rotation.set(0,ry,0);O3.updateMatrix();m.setMatrixAt(m.count,O3.matrix);m.setColorAt(m.count++,c)};

// which ledge is settled next: always next to one already there, nearest to the bell first
const SAINT=['St Fiacre','St Brigid','St Columba','St Hilda','St Aidan','St Bede','St Scholastica','St Cuthbert','St Romuald','St Gertrude','St Bruno','St Anselm','St Colette','St Gall','St Odo','St Clare','St Pachomius','St Macrina','St Benedict','St Hildegard','St Alcuin','St Lioba','St Kevin','St Walburga','St Anthony','St Moninna','St Dunstan','St Mechtild','St Hugh','St Ita','St Boniface','St Finnian'];
const plots=[],taken=new Map(),kk=(c,k)=>c+','+k;
const free=(c,k)=>k<=3&&!(k>=-1&&k<=1&&abs(c)<2)&&!(k>=2&&c===0);
const heightOf=(c,k)=>{const o=abs(c)>1||k<-2?(Math.floor(hash(c,k)*3)-1)*.42:0,a=min(5,max(0,abs(c)-1));if(k<=-2)return 3.6+(-2-k)*(3.1-.25*a)+o;return[1.75,.25,-1.8,-4.72,-8.5][k+1]+(k===2?0:o)};
const costOf=(c,k)=>{const x=c*CW,z=-1+k*CD;return Math.hypot(x/1.5,(z+5)*(z>0?1.32:1))+hash(c+7,k)*3+(c<0?.4:0)};
const edgeSet=new Map();function open4(c,k){for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const n=kk(c+a,k+b);if(free(c+a,k+b)&&!taken.has(n))edgeSet.set(n,[c+a,k+b,costOf(c+a,k+b)])}}
for(const[c,k]of[[2,0],[-2,0],[0,-2],[1,2],[-1,2],[2,-1],[-2,-1],[2,1],[-2,1],[1,-2],[-1,-2]])edgeSet.set(kk(c,k),[c,k,costOf(c,k)]);
function settle(n){while(plots.length<n){let b=null;for(const e of edgeSet.values())if(!b||e[2]<b[2])b=e;const[c,k]=b,i=plots.length;edgeSet.delete(kk(c,k));taken.set(kk(c,k),i);const l=Math.floor(hash(i,3)*8);let r=Math.floor(hash(i,4)*7);if(r>=l)r++;
  plots.push({i,c,k,x:c*CW,y:heightOf(c,k),z:-1+k*CD,base:Math.floor(hash(i,5)*3),shrine:(i+Math.floor(hash(i,6)*3))%4,left:l,right:r,tone:.9+.2*hash(i,8),name:`${SAINT[i%SAINT.length]}${i>=SAINT.length?' '+['II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][min(10,Math.floor(i/SAINT.length)-1)]:''}`,seen:true,mir:hash(i,9)<.5?-1:1,links:[],rise:0,here:[]});open4(c,k)}}
const plotAt=(c,k)=>{const i=taken.get(kk(c,k));return i!==undefined&&i<courts?plots[i]:null};

// walkable links between neighbours, with the points a walker passes through
let courts=0;
function route(a,b){const P=(p,x,z,y=p.y)=>({x:p.x+x,z:p.z+z,y,pl:p.i,link:true});
 let w;
 if(a.k===b.k){const s=Math.sign(b.c-a.c);if(abs(a.c-b.c)===2)w=[P(a,s*5.6,4.4),P(a,s*7.7,4.4),{x:-s*1.2,z:a.z+4.4,y:a.y,pl:a.i,link:true},{x:s*1.2,z:a.z+4.4,y:a.y,pl:b.i,link:true},P(b,-s*7.7,4.4),P(b,-s*5.4,4.4)];else{const up=b.y>a.y;w=[P(a,s*5.6,4.4),P(a,s*7.7,4.4,up?b.y:a.y),P(b,-s*7.7,4.4,up?b.y:a.y),P(b,-s*5.6,4.4)]}}
 else{const lo=a.k>b.k?a:b,hi=lo===a?b:a;w=[P(lo,2.3,-4.6),P(lo,2.55,-5.8),P(lo,6.95,-5.85,hi.y),P(hi,6.95,5.75),P(hi,5.3,5.1)];if(lo!==a)w.reverse()}
 return w.map((pt,idx)=>{const nxt=w[min(w.length-1,idx+1)],prv=w[max(0,idx-1)],dx=nxt.x-prv.x,dz=nxt.z-prv.z,ln=Math.hypot(dx,dz)||1;return{...pt,x:pt.x-dz/ln*.34,z:pt.z+dx/ln*.34}})}
const box3=new T.Box3();
function lay(){town.visible=courts>0;town.userData.key=seenKey;TU.mistLow.value=0;box3.makeEmpty();if(!courts)return;parts??=carve();
 let count={};const add=(n,i)=>count[n+i]=(count[n+i]||0)+1;const act=plots.slice(0,courts);for(const p of act){add('base',p.base);add('shrine',p.shrine);add('left',p.left);add('right',p.right)}
 const B={};for(const n of['base','shrine','left','right'])parts[n].forEach((_,i)=>B[n+i]=batch(n,i,count[n+i]||0));const E=(n,q)=>batch(n,0,q),stair=E('stair',courts),step=[batch('step',0,courts),batch('step',1,courts)],table=E('table',courts),crag=E('crag',courts*42+20),pine=E('pine',courts*7+4),blk=E('block',40);
 let low=0;
 for(const p of act){p.links=[];const y=p.y-(1-ease(p.rise))*13;low=min(low,p.y);box3.expandByPoint(PO.set(p.x-HX,p.y,p.z-HZ)).expandByPoint(PO.set(p.x+HX,p.y+7,p.z+HZ));
  p.ti=p.si=-1;if(p.seen)for(const n of['base','shrine','left','right']){TC.setRGB(p.tone,p.tone*(.97+.05*hash(p.i,11)),p.tone*(.94+.1*hash(p.i,12)));if(n==='shrine')p.si=B[n+p[n]].count;putAt(B[n+p[n]],p.x,y,p.z,1,1,1,0,TC)}if(p.seen){p.ti=table.count;putAt(table,p.x,y,p.z,1,.001,1)}
  const R=plotAt(p.c+1,p.k),L=plotAt(p.c-1,p.k),U=plotAt(p.c,p.k-1),D=plotAt(p.c,p.k+1);
  for(const q of[R,L,U,D])if(q&&min(q.rise,p.rise)>.98)p.links.push(q);if(p.k===2&&abs(p.c)===1){const q=plotAt(-p.c,2);if(q&&min(q.rise,p.rise)>.98)p.links.push(q)}
  if(!p.seen)continue;
  if(U&&min(U.rise,p.rise)>.98)putAt(stair,p.x,p.y,p.z,1,U.y-p.y,1);
  for(const[q,s]of[[R,1],[L,-1]])if(q&&q.y>p.y+.05)putAt(step[s<0?1:0],p.x,p.y,p.z,1,q.y-p.y,1);
  // rock where the ledge ends
  const rockC=[0x373c40,0x28323b,0x555451,0x44484a],rk=(x,z,s,j)=>{TC.set(rockC[Math.floor(hash(j,p.i)*4)]);const r=(1.1+hash(j,p.i+9)*1.1)*s,h=13+hash(j,p.i+5)*9;putAt(crag,p.x+x,y-.5-hash(j,p.i+3)*2.2-(s>1?.5:0),p.z+z,r,h,r,hash(j,p.i+1)*6,TC)};
  let j=0;const side=(q,s)=>{if(q||p.k>=-1&&p.k<=1&&s*p.c<0&&abs(p.c)===2)return;for(let i=0;i<7;i++)rk(s*(HX+.5+hash(i,p.i+31)*.9),-HZ+i*2.15,1,j+++(s>0?20:40));for(let i=0;i<4;i++)rk(s*(HX+2.1),-HZ+1+i*3.4,1.15,j+++(s>0?20:40));
   for(let i=0;i<3;i++){const h=3.4+4*hash(i+p.i,17);putAt(pine,p.x+s*(HX+1.2+hash(i,p.i+2)*1.2),y-1.1-hash(i,p.i+4),p.z-5+i*4+hash(i,p.i+6)*2,h,h,h)}};side(R,1);side(L,-1);
  if(!D&&!(p.k===-2&&abs(p.c)<2)&&!(p.k===1&&abs(p.c)<2)){for(let i=0;i<8;i++)rk(-HX+.6+i*2.05,HZ+.7,.8,60+i);for(let i=0;i<3;i++)rk(-HX+2+i*5,HZ+1.9,1,70+i)}
  if(!U&&!(p.k===2)&&!(p.k===-1&&abs(p.c)<2))for(let i=0;i<4;i++){const h=5+4.5*hash(i,p.i+77);rk(-HX+2+i*3.8,-HZ-1.3,1.1,80+i);putAt(pine,p.x-HX+1.6+i*3.9+hash(i,p.i+71),y-.9,p.z-HZ-1.2-hash(i,p.i+72),h,h,h)}
 }
 // causeways from the abbey itself
 const slabAt=(x0,x1,y0,y1,z,w=1.9)=>{const n=max(2,Math.round(abs(x1-x0)/.9));for(let i=0;i<n;i++){const u=(i+.5)/n,x=x0+(x1-x0)*u,y=y0+(y1-y0)*u,d=abs(x1-x0)/n;TC.set(i%2?wallC:0x8d8570);putAt(blk,x,y-.3,z,d,.6,w,0,TC);if(i%4===1){TC.set(wallD);putAt(blk,x,y-6.6,z,d*.8,12.4,w*.8,0,TC)}}};
 blk.count=0;const r0=plotAt(2,0),l0=plotAt(-2,0),fr=plotAt(1,2),fl=plotAt(-1,2);if(r0&&r0.rise>.98)slabAt(16.3,24.5,-.02,r0.y,r0.z+4.4-7.9,1.7);if(l0&&l0.rise>.98)slabAt(-16.3,-24.5,-.02,l0.y,l0.z+4.4-6,1.7);
 for(const q of[fr,fl])if(q&&q.rise>.98){const s=Math.sign(q.c);slabAt(s*1.1,s*8.4,q.y,q.y,q.z+4.4,1.7)}
 for(const k in meshes){const m=meshes[k];m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
 TU.mistLow.value=max(0,-low+1.2);shadeDue=0;sunk=-1;tableWas=-1}
// close by, only the courts within view are drawn
let seenKey='';function look(){let key='';const all=r>95||growing;for(let i=0;i<courts;i++){const p=plots[i];if(all)p.seen=true;else{sphere.center.set(p.x,p.y+1,p.z);sphere.radius=p.seen?16:14.5;p.seen=frustum.intersectsSphere(sphere)}if(!all&&p.seen)key+=i+','}seenKey=key;if(key!==town.userData.key)lay()}
// as in a doll's house: the shrine that would stand between the viewer and the chosen court steps down
let sunk=-1;function cutaway(i){const p=courts&&i>=0&&plots[i]?plotAt(plots[i].c,plots[i].k+1):null,j=p?p.i:-1;if(j===sunk)return;for(const[q,h]of[[sunk,1],[j,.09]])if(q>=0&&q<courts&&plots[q].si>=0){const a=plots[q],m=meshes['shrine'+a.shrine];O3.position.set(a.x,a.y,a.z);O3.rotation.set(0,0,0);O3.scale.set(1,h,1);O3.updateMatrix();m.setMatrixAt(a.si,O3.matrix);m.instanceMatrix.needsUpdate=true}sunk=j}
let tableK=0,tableWas=-1;function trestles(dt){const on=kind()==='meal'&&clock-DAY[block][0]>1.2&&DAY[block+1][0]-clock>3?1:0;tableK+=(on-tableK)*(dt?min(1,dt*1.6):1);if(abs(tableK-tableWas)<.004)return;tableWas=tableK;const m=meshes.table0;if(!m)return;m.visible=tableK>.02;for(let i=0;i<courts;i++){const p=plots[i];if(p.ti<0)continue;O3.position.set(p.x,p.y,p.z);O3.rotation.set(0,0,0);O3.scale.set(1,max(.001,tableK),1);O3.updateMatrix();m.setMatrixAt(p.ti,O3.matrix)}m.instanceMatrix.needsUpdate=true;shadeDue=min(shadeDue,.1)}

// One shadow map for the whole mountain. The sun moves slowly, so it is redrawn about once a second.
const shadeRT=new T.WebGLRenderTarget(2048,2048,{depthBuffer:true,depthTexture:new T.DepthTexture(2048,2048,T.UnsignedIntType)}),shadeCam=new T.OrthographicCamera(-1,1,1,-1,1,400);TU.shadeMap.value=shadeRT.depthTexture;let shadeDue=0;
const sceneT=new T.Scene();
function shadeTown(dt){shadeDue-=dt;if(shadeDue>0)return;shadeDue=1;const c=box3.getCenter(PO),L=SC.copy(sun.position).sub(sun.target.position).normalize();shadeCam.position.copy(c).addScaledVector(L,180);shadeCam.up.set(0,0,-1);shadeCam.lookAt(c);shadeCam.updateMatrixWorld();let a=0,b=0;const v=new T.Vector3();for(let i=0;i<8;i++){v.set(i&1?box3.max.x:box3.min.x,i&2?box3.max.y:box3.min.y,i&4?box3.max.z:box3.min.z).applyMatrix4(shadeCam.matrixWorldInverse);a=max(a,abs(v.x));b=max(b,abs(v.y))}Object.assign(shadeCam,{left:-a-2,right:a+2,top:b+2,bottom:-b-2});shadeCam.updateProjectionMatrix();
 TU.shadeM.value.multiplyMatrices(shadeCam.projectionMatrix,shadeCam.matrixWorldInverse);const auto=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;const kids=town.parent;sceneT.add(town);sceneT.overrideMaterial=shadowTown;R.setRenderTarget(shadeRT);R.clear();R.render(sceneT,shadeCam);R.setRenderTarget(null);kids.add(town);R.shadowMap.autoUpdate=auto;TU.shadeOn.value=1}
function townLight(dt){TU.hemiSky.value.copy(hemi.color).multiplyScalar(hemi.intensity);TU.hemiLow.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);TU.sunCol.value.copy(sun.color).multiplyScalar(sun.intensity);TU.sunDir.value.copy(sun.position).normalize();TU.rimCol.value.copy(rim.color).multiplyScalar(rim.intensity);TU.rimDir.value.copy(rim.position).normalize();TU.night.value=1-dayness;TU.pane.value=.5+.72*(1-abs(dayness-.45))+together*1.1;TU.fogD.value=S.fog.density;TU.snow.value=wx.cover;if(courts)shadeTown(dt)}

// AI-Model: claude-opus-5-6
// Everybody after the first twelve. From afar all of them are drawn in twelve calls with the pose worked out on the graphics card;
// whoever is close to the camera gets the full figure and the same hands and gestures as the twelve.
const dyeOf=(c,k)=>{for(let i=0;i<3;i++){const q=TC.set(colors[k][i]);if(near2(c.r,q.r)&&near2(c.g,q.g)&&near2(c.b,q.b))return i+1}return 0};
const packed=c=>{const h=new T.Color(c);const q=v=>Math.round(Math.sqrt(v)*255);return q(h.r)*65536+q(h.g)*256+q(h.b)};// linear, square roots, eight bits each
// far figure: the same silhouette from its largest pieces
function husk(q,least,seg){const k=people[q.id][1],P=[],Q=[],C=[],I=[],n=new T.Vector3(),v=new T.Vector3(),m4=new T.Matrix4(),inv=new T.Matrix4(),N=new T.Matrix3(),iris=new T.Color(parseInt(people[q.id][1]!==undefined?ambers[q.id%7]:0,16));q.base.updateMatrixWorld(true);inv.copy(q.base.matrixWorld).invert();const S3=new T.Vector3();
 q.base.traverse(o=>{if(!o.isMesh||o.geometry===plane)return;for(let p=o;p;p=p.parent)if(!p.visible)return;let g=o.geometry;const par=g.parameters||{},c=o.material.color,basic=o.material.isMeshBasicMaterial;
  let part=0;for(let p=o;p&&p!==q.base;p=p.parent){if(p===q.head){part=2;break}if(p===q.hands){part=6;break}if(p===q.arms[0]||p===q.arms[1]){part=5;break}if(p===q.feet[0]){part=3;break}if(p===q.feet[1]){part=4;break}if(p===q.chest){part=1;break}if(p===q.skirt){part=7;break}}
  const eye=basic&&near2(c.r,iris.r)&&near2(c.g,iris.g)&&near2(c.b,iris.b);
  g.boundingBox||g.computeBoundingBox();m4.multiplyMatrices(inv,o.matrixWorld);S3.setFromMatrixScale(m4);const b=g.boundingBox.getSize(n).multiply(S3).toArray().sort((a,b)=>b-a);if(b[0]*b[1]<(eye?0:least))return;let t;
  if(o.userData.levels){const L=o.userData.levels,p=[];for(let j=1;j<L.length;j++)for(let i=0;i<seg;i++){const at2=(l,i)=>{const[y,a,b,z=0,w=0]=l,f=i*tau/seg;return[a*sin(f),y+w*cos(f),z+b*cos(f)]},a=at2(L[j-1],i),b=at2(L[j-1],i+1),c=at2(L[j],i),d=at2(L[j],i+1);p.push(...a,...b,...d,...a,...d,...c)}t=new T.BufferGeometry();t.setAttribute('position',new T.Float32BufferAttribute(p,3));t.computeVertexNormals()}
  else if(g.type==='ExtrudeGeometry'&&par.options?.bevelEnabled===false){t=new T.ShapeGeometry(par.shapes);t.translate(0,0,par.options.depth)}
  else if(g.type==='CylinderGeometry')t=new T.CylinderGeometry(par.radiusTop,par.radiusBottom,par.height,min(seg,par.radialSegments));
  else if(g.type==='TorusGeometry'){if(par.tube<.012)return;t=new T.TorusGeometry(par.radius,par.tube*1.4,3,seg+2)}
  else if(g.type==='IcosahedronGeometry')t=new T.IcosahedronGeometry(par.radius,0);
  else{const s=g.boundingBox.getSize(new T.Vector3()),e=g.boundingBox.getCenter(new T.Vector3());t=new T.BoxGeometry(s.x,s.y,s.z);t.translate(e.x,e.y,e.z)}
  if(t.index)t=t.toNonIndexed();N.getNormalMatrix(m4);const d=eye?4:basic?0:dyeOf(c,k),a=t.attributes,grow=eye?(least>.1?1.5:1.18):1;let ex=0,ey=0,cnt=a.position.count;if(eye){n.set(0,0,0);for(let i=0;i<cnt;i++)n.add(v.fromBufferAttribute(a.position,i).applyMatrix4(m4));ex=n.x/cnt;ey=n.y/cnt}
  for(let i=0;i<cnt;i+=3){let up=0;for(let j=0;j<3;j++)up+=n.fromBufferAttribute(a.normal,i+j).applyMatrix3(N).normalize().y;if(up<-2.4&&part!==5)continue;for(let j=0;j<3;j++){v.fromBufferAttribute(a.position,i+j).applyMatrix4(m4);n.fromBufferAttribute(a.normal,i+j).applyMatrix3(N).normalize();if(eye){v.x=ex+(v.x-ex)*grow;v.y=ey+(v.y-ey)*grow}P.push(v.x,v.y,v.z);Q.push(n.x,n.y,n.z);C.push(c.r,c.g,c.b);I.push(part,d,basic?1:0)}}});
 const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(Q,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('info',new T.Float32BufferAttribute(I,3));return g}
// full figure: every moving part keeps its own matrix, all parts share one mesh
function figure(q){const k=people[q.id][1],nodes=[],P=[],Q=[],C=[],I=[],c=new T.Color(),iris=new T.Color(parseInt(ambers[q.id%7],16));q.base.traverse(o=>{if(!o.isMesh||o.geometry===plane)return;const own=!o.geometry.attributes.color,node=own?o:o.parent;let i=nodes.indexOf(node);if(i<0)i=nodes.push(node)-1;const a=(o.geometry.index?o.geometry.toNonIndexed():o.geometry).attributes,basic=o.material.isMeshBasicMaterial?1:0;for(const v of a.position.array)P.push(v);for(const v of a.normal.array)Q.push(v);for(let j=0;j<a.position.count;j++){own?c.copy(o.material.color):c.fromBufferAttribute(a.color,j);C.push(c.r,c.g,c.b);I.push(i,basic&&near2(c.r,iris.r)&&near2(c.g,iris.g)&&near2(c.b,iris.b)?4:basic?0:dyeOf(c,k),basic)}});
 const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(Q,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('info',new T.Float32BufferAttribute(I,3));q.nodes=nodes;return g}
const DYE=`vec3 unp(float f){vec3 c=vec3(floor(f/65536.),floor(mod(f,65536.)/256.),mod(f,256.))/255.;return c*c;}
vec3 dyed(vec3 c,vec3 info,vec4 dye){return info.y<.5?c:unp(info.y<1.5?dye.x:info.y<2.5?dye.y:info.y<3.5?dye.z:dye.w);}`;
const skinF=LIGHT+`varying vec3 vC,vN,vW;varying vec2 vK;void main(){gl_FragColor=vec4(lit(vC,normalize(vN),vW,vK.x,.13,vK.y,0.),1.);
 #include <colorspace_fragment>
 }`;
const farM=new T.ShaderMaterial({uniforms:TU,vertexShader:DYE+`attribute vec3 color,info;attribute vec4 iAt,iSize,iPose,iMore,iDye;varying vec3 vC,vN,vW;varying vec2 vK;
 void rx(inout vec3 p,inout vec3 n,float a,vec3 o){float s=sin(a),c=cos(a);p-=o;p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z);p+=o;}
 void ry(inout vec3 p,inout vec3 n,float a){float s=sin(a),c=cos(a);p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z);n.xz=vec2(c*n.x+s*n.z,-s*n.x+c*n.z);}
 void main(){float part=info.x,walk=iPose.x,st=iPose.y,lean=iPose.z,lie=iPose.w,sit=iMore.x,nod=iMore.y,sc=iSize.y;vec3 p=position,n=normal;
 bool foot=part>2.5&&part<4.5;
 if(foot){float s=part<3.5?-1.:1.;p.z+=.23*sin(st)*walk*s+.36*sit;p.y+=.15*walk*max(0.,s*cos(st))+sit*.2;}
 else{
  if(part>6.5)p.y=.12+(p.y-.12)*(1.-.314*nod)*(1.-.47*sit);
  if(part>1.5&&part<2.5){ry(p,n,iMore.w);rx(p,n,.23*nod+iMore.z,vec3(0.,1.22,0.));}
  if(part>4.5&&part<6.5)rx(p,n,-iSize.z,vec3(0.,.82,.07));
  if(part>.5&&part<6.5)p.y-=.21*nod+.27*sit;
  rx(p,n,lean*(1.-walk),vec3(0.,.12,0.));
  p.y+=.058*walk*abs(cos(st))+sit*(.49/sc-.128);
  p.x+=.04*sin(st)*walk*(p.y-.1);
 }
 p*=vec3(iSize.x,sc,iSize.x);
 if(lie>.001)rx(p,n,-1.5708*lie,vec3(0.));
 float h=p.y;ry(p,n,iAt.w);p+=iAt.xyz;
 vC=dyed(color,info,iDye);if(info.y>3.5&&(lie>.6||iSize.w>.5))vC*=.12;vN=n;vW=p;vK=vec2(.62+.38*smoothstep(0.,.75,h),info.z);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,fragmentShader:skinF});
const BONES=48,NEAR=64,boneData=new Float32Array(BONES*4*NEAR*4),boneT=new T.DataTexture(boneData,BONES*4,NEAR,T.RGBAFormat,T.FloatType);boneT.needsUpdate=true;
const nearU={...TU,bones:{value:boneT}},nearV=(out)=>DYE+`uniform sampler2D bones;attribute vec3 color,info;attribute float iRow;attribute vec4 iDye;varying vec3 vC,vN,vW;varying vec2 vK;
 void main(){int b=int(info.x+.5)*4,r=int(iRow+.5);mat4 m=mat4(texelFetch(bones,ivec2(b,r),0),texelFetch(bones,ivec2(b+1,r),0),texelFetch(bones,ivec2(b+2,r),0),texelFetch(bones,ivec2(b+3,r),0));
 vec4 w=m*vec4(position,1.);vC=dyed(color,info,iDye);vN=normalize(mat3(m)*normal);vW=w.xyz;vK=vec2(.72+.28*smoothstep(0.,1.,normal.y*.5+.5),info.z);gl_Position=projectionMatrix*viewMatrix*w;}`;
const nearM=new T.ShaderMaterial({uniforms:nearU,vertexShader:nearV(),fragmentShader:skinF});

// who they are
const NAMES='Ansgar Oda Cedd Willa Eadric Maud Osric Edith Wulfstan Runa Godric Tilda Leofric Alda Swithin Mildred Cenwulf Hedwig Botolph Frida Alaric Elswyth Gildas Ismay Oswin Beatrix Drogo Ottilie Fulk Richildis Giles Sunniva Hamo Averil Ivo Petronel Jocelin Rohesia Lambert Isolde Matthias Hawise Norbert Emeline Osbert Philippa Piers Avice Ranulf Sibyl Remy Thea Silvan Ursula Theobald Amabel Ulric Clemence Valentin Dionisia Warin Eluned Yvo Honora Alban Joan Baldwin Katrin Conrad Lucia Dominic Marget Elric Nesta Fabian Orla Gervase Paulina Hilary Rosamund Ignace Sabina Kenelm Tiffany Lucian Verena Maurus Winifred Neville Zita Odilo Agnes Pascal Bertha Quentin Cecily Roland Dorothea'.split(' ');
const TRADE={garden:['gardener',['hoe','Hoeing the beds'],['water','Watering the seedlings'],['pick','Cutting flowers for the shrine'],['water','Watering the cabbages']],scriptorium:['scribe',['reach','Looking for a book'],['read','Comparing two copies'],['write','Copying a psalm'],['write','Gilding an initial']],kitchen:['cook',['stir','Minding the ovens'],['serve','Taking bread out'],['inspect','Kneading the dough'],['take','Shelling peas']],candles:['candle maker',['dip','Dipping candles'],['reach','Hanging candles to dry'],['inspect','Trimming wicks'],['take','Packing candles']],'stone yard':['mason',['inspect','Squaring a block'],['reach','Carving a saint'],['inspect','Polishing a cross'],['take','Sorting stone']],orchard:['orchard keeper',['pick','Picking apples'],['inspect','Listening to the bees'],['reach','Pruning a branch'],['water','Watering the young trees']],'weaving hall':['weaver',['reach','Working the loom'],['inspect','Mending a hood'],['reach','Stretching the warp'],['take','Winding wool']],cellar:['cellarer',['inspect','Tapping a barrel'],['take','Filling the jugs'],['serve','Tasting the cider'],['sweep','Sweeping the cellar']]};
const souls=[],SL=(p,x,z,dir,act,time,say,o)=>({pl:p.i,x:p.x+x,z:p.z+z,dir,act,time,say,...o});
const stall=(p,k)=>{const s=k&1?1:-1;return SL(p,s*[1.35,2.6,3.85,5.1][(k>>1)&3],-3.35+(k>>3)*1.95,-s*1,'office',0,'Praying together')};
const seatOf=(p,k)=>{const s=k&1?1:-1,z=(k>>4?2.6:-1.6),x=-4.55+1.3*((k>>1)&7),o=x<0?-5.4:5.4,l=z+s*2;return SL(p,x,z+s*1.12,s>0?PI:0,'eat',0,'Eating in silence',{via2:[[o,l],[x,l]]})};
const bedOf=(p,k)=>({x:p.x-4.97+1.42*(k&7),z:p.z-2.25+2.5*(k>>3),h:.13});
const sleepOf=(p,k)=>{const b=bedOf(p,k);return{...SL(p,0,0,0,'sleep',0,'Sleeping'),x:b.x,z:b.z+.5}};
const vigilOf=p=>SL(p,0,-3.7,PI,'pray',0,'Keeping the night vigil');
const roleOf=(p,k)=>{if(k<8)return TRADE[crafts[k<4?p.left:p.right][0]][0];return['teacher','novice','novice','novice','novice','novice','novice','cantor','singer','singer','singer','singer','singer','singer','almoner','pilgrim','sweeper','courier','hermit','reader','storyteller','cook','messenger','traveller'][k-8]};
const strollOf=(p,k)=>{const o=courtyardWeatherStroll(weather(),k,p.i,crafts[p.left][0],crafts[p.right][0]);return SL(p,o.x,o.z,o.dir,o.act,o.time,o.say)};
function workOf(c,p,k){const m=p.mir,X=x=>x*m,w0=weather();if(k<8){const left=k<4,cname=crafts[left?p.left:p.right][0],t=TRADE[cname],j=k&3,alt=courtyardWeatherCraft(w0,cname,j),act=alt?alt[0]:t[j+1][0],say=alt?alt[1]:t[j+1][1],inX=alt&&w0==='rain'?4.65:5.5,at3=j=>{const z=-3.9+2*j;return left?SL(p,-inX,z,-H,act,13+j*2,say):SL(p,inX,-1.6-z,H,act,13+j*2,say)};return[at3(j),strollOf(p,k),at3(j),SL(p,(left?-1:1)*(2.1+j*.85),4.3,left?1.2:-1.2,'take',6,w0==='rain'?'Moving supplies out of the rain':'Carrying the work across the hall')]}
 const L=[[-2.7,1.1,PI,'chat','Teaching the novices'],...[[-4,-.6],[-2.7,-.75],[-1.4,-.6],[-4,-2.1],[-2.7,-2.25],[-1.4,-2.1]].map(([x,z],i)=>[x,z,0,i%3===1?'read':'own',i%3===1?'Following in the book':'Learning the psalms',1])],C=[[2.7,.3,PI,'offer','Leading the chant'],...[[1.4,-1.5],[2.7,-1.6],[4,-1.5],[1.4,-3],[2.7,-3.1],[4,-3]].map(([x,z],i)=>[x,z,0,i&1?'read':'chat','Practising a chant'])];
 if(k<22){const s=(k<15?L:C)[(k-8)%7],w=SL(p,X(s[0]),s[1],s[2],s[3],21+(k*7)%9,s[4],{sit:!!s[5]});return[w,strollOf(p,k),w]}
 switch(k){case 22:return[SL(p,X(-4.4),3,H*m,'chat',19,'Asking for advice'),SL(p,-.95,-3.9,PI,'offer',8,'Leaving a gift at the shrine')];case 23:return[SL(p,X(-3.1),3,-H*m,'chat',23,'Telling about the road'),strollOf(p,k)];case 24:{const swSay=w0==='snow'?'Clearing snow off the court':w0==='rain'?'Keeping the threshold dry':'Sweeping the hall';return[SL(p,-4.6,4.6,.4,'sweep',11,swSay),SL(p,0,4.9,-.4,'sweep',11,swSay),SL(p,4.4,4.6,.2,'sweep',10,swSay)]}
 case 25:return[SL(p,-4.9,-4.2,-2.4,'take',5,'Collecting finished work'),SL(p,1,-3.9,PI,'offer',7,'Bringing gifts to the shrine')];case 26:return[SL(p,0,-3.6,PI,'pray',25,'Praying alone'),SL(p,X(4.9),3.9,.3,'pray',14,'Praying in the corner')];case 27:return[SL(p,X(.4),3.4,.2,'read',21,'Reading the rule'),SL(p,X(1.9),4.6,-.3,'read',15,'Reading on a break')];
 case 28:return[SL(p,X(3.3),2.7,H*m,'chat',24,'Telling a joke'),strollOf(p,k)];case 29:return[SL(p,X(4.6),2.7,-H*m,'chat',22,'Laughing quietly'),strollOf(p,k)]}
 if(w0==='rain')return[SL(p,k&1?2.1:-2.1,3.2,k&1?-H:H,'chat',12,'Sheltering between errands'),strollOf(p,k)];
 const q=p.links.length?p.links[(c.i+k+p.i)%p.links.length]:p;return[SL(q,-.5+(p.i%3)*1.2,1.5+(k&1)*1.1,k&1?.5:-.5,k&1?'offer':'chat',9,k&1?'Delivering a letter':'Bringing news from another court'),SL(p,k&1?1.6:-1.6,4.1,0,'own',6,w0==='snow'?'Shaking snow off a cloak':'Back from the road')]}
const restOf=(p,k)=>{const o=courtyardWeatherRest(weather(),k,p.i);return SL(p,o.x,o.z,o.dir,o.act,o.time,o.say,o.sit?{sit:true}:undefined)};
const PAL=colors.map(c=>c.map(packed)),IRIS=ambers.map(a=>packed(parseInt(a,16)));
function born(id){const p=plots[Math.floor((id-12)/CAP)],k=(id-12)%CAP,a=Math.floor(hash(id,21)*12),w=people[a],dye=PAL[Math.floor(hash(id,22)*12)],sy=min(1.13,max(.7,w[7]*(.93+.14*hash(id,23)))),b=w[8]*(.96+.08*hash(id,24)),ir=Math.floor(hash(id,25)*7),name=NAMES[Math.floor(hash(id,26)*NAMES.length)];
 const c={id,home:p,k,a,dye:[...dye,IRIS[ir]],iris:ambers[ir],base:{scale:{x:sy*b,y:sy,z:sy*b}},traits:{mark:w[3],build:w[8]*b,hood:w[9],gaze:w[10],beat:w[11]*(.8+.4*hash(id,27)),tilt:w[12]*(hash(id,28)<.5?-1:1)},s:null,path:[],wait:0,walk:0,step:hash(id,29)*6,i:Math.floor(hash(id,30)*3),lie:0,sit:0,greet:0,startle:0,nap:0,lag:0,prayer:0,v:1.45+.6*hash(id,32),dir:0,x:0,y:0,z:0,at:p,there:false,pending:false,left:0,next:null,seen:null,march:false,hurry:false,role:`${name}, the ${roleOf(p,k)}`,h:[0,.12,.38,.066],nh:0,ny:0,puppet:null,row:-1};
 const b0=bedOf(p,k);c.bed={x:b0.x,z:b0.z,h:b0.h,cover:DUMMY,folded:DUMMY};c.lag=Math.hypot(p.x,p.z+11)*.012;const s=wish(c);land(c,s,hash(id,33));return c}
const DUMMY={visible:false,scale:new T.Vector3()};
function land(c,s,u=.5){c.s=c.next=s;c.x=s.x;c.z=s.z;c.at=plots[s.pl];c.y=c.at.y;c.dir=s.dir;c.there=true;c.path=[];c.left=(s.time||1e9)*(.2+.8*u);c.pending=false}
function wish(c){const p=c.home,k=c.k;switch(kind()){case'office':return stall(p,k);case'meal':return seatOf(p,k);case'night':return k===(day*5+p.i)%min(CAP,max(1,p.n))?vigilOf(p):sleepOf(p,k);case'rest':return restOf(p,k)}const l=workOf(c,p,k);c.i=(c.i+1)%l.length;return l[c.i]}
function send(c,s,delay=0){c.next=s;c.wait=delay;c.pending=true}
const local=(p,x,z,o)=>({x:p.x+x,z:p.z+z,y:p.y,pl:p.i,...o});
function setOut(c){const s=c.next;c.pending=false;if(!s||s===c.s&&c.there)return;let keep=[],at=c.at;// on a stair already: finish it first
 let l=-1;c.path.forEach((n,i)=>{if(n.link)l=i});if(l>=0&&c.path[0].link&&c.onLink){keep=c.path.slice(0,l+1);at=plots[c.path[l].pl]}
 if(c.there&&c.s?.via2)keep.push(...c.s.via2.map(([x,z])=>local(at,x,z)).reverse());const to=plots[s.pl];if(at!==to){if(at.links.includes(to))keep.push(...route(at,to));else{const h=c.home;if(at!==h&&at.links.includes(h))keep.push(...route(at,h));if(h!==to&&h.links.includes(to))keep.push(...route(h,to))}}
 if(s.via2)keep.push(...s.via2.map(([x,z])=>local(to,x,z)));keep.push({x:s.x,z:s.z,y:to.y,pl:to.i});c.path=keep;c.s=s;c.there=false}
let blockWas=-1,dayWas=-1;
function people2(dt){if(!souls.length)return 0;let sung=0;const k=kind();if(block!==blockWas||day!==dayWas){blockWas=block;dayWas=day;const wait=k==='office'?3.4:k==='night'?7:4.8;for(const c of souls){send(c,wish(c),(k==='office'?.8:0)+hash(c.id,block+day*9+40)*wait)}}
 const onLinks=[];for(let i=0;i<courts;i++)plots[i].here.length=0;for(const c of souls){c.at.here.push(c);if(c.onLink||c.path[0]?.link)onLinks.push(c)}
 for(const c of souls){if(c.pending&&(c.wait-=dt)<=0)setOut(c);const lying=c.there&&!c.pending&&c.s.act==='sleep';c.lie+=((lying?1:0)-c.lie)*min(1,dt*2.6);if(c.lie<.002)c.lie=0;let sp=0;
  if(c.path.length&&c.lie<.08){let go=c.v*(k==='office'?1.34:1)*c.base.scale.y**.4;sp=go;go*=dt;while(go>0&&c.path.length){const p=c.path[0],dx=p.x-c.x,dz=p.z-c.z,d=Math.hypot(dx,dz);if(p!==c.toward){c.toward=p;c.best=d;c.stuck=0}else if(d<c.best-.04){c.best=d;c.stuck=0}else c.stuck+=dt;
    if(c.path.length>1&&!p.link&&!c.onLink&&d<=.55){const nx2=c.path[1];if(nx2.pl!==c.at.i||courtSegClear(c,c.x,c.z,nx2.x,nx2.z)){c.at=plots[p.pl];c.path.shift();c.onLink=false;continue}}
    if(d<=max(go,.05)){const last=c.path.length===1;c.x=p.x;c.z=p.z;c.y=p.y;c.at=plots[p.pl];c.path.shift();c.onLink=!!p.link&&!!c.path[0]?.link;go-=d;if(last){c.there=true;c.left=c.s.time||1e9;c.onLink=false}continue}
    let ux=dx/d,uz=dz/d;const free2=!c.onLink;
    if(c.path.length===1&&free2&&d<.72&&c.at.here.some(o=>o!==c&&o.there&&!o.path.length&&Math.hypot(o.x-p.x,o.z-p.z)<.52)){c.there=true;c.left=c.s.time||1e9;c.path.length=0;c.onLink=false;break}
    if(free2&&(c.at.seen||courts<=64)){const st2=steerAround(c,ux,uz,c.at.here,{lookAhead:1.25,radius:.66,clamp:courtClamp,canMove:courtClear});ux=st2.ux;uz=st2.uz;go*=st2.slow}
    else if(!free2){const ls=linkSpacing(c,ux,uz,go,onLinks);go=ls.go;if(ls.latShift){c.x+=uz*ls.latShift;c.z-=ux*ls.latShift}}
    let nx=c.x+ux*go,nz=c.z+uz*go;if(free2){const h=c.at;nx=max(h.x-5.65,min(h.x+5.65,nx));nz=max(h.z-4.75,min(h.z+5.75,nz));if(!courtClear(c,nx,nz)){nx=max(h.x-5.65,min(h.x+5.65,c.x+dx/d*go));nz=max(h.z-4.75,min(h.z+5.75,c.z+dz/d*go))}c.x=nx;c.z=nz;c.y=h.y}else{c.x=nx;c.z=nz;if(go>0)c.y+=(p.y-c.y)*min(1,go/d)}c.dir=turn(c.dir,Math.atan2(ux,uz),min(1,dt*7));break}
  }else if(c.there){c.dir=turn(c.dir,c.s.dir,min(1,dt*5));if(!c.pending&&c.s.time&&(c.left-=dt)<=0){const n=wish(c);if(n.act===c.s.act&&near2(n.x,c.s.x)&&near2(n.z,c.s.z))c.left=n.time;else send(c,n,0)}}
  c.sit+=((c.there&&(c.s.act==='eat'||c.s.sit)?1:0)-c.sit)*min(1,dt*4);if(c.sit<.002)c.sit=0;c.walk+=((sp>0?1:0)-c.walk)*min(1,dt*8);if(c.walk<.002)c.walk=0;c.step+=sp*dt*3.5/c.base.scale.y;if(c.there&&c.s.act==='office')sung++}
 for(let i=0;i<courts;i++){const pl=plots[i];if((pl.seen||courts<=64)&&pl.here.length>1)separateGroup(pl.here,{minSep:.62,passes:2,maxPush:min(.14,max(.06,dt*3)),clamp:courtClamp,canMove:courtClear})}
 return sung}
const nodAt=(t0,lag)=>pulse((t0-lag+18)%9,1,2.6,4.1,5.8);

// ---- drawing
const F=[];let farCap=0;const farFields=['iAt','iSize','iPose','iMore','iDye'];
function farRoom(n){if(farCap>=n)return;farCap=Math.ceil(n*1.3)+16;F.forEach(f=>{if(!f)return;for(const m of f.level)for(const k of farFields)m.geometry.deleteAttribute(k);attach(f)})}
function attach(f){f.cap=Math.ceil(farCap*.16)+40;for(const k of farFields){const a=new T.InstancedBufferAttribute(new Float32Array(f.cap*4),4);a.setUsage(T.DynamicDrawUsage);f[k]=a;for(const m of f.level)m.geometry.setAttribute(k,a)}}
const crowdG=group(S),inst=(g,m)=>{const q=at(crowdG,new T.Mesh(g,m));q.frustumCulled=false;g.instanceCount=0;return q};crowdG.visible=false;
let ready=false;function enlist(){if(ready)return;ready=true;rigs.forEach((q,i)=>{const n=q.near=inst(figure(q),nearM);n.row=new T.InstancedBufferAttribute(new Float32Array(NEAR),1);n.dye=new T.InstancedBufferAttribute(new Float32Array(NEAR*4),4);n.geometry.setAttribute('iRow',n.row);n.geometry.setAttribute('iDye',n.dye);F[i]={level:[q.husk,q.husk2,q.husk3].map(h=>inst(h,farM))}})}
// a jointed double without meshes: it only works out where every part of a close figure is
function puppetOf(a){const q=rigs[a],from=[],to=[],b=q.base.clone(true);q.base.traverse(o=>from.push(o));b.traverse(o=>to.push(o));const of=o=>o&&to[from.indexOf(o)],p={id:q.id,base:b,task:q.task,kind:q.kind,a};for(const k of['body','chest','head','hands','skirt','page','book','tray','extra','flame'])p[k]=of(q[k]);for(const k of['feet','arms','eyes','palms','bits'])p[k]=q[k].map(of);p.tools=Object.fromEntries(Object.entries(q.tools).map(([k,g])=>[k,of(g)]));p.own=q.own.map(of);p.nodes=q.nodes.map(of);p.dark=DUMMY;for(const o of to)if((o.isMesh||o.isSprite)&&!p.nodes.includes(o))o.removeFromParent();b.removeFromParent();b.visible=true;return p}
const spare=Array.from({length:12},()=>[]),rowsFree=Array.from({length:NEAR},(_,i)=>i);let close=[];
function drop(c){spare[c.a].push(c.puppet);rowsFree.push(c.row);c.puppet=null;c.row=-1}
const blobM=new T.ShaderMaterial({uniforms:{...TU,map:{value:groundMat.map}},transparent:true,depthWrite:false,vertexShader:`attribute vec4 iAt;uniform vec3 sunDir;varying vec2 st;void main(){vec2 d=normalize(-sunDir.xz+1e-4),s=vec2(-d.y,d.x);float l=.95;st=position.xy*2.;vec2 q=d*(position.y*2.*l+.42)+s*position.x*1.55;vec3 p=vec3(iAt.x+q.x*iAt.w,iAt.y+.035,iAt.z+q.y*iAt.w);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,fragmentShader:`varying vec2 st;uniform float night;void main(){float f=max(0.,1.-dot(st,st));gl_FragColor=vec4(.03,.022,.04,f*f*(.8-.2*night));}`});
const blob=(()=>{const g=new T.InstancedBufferGeometry();const p=new T.PlaneGeometry();g.setAttribute('position',p.toNonIndexed().attributes.position);return at(crowdG,new T.Mesh(g,Object.assign(blobM,{side:T.DoubleSide})))})();blob.frustumCulled=false;blob.renderOrder=1;
let blobA,matG,stoolG,eyeG,room=0;
function crowdRoom(n){if(room>=n)return;room=Math.ceil(n*1.25)+16;blobA=new T.InstancedBufferAttribute(new Float32Array(room*4),4);blobA.setUsage(T.DynamicDrawUsage);blob.geometry.deleteAttribute('iAt');blob.geometry.setAttribute('iAt',blobA);for(const m of[matG,stoolG])if(m){crowdG.remove(m);m.dispose()}
 {const g=new T.Group();box(g,0,.05,-1.05,1.16,.1,2.3,0xffffff);box(g,0,.14,-1.85,.8,.12,.46,cream);const m=mesh(g,humpG,0,.09,-1.1,0xffffff);m.scale.set(.88,.78,.96);matG=new T.InstancedMesh(melt(g,[],{open:0}),townM,room)}{const g=new T.Group();box(g,0,.36,0,.56,.09,.5,wood);for(const s of[-1,1])box(g,s*.2,.17,0,.08,.34,.4,woodD);stoolG=new T.InstancedMesh(melt(g,[],{open:0}),townM,room)}
 for(const m of[matG,stoolG]){m.frustumCulled=false;m.setColorAt(0,WHITE);m.count=0;crowdG.add(m)}
 if(eyeG)crowdG.remove(eyeG);const g=new T.BufferGeometry();for(const k of['position','color']){const a=new T.BufferAttribute(new Float32Array(room*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute(k,a)}eyeG=at(crowdG,new T.Points(g,new T.PointsMaterial({size:.95,map:emberMap,vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})));eyeG.frustumCulled=false}
const frustum=new T.Frustum(),FM=new T.Matrix4(),sphere=new T.Sphere(),COL=ambers.map(a=>col(parseInt(a,16))),HEAD={x:0,z:0},MATC=[0x7f3342,0x355b7d,0x3f7363,0x8a6a35].map(c=>col(c));
let distant=false,level=0,tick3=0;// the first twelve are drawn like the others when the camera is far enough
const armOf=c=>{const a=c.there&&c.walk<.35?c.s.act:'own';return a==='reach'||a==='light'?.62:a==='ring'?.75:a==='offer'?.32:a==='pick'||a==='take'?-.35:a==='own'||a==='chat'?-.12:0};
const inView=()=>{cam.updateMatrixWorld();FM.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);frustum.setFromProjectionMatrix(FM)};
function drawCrowd(dt){crowdG.visible=souls.length>0;if(!souls.length)return;enlist();crowdRoom(souls.length+12);farRoom(souls.length+12);
 const all=distant?[...cast,...souls]:souls,px=innerHeight/(2*Math.tan(cam.fov*PI/360)),size=px/r;level=souls.length<=600||size>16?0:size>7.4?1:2;tick3=(tick3+1)%3;
 // choose the closest for full figures
 const cand=[];if(r<44)for(const c of souls){if(!c.at.seen||c.at.rise<1)continue;const dx=c.x-cam.position.x,dy=c.y-cam.position.y,dz=c.z-cam.position.z;c.d2=dx*dx+dy*dy+dz*dz-(c.puppet?30:0)-(c.id===follow?1e5:0);if(c.d2<2300){sphere.center.set(c.x,c.y+.8,c.z);sphere.radius=1.4;if(frustum.intersectsSphere(sphere))cand.push(c)}}cand.sort((a,b)=>a.d2-b.d2);cand.length=min(cand.length,NEAR);const set=new Set(cand);for(const c of close)if(!set.has(c))drop(c);close=cand;
 const cnt=new Array(12).fill(0);
 for(const c of close){const fresh=!c.puppet;if(fresh){c.puppet=spare[c.a].pop()||puppetOf(c.a);c.row=rowsFree.pop();c.puppet.traits=c.traits;c.puppet.id=c.id;c.puppet.base.scale.copy(c.base.scale);c.puppet.h=null}const p=c.puppet;p.k=fresh||!dt?1:1-Math.exp(-7*dt*max(1,rate));animate(c,p);p.base.updateMatrixWorld(true);const o=c.row*BONES*16;p.nodes.forEach((n,i)=>{let v=true;for(let q=n;q;q=q.parent)if(!q.visible){v=false;break}if(v)boneData.set(n.matrixWorld.elements,o+i*16);else boneData.fill(0,o+i*16,o+i*16+16)});const m=rigs[c.a].near,i=cnt[c.a]++;m.row.array[i]=c.row;m.dye.array.set(c.dye,i*4)}
 rigs.forEach((q,i)=>{q.near.geometry.instanceCount=cnt[i];q.near.visible=cnt[i]>0;q.near.row.needsUpdate=q.near.dye.needsUpdate=true});if(close.length)boneT.needsUpdate=true;
 const fc=new Array(12).fill(0);let bl=0,mt=0,sl=0,ey=0;const ep=eyeG.geometry.attributes.position.array,ec=eyeG.geometry.attributes.color.array,quietly=kind()==='night',office=kind()==='office',glow=(.3+.6*(1-dayness))*min(1,38/r),dk=dt?1-Math.exp(-6*dt*max(1,rate)):1;
 for(const c of all){if(c.at?.seen===false)continue;const up=c.at?c.at.rise:1;if(up<.03)continue;const gy=(c.y||0)-(1-ease(up))*13,sc=c.base.scale.y,sx=c.base.scale.x??sc,lp=c.lie,b=c.bed;let x=c.x,z=c.z,y=gy;const u=t*(c.traits?.beat||1)+c.id*1.884;
  if(lp>0){x=V(x,b.x,lp);z=V(z,b.z-max(0,1-sc)*1.75,lp);y+=lp*((b.h??.5)+.4*sx)+sin(PI*lp)*.35}
  if(c.id>11&&lp>.35){const m=(lp-.35)/.65;O3.position.set(b.x,gy,b.z+.06);O3.rotation.set(0,0,0);O3.scale.set(1,max(.02,m),.62+.42*sc);O3.updateMatrix();matG.setMatrixAt(mt,O3.matrix);matG.setColorAt(mt++,MATC[c.id%4])}
  if(c.sit>.05&&c.id>11&&c.s.act!=='eat'){O3.position.set(x,y-.42*(1-c.sit),z);O3.rotation.set(0,c.dir,0);O3.scale.setScalar(1);O3.updateMatrix();stoolG.setMatrixAt(sl++,O3.matrix)}
  if(lp<.3){const i=bl++*4;blobA.array[i]=x;blobA.array[i+1]=gy;blobA.array[i+2]=z;blobA.array[i+3]=sx*(c.puppet?.72:1)}
  const act=c.there&&c.walk<.35?c.s.act:'',pray=act==='office'?together*nodAt(bellT,c.lag||0):act==='pray'?.8*pulse(u%11.5,1.1,2.4,5.2,6.8):0;
  const f=c.dir+(c.ny||0),fx=sin(f),fz=cos(f),face=fx*(cam.position.x-x)+fz*(cam.position.z-z);
  if(lp<.5&&face>0&&!c.puppet){const i=ey++*3,q=COL[c.id>11?(c.ci??=ambers.indexOf(c.iris)):c.id%7],h=(1.34-.35*pray+.2*c.sit)*sc,g=glow*min(1,2*face/r);ep[i]=x+fx*.62*sx;ep[i+1]=y+h;ep[i+2]=z+fz*.62*sx;ec[i]=q.r*g;ec[i+1]=q.g*g*.8;ec[i+2]=q.b*g*.6}
  if(c.puppet)continue;const a=c.a??c.id,fo=F[a];if(fc[a]>=fo.cap)continue;const lazy=level===2&&dt&&c.pose&&(c.id+tick3)%3;if(!lazy){const look=pulse(u%8.6,.3,.95,1.8,2.7),wy=act==='office'?0:.1*sin(u*.92)+look*(c.id%2?.42:-.33),wx2=act==='write'||act==='read'?.3:act==='pick'||act==='inspect'||act==='take'?.26:act==='reach'?-.2:act==='chat'?.08*sin(t*6+c.id):act==='office'?.05-.3*together*pulse((bellT-(c.lag||0)+18)%9,4.2,6.3,7.8,9):.03;c.ny=(c.ny||0)+(wy-(c.ny||0))*dk;c.nh=(c.nh||0)+(armOf(c)+(act==='office'?.42*together*pulse((bellT-(c.lag||0)+18)%9,4.2,6.3,7.8,9):0)-(c.nh||0))*dk;const busy=act==='hoe'||act==='sweep'||act==='stir'||act==='pick'||act==='reach'||act==='write',q=c.pose??=[0,0,0];q[0]=c.nh+(busy?.16*sin(u*2.4):act==='chat'?.12*max(0,sin(t*3+c.id)):0);q[1]=act==='pick'?.36:act==='hoe'?.12+.16*abs(sin(u*1.2)):act==='write'||act==='inspect'||act==='stir'?.12:.02*sin(u*2.5);q[2]=wx2}
  const i=fc[a]++*4,A=fo.iAt.array,Z=fo.iSize.array,P=fo.iPose.array,M=fo.iMore.array,D=fo.iDye.array;A[i]=x;A[i+1]=y;A[i+2]=z;A[i+3]=lp?turn(c.dir,0,lp):c.dir;Z[i]=sx;Z[i+1]=sc;Z[i+2]=c.pose[0];Z[i+3]=quietly&&lp>.5||pray>.55?1:0;P[i]=c.walk;P[i+1]=c.step;P[i+2]=c.pose[1];P[i+3]=ease(lp);M[i]=c.sit;M[i+1]=pray;M[i+2]=c.pose[2];M[i+3]=c.ny;const dy=c.dye??=[...PAL[people[c.id][1]],IRIS[c.id%7]];D[i]=dy[0];D[i+1]=dy[1];D[i+2]=dy[2];D[i+3]=dy[3]}
 F.forEach((f,i)=>{for(const k of farFields){f[k].clearUpdateRanges();f[k].addUpdateRange(0,fc[i]*4);f[k].needsUpdate=true}f.level.forEach((m,l)=>{m.geometry.instanceCount=fc[i];m.visible=l===level&&fc[i]>0})});
 blob.geometry.instanceCount=bl;blobA.clearUpdateRanges();blobA.addUpdateRange(0,bl*4);blobA.needsUpdate=true;matG.count=mt;matG.visible=mt>0;if(mt){matG.instanceMatrix.needsUpdate=true;matG.instanceColor.needsUpdate=true}stoolG.count=sl;stoolG.visible=sl>0;if(sl)stoolG.instanceMatrix.needsUpdate=true;eyeG.geometry.setDrawRange(0,ey);eyeG.geometry.attributes.position.needsUpdate=eyeG.geometry.attributes.color.needsUpdate=true}

// ---- the light of many choirs: a river from every shrine, and a spark from every pair of hands
const APEX=new T.Vector3(0,17,-12.84),skyU={apex:{value:APEX},k:answer,tt:{value:0},dim:{value:1},map:{value:emberMap},px:{value:1}};
const riverM=new T.ShaderMaterial({uniforms:skyU,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:`attribute vec4 iFrom;uniform vec3 apex;uniform float tt;varying vec2 st;varying float ph,far;
 vec3 way(float u){vec3 a=iFrom.xyz,b=a+vec3(0.,(apex.y-a.y)*.72,0.),c=vec3(mix(a.x,apex.x,.55),apex.y*1.04,mix(a.z,apex.z,.55));float v=1.-u;vec3 p=v*v*v*a+3.*v*v*u*b+3.*v*u*u*c+u*u*u*apex;float w=u*v*4.;p.x+=w*.5*sin(u*9.+iFrom.w*5.-tt*.8);p.y+=w*.35*cos(u*7.+iFrom.w*3.-tt*.6);return p;}
 void main(){float u=position.x;vec3 p=way(u),q=way(min(1.02,u+.02));vec3 d=normalize(q-p+1e-5),s=normalize(cross(d,cameraPosition-p));float w=mix(.6,.34,u)*(1.+.5*sin(u*14.-tt*1.7+iFrom.w));st=vec2(u,position.y);ph=iFrom.w;far=smoothstep(9.,34.,distance(p,cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(p+s*position.y*w,1.);}`,
 fragmentShader:`varying vec2 st;varying float ph,far;uniform float k,tt,dim;void main(){float e=1.-abs(st.y),pulse=pow(.5+.5*cos(st.x*22.-tt*3.1+ph*6.),6.);float a=(pow(e,2.)*.32+pow(e,9.)*(.4+1.5*pulse))*smoothstep(0.,.06,st.x)*(1.-.55*smoothstep(.75,1.,st.x));gl_FragColor=vec4(vec3(1.,.66,.25)*a*k*dim*far,1.);
 #include <colorspace_fragment>
 }`});
const moteM=new T.ShaderMaterial({uniforms:skyU,transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`attribute vec4 aim;uniform float tt,k,px;varying float g;void main(){float u=fract(tt*.16+aim.w);vec3 p=position;float e=u*u*(3.-2.*u);p.xz=mix(p.xz,aim.xy,e*e);p.y+=(aim.z-p.y)*pow(u,1.25);p.x+=.16*sin(tt*2.+aim.w*40.)*u;g=sin(3.1416*pow(u,.7))*k;vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=max(1.6,px*.34/-q.z);}`,fragmentShader:`uniform sampler2D map;varying float g;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vec3(1.,.72,.3)*a*g*1.5,1.);
 #include <colorspace_fragment>
 }`});
let river=null,motes=null,pillarL=null;const crown=bloom(S,0,17,-12.84,9,0xffb648,0),crown2=bloom(S,0,17,-12.84,3.4,0xfff0c0,0);crown.visible=crown2.visible=false;
function rivers(){for(const m of[river,motes])if(m){S.remove(m);m.geometry.dispose()}river=motes=null;if(!courts)return;const n=36,P=[],g=new T.InstancedBufferGeometry();for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n;for(const[u,v]of[[a,-1],[b,-1],[b,1],[a,-1],[b,1],[a,1]])P.push(u,v,0)}g.setAttribute('position',new T.Float32BufferAttribute(P,3));const Fm=[];for(let i=0;i<courts;i++){const p=plots[i];Fm.push(p.x,p.y+3.1,p.z-4.6,hash(i,51))}Fm.push(0,4.4,-12.84,.3);g.setAttribute('iFrom',new T.InstancedBufferAttribute(new Float32Array(Fm),4));g.instanceCount=courts+1;river=at(S,new T.Mesh(g,riverM));river.frustumCulled=false;river.renderOrder=5;skyU.dim.value=max(.16,min(1,3.1/Math.sqrt(courts+6)));
 const per=souls.length>2500?2:souls.length>800?3:5,a=new Float32Array(souls.length*per*3),b=new Float32Array(souls.length*per*4);souls.forEach((c,i)=>{const p=c.home,s=stall(p,c.k);for(let j=0;j<per;j++){const q=i*per+j;a[q*3]=s.x+sin(s.dir)*.6;a[q*3+1]=p.y+.95*c.base.scale.y;a[q*3+2]=s.z+cos(s.dir)*.6;b.set([p.x,p.z-4.6,p.y+3.3,hash(c.id,60+j)],q*4)}});const h=new T.BufferGeometry();h.setAttribute('position',new T.BufferAttribute(a,3));h.setAttribute('aim',new T.BufferAttribute(b,4));motes=at(S,new T.Points(h,moteM));motes.frustumCulled=false;motes.renderOrder=5}
function skyLight(){const on=courts>0&&answer.value>.008;if(river)river.visible=motes.visible=on;crown.visible=crown2.visible=on;if(!on)return;skyU.tt.value=t;skyU.px.value=R.domElement.height/(2*Math.tan(cam.fov*PI/360));const z=min(3.2,.8+courts**.4*.5);for(const[s,a,q]of[[crown,.55,8],[crown2,.95,3]]){s.position.copy(APEX);s.material.opacity=a*answer.value;s.scale.setScalar(q*z*(1+.06*sin(t*2.3)))}}

// ---- how many
const HOME=HOME_AGENTS,MOST=MAX_AGENTS,PKEY='orans-monastery-people';let growing=false;
function populate(n,now=false,persist=true){n=Math.round(min(MOST,max(HOME,+n||HOME)));const need=Math.ceil((n-HOME)/CAP),was=courts;settle(need);courts=need;for(const p of plots.slice(need))p.rise=0;for(let i=was;i<need;i++){plots[i].rise=now?1:0;plots[i].wait=now?0:min(1.6,(i-was)*.05)}for(let i=0;i<need;i++)plots[i].n=min(CAP,n-HOME-i*CAP);
 while(souls.length>n-HOME){const c=souls.pop();if(c.puppet){drop(c);close=close.filter(o=>o!==c)}}while(souls.length<n-HOME)souls.push(born(souls.length+HOME));if(follow>=n)go(view);if(view.startsWith('court')&&+view.slice(5)>=need)go('Monastery');
 for(const c of souls)if(c.at.i>=need||c.s.pl>=need)land(c,sleepless(c));lay();growing=!now&&need>was;TU.reach.value=courts?max(40,box3.max.x-box3.min.x,box3.max.z-box3.min.z)*.6:40;tableWas=-1;frameAll();rivers();rainRoom();if(persist)try{localStorage.setItem(PKEY,n)}catch{}return n}
const sleepless=c=>{const s=wish(c);return s.pl>=courts?strollOf(c.home,c.k):s};
function grow(dt){if(!growing)return;growing=false;let moved=false;for(let i=0;i<courts;i++){const p=plots[i];if(p.rise<1){moved=true;if((p.wait-=dt)<=0)p.rise=min(1,p.rise+dt/1.1);if(p.rise<1)growing=true}}if(moved)lay()}
// framing: far enough to see every court
const FIT={d:53.2,x:0,y:1.5,z:-1.53,el:.645,aspect:0};
function frameAll(){FIT.aspect=cam.aspect;if(courts)APEX.y=max(20,box3.max.y+7+.05*(box3.max.x-box3.min.x));if(!courts){Object.assign(FIT,{d:53.2*max(1,1.21/cam.aspect),x:0,y:1.5,z:-1.53,el:.645});return}
 const pts=[];const add=(x,y,z)=>pts.push([x,y,z]);for(let i=0;i<courts;i++){const p=plots[i];for(const s of[-1,1]){add(p.x+s*HX,p.y+1,p.z+HZ);add(p.x+s*HX,p.y+7,p.z-HZ)}}for(const s of[-1,1]){add(s*19,0,13);add(s*16,9,-15)}add(0,APEX.y+1.5,-12.84);FIT.el=.645-.07*min(1,courts/60);
 const e=FIT.el,ta=VIEWS.Monastery[5],tn=Math.tan(cam.fov*PI/360);const right=[cos(ta),0,-sin(ta)],back=[sin(ta)*cos(e),sin(e),cos(ta)*cos(e)],up=[-sin(ta)*sin(e),cos(e),-cos(ta)*sin(e)],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];let lo=40,hi=1500,best;
 const tryAt=d=>{let cx=0,cy=0;const q=pts.map(p=>[dot(p,right),dot(p,up),dot(p,back)]);const bm=q.reduce((a,p)=>max(a,p[2]),-1e9),b0=(bm+q.reduce((a,p)=>min(a,p[2]),1e9))/2;let x0=-1e9,x1=1e9,y0=-1e9,y1=1e9;const ty=tn*.93,tx=tn*cam.aspect*.94;for(const[a,b,c]of q){const w=d-(c-b0);if(w<1)return null;x0=max(x0,a-tx*w);x1=min(x1,a+tx*w);y0=max(y0,b-ty*w*.9);y1=min(y1,b+ty*w)}if(x0>x1||y0>y1)return null;cx=(x0+x1)/2;cy=(y0+y1)/2;return[cx,cy,b0]};
 for(let i=0;i<24;i++){const m=(lo+hi)/2,o=tryAt(m);if(o){best=o;hi=m}else lo=m}if(best){FIT.d=hi;for(const[i,k]of[[0,'x'],[1,'y'],[2,'z']])FIT[k]=right[i]*best[0]+up[i]*best[1]+back[i]*best[2]}}
const courtName=i=>{const p=plots[i];return`Court of ${p.name}`},courtSay=i=>{const p=plots[i];return`${courtName(i)}: ${crafts[p.left][0]}, ${crafts[p.right][0]}`};
const courtView=i=>{const p=plots[i];return[p.x,p.y+.9,p.z-.1,22.5,.62,0]};
const courtBox=new T.Box3();function courtHit(){let best=1e9,j=-1;for(let i=0;i<courts;i++){const p=plots[i];courtBox.min.set(p.x-HX,p.y-3,p.z-HZ);courtBox.max.set(p.x+HX,p.y+1.2,p.z+HZ);let q=ray.ray.intersectBox(courtBox,hitPt);let d=q?hitPt.distanceTo(cam.position):1e9;courtBox.min.set(p.x-2.4,p.y,p.z-HZ);courtBox.max.set(p.x+2.4,p.y+6.4,p.z-4.7);q=ray.ray.intersectBox(courtBox,hitPt);if(q)d=min(d,hitPt.distanceTo(cam.position));if(d<best){best=d;j=i}}return[j,best]}
const soulV=new T.Vector3();function soulHit(e){const size=innerHeight/(2*Math.tan(cam.fov*PI/360));let best=1e9,j=-1;for(const c of distant?[...cast,...souls]:souls){const s=c.base.scale.y;soulV.set(c.lie>.5?c.bed.x:c.x,(c.y||0)+(c.lie>.5?.5:.86*s),c.lie>.5?c.bed.z-1:c.z).project(cam);if(soulV.z>1)continue;const w=(cam.far*cam.near)/(cam.far-(soulV.z*.5+.5)*(cam.far-cam.near)),k=size/w;if(k<11)continue;const dx=((soulV.x+1)*innerWidth/2-e.clientX)/(k*.62*s),dy=((1-soulV.y)*innerHeight/2-e.clientY)/(k*.95*s);if(dx*dx+dy*dy<1&&w<best){best=w;j=c.id}}return[j,best]}
const who=id=>id<12?cast[id]:souls[id-12],nameOf=id=>id<12?roles[id]:souls[id-12].role;


// ---- Main loop, camera, UI, and Orans engine connection
function kit(q){const mk=()=>group(q.hands),t={};
 t.quill=mk();{const a=box(t.quill,.02,.22,0,.02,.46,.02,cream);a.rotation.z=-.35;const f=box(t.quill,.11,.36,0,.09,.3,.015,0xf5dfb7);f.rotation.z=-.35}
 t.tome=mk();t.tome.position.set(0,.09,.23);t.tome.rotation.x=.6;for(let s of[-1,1]){const l=group(t.tome);l.rotation.z=.26*s;box(l,s*.2,-.03,0,.41,.05,.5,0x2f5d85);box(l,s*.19,.02,0,.38,.07,.45,cream);for(let i=0;i<4;i++)box(l,s*.19,.058,i*.09-.14,.24,.004,.016,0x93471f)}
 t.can=mk();t.can.position.set(0,.02,.28);pillar(t.can,0,0,0,.15,.3,.19,0x4d7b86,10);const sp=pillar(t.can,0,.08,.27,.03,.4,.05,0x4d7b86);sp.rotation.x=1.05;pillar(t.can,0,.19,.45,.09,.05,.05,brass).rotation.x=1.05;box(t.can,0,.22,-.05,.04,.05,.26,brass);for(let i=0;i<5;i++)box(t.can,(i-2)*.035,-.12-(i%2)*.16,.62,.012,.13,.012,'8fd3ee');
 const pole=(g,l,y)=>pillar(g,0,y,0,.026,l,.03,0x8a5a33);
 t.hoe=mk();t.hoe.position.set(0,.05,.24);pole(t.hoe,1.5,-.05);box(t.hoe,0,-.78,.1,.24,.05,.24,0x4a4a5c);
 t.broom=mk();t.broom.position.set(0,.05,.24);pole(t.broom,1.3,0);pillar(t.broom,0,-.62,0,.07,.26,.17,0xd6a655,7);
 t.ladle=mk();t.ladle.position.set(0,.02,.26);pole(t.ladle,.8,-.12);
 t.bowl=mk();pillar(t.bowl,0,.06,.28,.2,.12,.12,0xb9875a,10);pillar(t.bowl,0,.125,.28,.17,.012,.17,0xc9612f,10);
 t.spoon=mk();box(t.spoon,0,.08,.3,.035,.03,.22,brass);
 t.rack=mk();t.rack.position.set(0,.02,.24);box(t.rack,0,0,0,.8,.05,.06,wood);for(let i=0;i<6;i++)pillar(t.rack,-.32+i*.128,-.24,0,.03,.42,.04,0xffe2a0);
 t.wick=mk();t.wick.position.set(0,.05,.25);t.wick.rotation.x=.35;pole(t.wick,1.1,.2);box(t.wick,0,.78,0,.03,.09,.03,'ffd36b');bloom(t.wick,0,.8,0,.7,0xff9a30,.8);
 t.basket=mk();pillar(t.basket,0,-.08,.3,.24,.2,.17,0xb98545,10);for(let i=0;i<3;i++)ball(t.basket,-.09+i*.09,.03,.3,.09,leafL);return t}
function bake(root,moving){root.updateMatrixWorld(true);const own=new Map(),kill=[];const seen=o=>{for(let p=o;p&&p!==root.parent;p=p.parent)if(!p.visible)return false;return true};
 root.traverse(o=>{if(!o.isMesh||o.geometry===plane||moving.has(o))return;kill.push(o);if(!seen(o))return;let p=o.parent;while(!moving.has(p))p=p.parent;const key=o.material.isMeshBasicMaterial?1:0;const bag=own.get(p)||own.set(p,[[],[]]).get(p);bag[key].push(o)});
 const inv=new T.Matrix4(),m4=new T.Matrix4(),made=[];for(const[p,bags]of own){inv.copy(p.matrixWorld).invert();bags.forEach((bag,basic)=>{if(!bag.length)return;const P=[],Q=[],C=[];for(const o of bag){let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(m4.multiplyMatrices(inv,o.matrixWorld));const a=g.attributes,c=o.material.color;for(const v of a.position.array)P.push(v);for(const v of a.normal.array)Q.push(v);for(let i=0;i<a.position.count;i++)C.push(c.r,c.g,c.b)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(Q,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));const m=new T.Mesh(g,basic?bakeB:bakeL);m.castShadow=!basic;m.receiveShadow=!basic;made.push([p,m])})}
 for(const o of kill)o.removeFromParent();for(const[p,m]of made)p.add(m)}
const bakeL=new T.MeshStandardMaterial({vertexColors:true,roughness:.77}),bakeB=new T.MeshBasicMaterial({vertexColors:true});
const roles=['The scribe','The gardener','The pilgrim','The watcher','The courier','The bell ringer','The lamplighter','The illuminator','The herbalist','The cook','The librarian','The candle maker'];
for(let[id,[k,c,task,mark,,,,scale,build,hood,gaze,beat,tilt]]of people.entries())monk(0,0,0,c,task,scale,k,id,{mark,build,hood,gaze,beat,tilt,iris:ambers[id%7]});
const rigs=raw.map(q=>{q.arms.forEach((a,i)=>{T0.set((i?1:-1)*.066,.146,.604).sub(a.position);a.quaternion.setFromUnitVectors(FZ,T0.normalize())});q.husk=husk(q,.045,8);q.husk2=husk(q,.17,6);q.husk3=husk(q,.36,4);q.tools=kit(q);q.own=[q.book,q.tray,q.extra];q.dark=q.base.children.find(o=>o.geometry===plane);q.base.rotation.order='YXZ';
 const mv=new Set([q.base,q.body,q.chest,q.head,q.hands,q.skirt,...q.feet,...q.arms,...q.eyes,...q.palms,...q.bits,...Object.values(q.tools),...[q.book,q.page,q.tray,q.extra,q.flame].filter(Boolean)]);bake(q.base,mv);q.k=1;return q});

const stoneM=join(stage,false),paneM=join(panes,true);
illumine(stoneM);illumine(ground.material);
const FG=pillarGeo(.004,.2,.055),flameM=at(S,new T.InstancedMesh(FG,new T.MeshBasicMaterial({color:0xffc552}),fires.length));flameM.frustumCulled=false;function pillarGeo(a,h,b){return new T.CylinderGeometry(a,b,h,6)}
const glow=(size,color)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(fires.flatMap(f=>[f.x,f.y+.03,f.z+.05]),3));g.setAttribute('color',new T.Float32BufferAttribute(fires.length*3,3));const c=new Float32Array(fires.length*3);g.setAttribute('color',new T.BufferAttribute(c,3));const p=at(S,new T.Points(g,new T.PointsMaterial({size,map:emberMap,vertexColors:true,color,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})));p.frustumCulled=false;return[g,c]};
const halos=[glow(1.7,0xff8a26),glow(.6,0xffc060)],M=new T.Matrix4(),Q0=new T.Quaternion(),E0=new T.Euler(),SC=new T.Vector3(),PO=new T.Vector3();
const lights=[[lamp(S,0,3.4,-9,0xffb04a,10,13),10,1],[lamp(S,9,1.5,-12.2,0xff7a2c,9,8),9,.6],[lamp(S,-13,2,-8,0xffa850,7,7),7,.25],[lamp(S,10.8,1.8,2.4,0xff9338,8,8),8,.4],[lamp(S,0,2.6,5.6,0xffa04a,9,9),9,0],[lamp(S,12.7,1.9,-9,0xffa04a,6,7),6,.2]];
function flicker(dt){let moved=false;fires.forEach((f,i)=>{if(f.moved){f.moved=false;moved=true;halos.forEach(([g])=>g.attributes.position.setY(i,f.y+.03))}f.k+=(f.on-f.k)*min(1,dt*2.5);const h=f.k*f.s*(1+.1*sin(t*13+f.p)+(altarSet.has(f)?together*.5:0));PO.set(f.x,f.y+(h-1)*.08,f.z);E0.set(0,0,.16*sin(t*7.8+f.p));Q0.setFromEuler(E0);SC.setScalar(max(.0001,h));M.compose(PO,Q0,SC);flameM.setMatrixAt(i,M);const g=f.k*(.3+.75*(1-dayness))*(1+.07*sin(t*9+f.p))*min(1.4,f.s);halos.forEach(([,c],k)=>{const v=g*(k?1.35:1)*(altarSet.has(f)?1+together*.5:1);c[i*3]=c[i*3+1]=c[i*3+2]=v})});flameM.instanceMatrix.needsUpdate=true;if(moved)halos.forEach(([g])=>g.attributes.position.needsUpdate=true);halos.forEach(([g])=>g.attributes.color.needsUpdate=true);
 const lit=lanterns.reduce((a,l)=>a+l.k,0)/lanterns.length;lights.forEach(([l,p,d],i)=>{const f=i===4?lit:1;l.intensity=p*f*(1.15-.75*dayness+d*.3)*(1+.04*sin(t*8+i*2))*(i===0?1+together*3.2:1+together*.66)});
 paneM.color.setScalar(.56+.65*dayness+together*1.44);ascension();
 manualRing=max(0,manualRing-dt);const ringing=k5()&&bellT<9&&(manualRing>0||cast[5].there&&cast[5].s===rope0);ringA+=((ringing?1:0)-ringA)*min(1,dt*(ringing?1.6:.9));bell.rotation.z=.62*ringA*sin(t*3.1);rope.position.y=1.5+.16*ringA*sin(t*3.1)}
let ringA=0,manualRing=0;const altarSet=new Set(altar);

const $=q=>document.querySelector(q),canvas=R.domElement,still=matchMedia('(prefers-reduced-motion: reduce)').matches;let t=1.5,rate=still?0:1,then=0,follow=-1,followAgent=null,drag=null,moved=false;
const VIEWS={Monastery:[0,1.5,-1.53,53.2,.645,-.122],Chapel:[0,2.01,-9.44,20.7,.61,0],Scriptorium:[-11.9,1.39,-9.1,16.25,.52,-.12],Refectory:[11.83,1.14,-9.4,15.2,.55,.12],Dormitory:[-11.4,.6,2.6,15.2,.72,-.1],Workshop:[11.6,.8,2.2,15.2,.6,.1],Garden:[0,.5,7.66,19,.52,0]};
let view='Monastery',theta=VIEWS.Monastery[5],el=VIEWS.Monastery[4],zoom=1;const center=new T.Vector3(0,.6,-2.6),dest=new T.Vector3(),eye=new T.Vector3();let r=40,A=0,EL=.7;
const ray=new T.Raycaster(),pickable=[];for(const q of rigs)q.base.traverse(o=>{if(o.isMesh&&o.geometry!==plane){o.userData.actor=q.id;pickable.push(o)}});
const aim=e=>ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},cam);
function hit(e){aim(e);const h=ray.intersectObjects(pickable,false).find(h=>{for(let p=h.object;p;p=p.parent)if(!p.visible)return false;return true});if(h)return h.object.userData.actor;
 if(e.pointerType!=='touch')return -1;
 let best=17,j=-1;for(const q of rigs){if(!q.base.visible)continue;const c=hitPt.copy(q.base.position);c.y+=q.base.scale.y;if(c.project(cam).z>1)continue;const d=Math.hypot((c.x+1)*innerWidth/2-e.clientX,(1-c.y)*innerHeight/2-e.clientY);if(d<best){best=d;j=q.id}}return j}
let fine=1,slow=0,seen2=0;function keepPace(ms){if(!courts||follow>=0||view!=='Monastery'){if(fine<1){fine=1;resize()}slow=seen2=0;return}if(ms>42)slow++;if(++seen2<40)return;const m=slow/seen2;slow=seen2=0;if(m>.3&&fine>.72&&!growing){fine=max(.72,fine*.88);resize()}}
function resize(){const a=min(devicePixelRatio,1600/innerWidth,1000/innerHeight)*fine;R.setSize(innerWidth*a,innerHeight*a,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();if(FIT.aspect!==cam.aspect)frameAll();paint(0)}
const abbeyAt=new T.Sphere(new T.Vector3(0,0,-1),29);let shadeAbbey=0;
function paint(dt){heaven();snore();const far=courts>0&&r>(distant?58:64);if(far!==distant){distant=far;shadeAbbey=0;for(const q of rigs)q.base.visible=!far}
 rigs.forEach(q=>{const c=cast[q.id];if(distant){const b=beds[q.id];b.cover.visible=c.lie>.72;b.folded.visible=c.lie<.1;q.base.position.set(c.x,0,c.z);return}q.k=dt?1-Math.exp(-7*dt*max(1,rate)):1;animate(c,q)});flicker(dt*rate);
 const solo=follow>=0;let v=viewOf(view),d;if(solo&&follow>11){const c=who(follow),k=ease(c.lie);dest.set(V(c.x,c.bed.x,k),c.y+max(1.05*c.base.scale.y,.9),V(c.z,c.bed.z-.8,k));d=7.4*max(1,.72/cam.aspect)}else if(solo){const b=rigs[follow].base;dest.set(b.position.x,max(1.05*b.scale.y,.9),b.position.z);d=7.4*max(1,.72/cam.aspect)}else if(view==='Monastery'&&courts){dest.set(FIT.x+pan.x,FIT.y+pan.y,FIT.z+pan.z);d=FIT.d}else{dest.set(v[0],v[1],v[2]);d=v[3]*max(1,(view==='Monastery'?1.21:view==='Chapel'?.9:view==='Garden'?1.6:1.24)/cam.aspect)}
 d*=zoom;const k=dt?1-Math.exp(-(solo?5:3.2)*dt):1;center.lerp(dest,k);r+=(d-r)*k;{const n=max(.1,r*.03),f=max(440,r*3.4);if(abs(cam.near-n)>n*.05||cam.far!==f){cam.near=n;cam.far=f;cam.updateProjectionMatrix()}}A+=(theta-A)*(dt?1-Math.exp(-9*dt):1);EL+=(el-EL)*(dt?1-Math.exp(-9*dt):1);
 valley.pan.value.set(A*.235,min(.223,max(.055,.078*cam.aspect)));valley.angle.value=(.645-EL)*.32;S.fog.density=.11/max(26,r*1.15)*(1+wx.fog*4.5+wx.rain*.7+wx.snow*.8);listen();clear+=((solo?lookOver():0)-clear)*(dt?1-Math.exp(-4.5*dt):1);{const e=min(1.38,EL+clear);eye.set(sin(A)*cos(e),sin(e),cos(A)*cos(e)).multiplyScalar(r).add(center)}cam.position.copy(eye);cam.lookAt(center);cam.updateMatrixWorld();
 if(courts){inView();look();simplify(innerHeight/(2*Math.tan(cam.fov*PI/360))/r<7.4);cutaway(follow>11?who(follow).at.i:view.startsWith('court')&&follow<0?+view.slice(5):-1);trestles(dt*rate);townLight(dt);skyLight();drawCrowd(dt);const v=frustum.intersectsSphere(abbeyAt);if(v!==abbeyG.visible){abbeyG.visible=ground.visible=flameM.visible=v;if(!distant)for(const q of rigs)q.base.visible=v}shadeAbbey-=dt;R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=v&&(!distant||shadeAbbey<=0);if(shadeAbbey<=0)shadeAbbey=.6}else{crowdG.visible=false;skyLight();abbeyG.visible=ground.visible=flameM.visible=true;R.shadowMap.autoUpdate=true;for(const q of rigs)q.base.visible=true}
 R.render(S,cam);words();readPrayers()}
let clear=0;function blocked(e){const q=[sin(A)*cos(e),sin(e),cos(A)*cos(e)],o=[dest.x,dest.y,dest.z];return solid.some(b=>{let n=.35,f=r;for(let i=0;i<3;i++){if(abs(q[i])<1e-6){if(o[i]<b[i]||o[i]>b[i+3])return false;continue}let a=(b[i]-o[i])/q[i],c=(b[i+3]-o[i])/q[i];if(a>c)[a,c]=[c,a];n=max(n,a);f=min(f,c);if(n>f)return false}return true})}
function lookOver(){for(let a=0;a<1;a+=.08)if(!blocked(min(1.38,el+a))&&!blocked(min(1.38,el+a+.05)))return a?a+.06:0;return .75}
const zs=[0,1,2].map(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#fff';g.font='52px "Old Standard",Georgia,serif';g.textAlign='center';g.fillText('z',32,46);const s=at(S,new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,color:0xffe7b0})));s.visible=false;return s});
function snore(){const c=cast.find(c=>c.nap)||(kind()==='night'?cast.find(c=>c.lie>.95&&c.id===(Math.floor(t/7)%12)):null);zs.forEach((s,i)=>{s.visible=!!c;if(!c)return;const k=(t*.42+i/3)%1,b=rigs[c.id].base;s.position.set(b.position.x+.35+.25*k,b.position.y+(c.nap?1.6*b.scale.y:.75)+k*1.05,b.position.z-(c.nap?0:1.5));s.scale.setScalar(.24+.3*k);s.material.opacity=sin(PI*k)})}
let shown='';const doing=a=>cast.filter(c=>c.there&&c.s.act===a).length;
function words(){
 const h=hour(),mm=Math.floor(h*4)*15%60,time=String(Math.floor(h)).padStart(2,'0')+':'+String(mm).padStart(2,'0'),k=kind(),n=cast.filter(c=>c.there&&c.s.act==='office').length+chorus,all=12+souls.length;
 let line=k==='office'?(bellT<9?'The bell calls everyone to the chapel':n<all?`${n} of ${all} have come to pray`:all>12?`All ${all} pray together`:'All twelve pray together'):k==='work'?'Everyone is at their own work':k==='meal'?(doing('eat')<12?'They gather at the table':'They eat together, in silence'):k==='rest'?weather()==='rain'?'It rains, so they sit together inside':cast.some(c=>c.march&&c.path.length)?'A procession of lights goes round the cloister':weather()==='snow'&&made.snowman<1?'Two of them build a snowman':(lanterns.every(l=>l.on)?'The lanterns are lit, and they talk':'The lamplighter lights the lanterns'):doing('sleep')<(LEN-clock<18?1:11)?'They go to bed':'They sleep, and one keeps vigil';
 let engineLine='';
 if(engineState){
  const active=engineConnected?engineState.agents.filter(a=>a.phase!=='waiting').length:0;
  engineLine=captionFor(engineState.status.kind,plural(engineState.agents.length,'agent'),active,engineState.settings.praying,engineConnected);
 }
 let tag='';if(follow>=0){const c=who(follow);tag=`${nameOf(follow)}|${c.pending&&k==='office'&&!c.path.length&&c.next!==c.s?(c.hurry?'Has not noticed the bell':'Hearing the bell'):c.hurry&&c.path.length?'Late, hurrying to prayer':c.march&&c.path.length?'Walking in the procession':c.nap?'Asleep over the page':c.there?c.s.say:c.path.length?c.next===rope0?'On the way to the bell':'Walking: '+c.s.say[0].toLowerCase()+c.s.say.slice(1):c.s.say}`;if(follow>11)tag+=`. ${courtName(c.home.i)}`}
 const key=time+DAY[block][1]+line+engineLine+tag+rate+day+noisy;if(key===shown)return;shown=key;
 $('#hour').textContent=DAY[block][1];$('#time').textContent=time;
 $('#line').textContent=engineLine?`${line} · ${engineLine}`:line;
 $('#who').hidden=!tag;$('#day').textContent=`Day ${day+1}, ${DAYS[day%DAYS.length][0].toLowerCase()}`;$('#sound').setAttribute('aria-pressed',noisy);
 if(tag){const[a,b]=tag.split('|');$('#who header b').textContent=a;$('#who header span').textContent=b}
 $('#bell').disabled=k==='office';$('#toggle').setAttribute('aria-pressed',String(!rate));$('#toggle').setAttribute('aria-label',rate?'Freeze scene':'Resume scene');$('#toggle').title=rate?'Freeze scene animation (prayers keep running)':'Resume scene animation';$('#tempo').textContent=rate===4?'4×':rate?'':'Still';
 for(const b of document.querySelectorAll('#speed [data-rate]'))b.setAttribute('aria-pressed',+b.dataset.rate===rate);
}
const viewOf=v=>v.startsWith('court')?courtView(+v.slice(5)):v==='Monastery'?[0,1.5,-1.53,53.2,FIT.el,VIEWS.Monastery[5]]:VIEWS[v],pan=new T.Vector3();
function go(v){view=v;follow=-1;followAgent=null;zoom=1;pan.set(0,0,0);theta=viewOf(v)[5];el=viewOf(v)[4];mark();if(!rate)paint(0)}
function choose(id,agentId=null){if(id<0)return go(view);follow=id;followAgent=agentId;zoom=1;const c=who(id),praying=c.there&&c.s.act==='office';el=praying?.69:.53;theta=praying?Math.sign(c.dir)*.38:max(-.7,min(.7,theta));mark();if(!rate)paint(0)}
function mark(){for(const b of document.querySelectorAll('#places button'))b.setAttribute('aria-pressed',follow<0&&b.textContent===view);$('#back').hidden=follow>=0||view==='Monastery';menu(false);hint('')}
for(const v of Object.keys(VIEWS)){const b=document.createElement('button');b.textContent=v;b.onclick=()=>go(v);$('#places').append(b)}
for(const b of document.querySelectorAll('#speed [data-rate]'))b.onclick=()=>{rate=+b.dataset.rate;paint(0)};
$('#bell').onclick=()=>{manualRing=8;const n=DAY.findIndex((d,i)=>i>block&&d[3]==='office');clock=n<0?LEN-.01:DAY[n][0];if(!rate)rate=1;advance(.02)};
$('#tomorrow').onclick=()=>{clock=LEN-.01;if(!rate)rate=1;advance(.02);if(!noisy)paint(0)};
$('#sound').onclick=()=>{sound(!noisy);paint(0)};
setInterval(keep,20000);addEventListener('pagehide',keep);
$('#whoBack').onclick=()=>go(view);

const areas=[['Bell',5.11,0,-8.24,7.38,11.93,-5.55],['Chapel',-5,0,-16.35,5,9.48,-15.3],['Garden',-11.96,-.24,7.36,9.5,.62,12.99],['Garden',-4,-.1,-1.9,4,1.25,4.9],...rooms.map(([x,z,a,b],i)=>[Object.keys(VIEWS)[i+1],x,-.12,z,a,.83,b]),['Scriptorium',-16.38,.83,-14.3,-7.23,5.9,-13.32],['Scriptorium',-17,0,-16.12,-14.65,11.9,-13.86],['Refectory',7.23,.83,-14.3,16.38,4.2,-13.32]].map(([name,...v])=>[name,new T.Box3(new T.Vector3(...v.slice(0,3)),new T.Vector3(...v.slice(3)))]);
const hitPt=new T.Vector3();function siteHit(e){aim(e);let site='',best=Infinity;if(courts){const[j,d]=courtHit();if(j>=0){best=d;site='court'+j}}for(const [name,box]of areas){if(ray.ray.intersectBox(box,hitPt)){const d=hitPt.distanceTo(cam.position);if(d<best){best=d;site=name}}}return site}
function menu(open){$('#clockMenu').hidden=!open;$('#clock').setAttribute('aria-expanded',open);if(open)hint('')}
function hint(label,e){const tip=$('#hint');tip.hidden=!label;if(!label)return;tip.textContent=label;tip.style.left=min(innerWidth-tip.offsetWidth-6,e.clientX+15)+'px';tip.style.top=max(6,e.clientY-39)+'px'}
$('#clock').onclick=()=>menu($('#clockMenu').hidden);$('#back').onclick=()=>go('Monastery');

const headN=$('#people input[type=number]'),headR=$('#people input[type=range]'),ofRange=v=>{const n=HOME*pow(MOST/HOME,v/1000);return n<60?Math.round(n):n<300?Math.round(n/5)*5:n<1500?Math.round(n/25)*25:Math.round(n/100)*100},toRange=n=>Math.round(1000*Math.log(n/HOME)/Math.log(MOST/HOME));
function setPeople(n,now=false,persist=true){if(persist)userResizedMonastery=true;n=populate(n,now,persist);chorus=souls.reduce((count,c)=>count+Number(c.there&&c.s.act==='office'),0);if(document.activeElement!==headN)headN.value=n;if(document.activeElement!==headR)headR.value=toRange(n);headR.setAttribute('aria-valuetext',n);shown='';if(!rate)paint(0);return n}
headN.max=MOST;
headR.oninput=()=>{userResizedMonastery=true;headN.value=ofRange(+headR.value);setPeople(headN.value)};
headN.oninput=()=>{if(+headN.value>=HOME){userResizedMonastery=true;headR.value=toRange(setPeople(headN.value))}};
headN.onchange=()=>{userResizedMonastery=true;headN.value=setPeople(headN.value);headR.value=toRange(+headN.value)};
headN.onkeydown=e=>{if(e.key==='Enter')headN.blur()};
let lastRate=1;function pause(){if(rate)lastRate=rate;rate=rate?0:lastRate;paint(0)}$('#toggle').onclick=pause;
$('#clockMenu').addEventListener('click',e=>{if(e.target.closest('button'))menu(false)});

const drawer = createDrawer({
  getState: () => engineState,
  isConnected: () => engineConnected,
  onFocusAgent: (agentId) => {
    const rid = residentForAgent(agentId, 12 + souls.length)
    choose(rid, agentId)
  },
})

for (const [id, page] of [
  ["menuSource", "source"],
  ["menuSettings", "settings"],
  ["menuArchive", "archive"],
  ["menuCredits", "credits"],
]) {
  $(`#${id}`).onclick = () => {
    menu(false)
    drawer.open(page)
  }
}

const readPrayers = createPrayerView({
  T,
  $,
  cam,
  getState: () => engineState,
  isConnected: () => engineConnected,
  getLang: () => currentLang,
  setLang: (value, pushToEngine) => {
    currentLang = value
    if (pushToEngine && engineConnected && engineState && engineState.settings.language !== value) {
      api.settings({ language: value }).catch((e) => {
        engineProblem = e.message
        renderEngineUi()
      })
    }
  },
  drawer,
  closeClockMenu: () => menu(false),
  getEnv: () => ({ view, courts, river, APEX, isOffice: k5(), bellT, t, rate, follow, followAgent, cast, souls }),
  choose,
  who,
  nameOf,
})

function renderEngineUi() {
  const prayBtn = $("#pray")
  const prayLabel = $("#prayLabel")
  const notice = $("#notice")
  prayBtn.disabled = engineBusy || !engineConnected || !engineState
  for (const id of ["menuSource", "menuSettings", "menuArchive", "menuCredits"]) {
    $(`#${id}`).disabled = !engineState
  }
  const status = engineState?.status
  const fault = engineConnected && status && ["retrying", "blocked", "exhausted"].includes(status.kind)
  const msg = engineProblem || engineOffline || (fault ? `${status.message || status.kind}${status.until ? ` / Resumes ${date(status.until)}` : ""}` : "")
  notice.hidden = !msg
  if (notice.textContent !== msg) notice.textContent = msg
  if (!engineState) {
    prayLabel.textContent = "Connect"
    return
  }
  const running = engineState.settings.praying
  prayBtn.setAttribute("aria-pressed", String(running))
  prayBtn.setAttribute("aria-label", running ? "Pause prayers" : "Start prayers")
  prayBtn.title = running ? "Pause prayers (stops AI requests)" : "Start prayers"
  prayLabel.textContent = running ? "Pause prayers" : "Start prayers"
  $("#menuSource").textContent = engineState.simulation ? "Connect real AI" : "Who prays"
  shown = ""
  words()
  readPrayers.refreshBook()
  drawer.refresh()
  if (!rate) paint(0)
}

$("#pray").onclick = async () => {
  if (engineBusy || !engineConnected || !engineState) return
  engineBusy = true
  engineProblem = ""
  renderEngineUi()
  try {
    await api.settings({ praying: !engineState.settings.praying })
  } catch (e) {
    engineProblem = e.message
  } finally {
    engineBusy = false
    renderEngineUi()
  }
}

function target(e,open){let j=distant?-1:hit(e);if(j<0&&courts){aim(e);const[k,d]=soulHit(e);j=k}const n=panelHit(e),place=siteHit(e);
 if(j>=0){if(open)choose(j===follow?-1:j);return j===follow?'Back':nameOf(j)}
 if(open&&readPrayers.pick(e))return 'Prayer';
 if(n>=0){if(open)showImage(n);return 'View icon'}
 if(place==='Bell'){if(open){if(!k5()){$('#bell').click();if(follow>=0)go('Monastery')}else go('Chapel')}return k5()?'Chapel':'Ring the bell'}
 if(follow>=0){if(open)go(view);return ''}
 if(place&&view!==place){if(open)go(place);return place.startsWith('court')?courtSay(+place.slice(5)):place}
 if(!place&&view!=='Monastery'&&open)go('Monastery');return ''}
canvas.onpointerdown=e=>{hint('');if(!$('#clockMenu').hidden){menu(false);return}drag=[e.clientX,e.clientY,theta,el];moved=false;canvas.setPointerCapture(e.pointerId)};
canvas.onpointerleave=()=>hint('');canvas.onpointermove=e=>{if(!drag){if(e.pointerType==='touch')return;const name=target(e,false);canvas.style.cursor=name?'pointer':'grab';hint(name,e);return}if(Math.hypot(e.clientX-drag[0],e.clientY-drag[1])>4)moved=true;theta=max(-1.15,min(1.15,drag[2]-(e.clientX-drag[0])*.005));el=max(.16,min(1.35,drag[3]+.004*(e.clientY-drag[1])));if(!rate)paint(0)};
canvas.onpointerup=e=>{if(drag&&!moved)target(e,true);drag=null};canvas.onpointercancel=()=>drag=null;
canvas.addEventListener('wheel',e=>{e.preventDefault();const was=zoom,wide=follow<0&&view==='Monastery'&&courts;zoom=max(wide?17/FIT.d:.45,min(wide?1.15:1.5,zoom*Math.exp(e.deltaY*.0009)));
 if(wide){aim(e);const o=ray.ray,k=(dest.y-o.origin.y)/o.direction.y;if(k>0&&zoom<was){const f=1-zoom/was;pan.x+=(o.origin.x+o.direction.x*k-dest.x)*f;pan.z+=(o.origin.z+o.direction.z*k-dest.z)*f;pan.y=(1-zoom)*(heightAt(FIT.x+pan.x,FIT.z+pan.z)-FIT.y)}else if(zoom>was)pan.multiplyScalar(max(0,(1-zoom)/max(.001,1-was)))}if(!rate)paint(0)},{passive:false});
onresize=resize;onkeydown=e=>{if(closeup.open||drawer.isOpen)return;if(e.key==='Escape'){if(readPrayers.release())return;if(!$('#clockMenu').hidden){menu(false);$('#clock').focus()}else go(follow>=0?view:'Monastery')}if(e.code==='Space'&&e.target===document.body){e.preventDefault();pause()}};

function run(dt){let left=dt*rate;if(souls.length)for(let l=left;l>1e-4;l-=.1)chorus=people2(min(.1,l));else chorus=0;while(left>1e-4){const h=min(.05,left);t+=h;advance(h);drift(h);age(h);left-=h}}
const heightAt=(x,z)=>{let b=1e9,y=0;for(let i=0;i<courts;i++){const p=plots[i],d=Math.hypot(p.x-x,p.z-z);if(d<b){b=d;y=p.y}}return Math.hypot(x,z)<18?0:y};
let frames=0;function tick(now){requestAnimationFrame(tick);if(document.hidden||now-then<30)return;const dt=min(.1,(now-then)/1000);if(rate)keepPace(min(200,now-then));then=now;grow(dt);if(rate){run(dt);paint(dt);frames++}else if(growing||abs(r-(follow>=0?r:FIT.d*zoom))>.5&&view==='Monastery'||abs(theta-A)+abs(el-EL)+center.distanceTo(dest)>.002)paint(dt)}

{let b=0;while(DAY[b+1][0]<=clock)b++;block=b;place();age(0,true)}
mark();
const hashAgents = new URLSearchParams(location.hash.slice(1)).get("agents")
let savedAgents = null
try { savedAgents = localStorage.getItem(PKEY) } catch {}
userResizedMonastery = !!(hashAgents || savedAgents)
setPeople(+(hashAgents || savedAgents || HOME_AGENTS), true, false)
resize()

connect(
  (next) => {
    const prevLang = engineState?.settings?.language
    engineState = next
    engineConnected = true
    engineOffline = ""
    if (!langSynced || next.settings.language !== prevLang) {
      langSynced = true
      currentLang = next.settings.language
      readPrayers.syncLanguage()
    }
    const engineCount = next.agents.length
    if (lastEngineAgents === null) {
      lastEngineAgents = engineCount
      if (!userResizedMonastery && engineCount > HOME_AGENTS) {
        setPeople(engineCount, true, false)
      }
    } else if (engineCount !== lastEngineAgents) {
      lastEngineAgents = engineCount
      if (!userResizedMonastery) {
        setPeople(Math.max(HOME_AGENTS, engineCount), false, false)
      }
    }
    renderEngineUi()
  },
  (ok, reason = "") => {
    engineOffline = reason
    if (!ok) {
      engineConnected = false
      renderEngineUi()
    }
  }
)

finishSignIn().catch((e) => {
  engineProblem = e.message
  renderEngineUi()
})

// Test/inspection hook for automated soak and visual checks.
window.__ORANS_MONASTERY__ = {
  cam,
  R,
  S,
  cast,
  souls,
  plots,
  rooms,
  rows,
  waxen,
  place12,
  made,
  wx,
  setPeople,
  go,
  choose,
  who,
  hour,
  weather,
  get courts() { return courts },
  get chorus() { return chorus },
  get hails() { return hails },
  get day() { return day },
  setDay(d) { day = d; clock = 45; block = 1; age(0, true); if (souls.length) { dayWas = -1; people2(0.05) } paint(0) },
  rate(v) { rate = v; paint(0) },
  sim0(n) { if (souls.length) for (let l = n; l > 1e-4; l -= 0.1) chorus = people2(min(0.1, l)); for (let l = n; l > 1e-4; l -= 0.05) { const h = min(0.05, l); t += h; advance(h); age(h) } },
  sim(n) { for (let i = 0; i < n / 0.05; i++) { t += 0.05; if (souls.length) chorus = people2(0.05); advance(0.05); drift(0.05); age(0.05); flicker(0.05) } rigs.forEach((q) => (q.k = 1)); paint(0); paint(0) },
  snap() { paint(0) },
  info: () => ({ clock, k: DAY[block][1], together, calls: R.info.render.calls, tri: R.info.render.triangles, frames, weather: weather(), state: engineState ? { source: engineState.source, praying: engineState.settings.praying, agents: engineState.agents.length, recent: engineState.recent.length, total: engineState.total } : null }),
  ringBell() { $("#bell").click() },
}

framesReady.then(() => {
  paint(0)
  document.body.dataset.ready = "yes"
  requestAnimationFrame(tick)
})
