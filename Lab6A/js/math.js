const EPS = 1e-9;
const radians = degrees => degrees * Math.PI / 180;
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const scale = (v, s) => v.map(x => x * s);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const norm = v => Math.hypot(...v);
const unit = v => scale(v, 1 / norm(v));
const mix = (a, b, t) => a.map((v, i) => v + t * (b[i] - v));
const identity = () => [[1,0,0,0], [0,1,0,0], [0,0,1,0], [0,0,0,1]];
const transform = (m, v) => m.map(row => dot(row, v));
const multiply = (a, b) => {
  const columns = b[0].map((_, i) => b.map(row => row[i]));
  return a.map(row => columns.map(column => dot(row, column)));
};

function translation([x, y, z]) {
  return [[1,0,0,x], [0,1,0,y], [0,0,1,z], [0,0,0,1]];
}
function scaling([x, y, z]) {
  return [[x,0,0,0], [0,y,0,0], [0,0,z,0], [0,0,0,1]];
}
function rotation([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    [c+x*x*t, x*y*t-z*s, x*z*t+y*s, 0],
    [y*x*t+z*s, c+y*y*t, y*z*t-x*s, 0],
    [z*x*t-y*s, z*y*t+x*s, c+z*z*t, 0],
    [0,0,0,1]
  ];
}
function axisRotation(p1, p2, angle) {
  const direction = sub(p2, p1);
  if (norm(direction) <= EPS) throw new Error("Укажите две различные точки оси.");
  return multiply(translation(p1), multiply(rotation(unit(direction), angle), translation(scale(p1, -1))));
}
function determinant(m) {
  return dot(m[0].slice(0, 3), cross(m[1].slice(0, 3), m[2].slice(0, 3)));
}
function lookAt(eye, target, up) {
  const back = unit(sub(eye, target));
  const right = unit(cross(up, back));
  const top = cross(back, right);
  return [right, top, back].map(v => [...v, -dot(v, eye)]).concat([[0,0,0,1]]);
}
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return [[f/aspect,0,0,0], [0,f,0,0], [0,0,(far+near)/(near-far),2*far*near/(near-far)], [0,0,-1,0]];
}

export {EPS, radians, add, sub, scale, dot, cross, norm, unit, mix, identity, transform, multiply, translation, scaling, rotation, axisRotation, determinant, lookAt, perspective};
