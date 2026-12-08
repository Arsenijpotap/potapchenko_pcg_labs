import {letter, measurements} from "./js/geometry.js";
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
const base=letter();
const basic=verifyMesh(base,2);
assert.deepEqual([base.vertices.length,base.edges.length,base.triangles.length],[16,42,28]);
near(basic.area,2*(116*128-50*99)+34*(2*116+2*128+2*99));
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
console.log("OK. Каркас, преобразования, проекция и растеризация.");
