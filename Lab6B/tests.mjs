import {flange, measurements} from "./js/geometry.js";
import {EPS, add, sub, cross, dot, norm, identity, transform, multiply, translation, scaling, axisRotation, perspective} from "./js/math.js";
import {screen, clipLine, rasterize} from "./js/rasterizer.js";

import assert from 'node:assert/strict';
const near = (a,b,tol=1e-7) => assert(Math.abs(a-b) <= tol*Math.max(1,Math.abs(a),Math.abs(b)), a+" ≠ "+b);
const vr = (a,b) => a.forEach((v,i)=>near(v,b[i]));
function verifyMesh(mesh, chi) {
  assert(mesh.closed && mesh.connected);
  assert.equal(mesh.chi,chi);
  const local = mesh.vertices.map(p=>p.slice(0,3));
  assert.equal(new Set(mesh.vertices.map(p=>p.join(','))).size,local.length);
  let volume=0;
  for(const [a,b,c] of mesh.triangles){
    const u=sub(local[b],local[a]), v=sub(local[c],local[a]);
    assert(norm(cross(u,v))>EPS);
    volume+=dot(local[a],cross(local[b],local[c]))/6;
  }
  assert(volume>0);
  return measurements(mesh,local);
}
const params=[];
for(const s of [-2147483648,2147483647,...Array.from({length:1000},(_,i)=>i-500)]) {
  const mesh=flange(s,4);
  const {K,N,M,Rin,hole,H,twist,taper}=mesh.parameters;
  assert(N>=5 && N<=8 && M>=3 && M<=6);
  assert(Rin>=55 && Rin<=75 && hole<0.6*Rin && hole < Rin*Math.cos(Math.PI/(2*N)));
  assert(H>=40 && H<=80 && twist>=15 && twist<=45 && taper>=0.75 && taper<=0.95);
  assert.equal(mesh.vertices.length,10*K);
  assert.equal(mesh.triangles.length,20*K);
  assert.equal(mesh.edges.length,30*K);
  for (let layer = 0; layer <= 4; layer++) {
    const radius = hole*(1+(taper-1)*layer/4);
    const inner = mesh.vertices.slice((2*layer+1)*K,(2*layer+2)*K);
    const corners = inner.filter(([x,y])=>Math.abs(Math.hypot(x,y)-radius)<EPS);
    assert.equal(corners.length,M);
    const [sumX,sumY] = corners.reduce(([x,y],v)=>[x+v[0],y+v[1]],[0,0]);
    vr([sumX/M,sumY/M],[0,0]);
  }
  verifyMesh(mesh,0);
}
assert.deepEqual(flange(6,8),flange(6,8));
for(const [seed,layers] of [[6,8],[7,8],[6,64]]) {
  const obj=flange(seed,layers), m=verifyMesh(obj,0);
  params.push({...obj.parameters,...m,V:obj.vertices.length,E:obj.edges.length,F:obj.triangles.length});
  const p=obj.parameters, capArea=p.N*p.Rout*p.Rin*Math.sin(Math.PI/p.N) -
    p.M*p.hole*p.hole*Math.sin(2*Math.PI/p.M)/2;
  for(const [z,area,sign] of [[0,capArea,-1],[p.H,capArea*p.taper*p.taper,1]]) {
    let measured=0;
    for(const tri of obj.triangles){
      const [a,b,c]=tri.map(i=>obj.vertices[i].slice(0,3));
      if(tri.every(i=>obj.vertices[i][2]===z)){
        const n=cross(sub(b,a),sub(c,a)); assert(n[2]*sign>0); measured+=norm(n)/2;
      }
    }
    near(measured,area);
  }
  const mirrored=obj.vertices.map(v=>transform(scaling([-1,1,1]),v).slice(0,3));
  near(measurements(obj,mirrored).area,m.area);
  vr(measurements(obj,mirrored).mean,[-m.mean[0],...m.mean.slice(1)]);
}
const t=translation([10,0,0]), s=scaling([2,1,1]), vertex=[1,2,3,1];
vr(transform(multiply(s,t),vertex),[22,2,3,1]);
vr(transform(multiply(t,s),vertex),[12,2,3,1]);
const p1=[1,0,0], p2=[1,0,2], m=axisRotation(p1,p2,Math.PI/2);
vr(transform(m,[...p1,1]),[...p1,1]);
vr(transform(m,[...p2,1]),[...p2,1]);
vr(transform(m,[2,0,0,1]),[1,1,0,1]);
assert.throws(()=>axisRotation(p1,p1,0));
const p=perspective(Math.PI/2,1,1,10);
vr(screen(transform(p,[1,0,-2,1]),100,100).slice(0,2),[75,50]);
vr(screen(transform(p,[1,0,-4,1]),100,100).slice(0,2),[62.5,50]);
assert(clipLine([-2,0,0,1],[0,0,0,1]));
assert.equal(clipLine([-3,0,0,1],[-2,0,0,1]),null);
const frame=()=>({width:4,height:4,depth:new Float32Array(16).fill(Infinity),pixels:new Uint8ClampedArray(64)});
for(const order of [[0.5,-0.5],[-0.5,0.5]]) {
  const f=frame();
  for(const z of order) rasterize([0,0,z],[4,0,z],[0,4,z],[z<0?255:0,0,0],f);
  assert.equal(f.pixels[0],255);
  assert.equal(f.depth[0],-0.5);
}
console.log("OK. 1 002 значения Seed, топология, торцы, преобразования и Z-буфер.");
