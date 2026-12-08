import {EPS, dot, mix} from "./math.js";

const clipPlanes = [
  [1,0,0,1], [-1,0,0,1], [0,1,0,1], [0,-1,0,1], [0,0,1,1], [0,0,-1,1]
];

function clipPolygon(vertices) {
  for (const plane of clipPlanes) {
    const next = [];
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i], b = vertices[(i+1) % vertices.length];
      const da = dot(plane,a), db = dot(plane,b);
      if (da >= 0) next.push(a);
      if ((da >= 0) !== (db >= 0)) next.push(mix(a,b,da/(da-db)));
    }
    vertices = next;
    if (!vertices.length) break;
  }
  return vertices;
}
function clipLine(a, b) {
  let start = 0, end = 1;
  for (const plane of clipPlanes) {
    const da = dot(plane,a), db = dot(plane,b);
    if (da < 0 && db < 0) return null;
    if (da < 0) start = Math.max(start, da/(da-db));
    if (db < 0) end = Math.min(end, da/(da-db));
    if (start > end) return null;
  }
  return [mix(a,b,start),mix(a,b,end)];
}
function screen([x,y,z,w], width, height) {
  return [(1+x/w)*width/2, (1-y/w)*height/2, z/w];
}
function orient(a,b,c) {
  return (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
}

function rasterize(a,b,c,color,frame,sample = null,intensity = 1) {
  let area = orient(a,b,c);
  if (Math.abs(area) <= EPS) return;
  if (area < 0) {
    [b,c] = [c,b];
    area = -area;
  }
  const {width,height,depth,pixels} = frame;
  const left = Math.max(0, Math.ceil(Math.min(a[0],b[0],c[0])-0.5));
  const right = Math.min(width-1, Math.floor(Math.max(a[0],b[0],c[0])-0.5));
  const top = Math.max(0, Math.ceil(Math.min(a[1],b[1],c[1])-0.5));
  const bottom = Math.min(height-1, Math.floor(Math.max(a[1],b[1],c[1])-0.5));
  const start = [left+0.5,top+0.5];
  const row = [orient(b,c,start),orient(c,a,start),orient(a,b,start)];
  const dx = [b[1]-c[1],c[1]-a[1],a[1]-b[1]];
  const dy = [c[0]-b[0],a[0]-c[0],b[0]-a[0]];
  for (let y = top; y <= bottom; y++) {
    let [u,v,w] = row;
    for (let x = left; x <= right; x++) {
      if (u >= -EPS && v >= -EPS && w >= -EPS) {
        const z = (u*a[2]+v*b[2]+w*c[2])/area;
        const index = y*width+x;
        if (z < depth[index]) {
          depth[index] = z;
          const i = 4*index;
          let pixelColor = color;
          if (sample) {
            // Correct the interpolated model coordinates for perspective.
            const invW = u*a[3]+v*b[3]+w*c[3];
            const textureU = (u*a[4]+v*b[4]+w*c[4])/invW;
            const textureV = (u*a[5]+v*b[5]+w*c[5])/invW;
            pixelColor = sample(textureU,textureV);
          }
          const brightness = sample ? intensity : 1;
          pixels[i] = pixelColor[0]*brightness;
          pixels[i+1] = pixelColor[1]*brightness;
          pixels[i+2] = pixelColor[2]*brightness;
          pixels[i+3] = 255;
        }
      }
      u += dx[0];
      v += dx[1];
      w += dx[2];
    }
    row[0] += dy[0];
    row[1] += dy[1];
    row[2] += dy[2];
  }
}

export {clipPlanes, clipPolygon, clipLine, screen, rasterize};
