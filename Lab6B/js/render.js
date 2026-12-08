import {sampleTexture} from "./texture.js";
import {EPS, radians, add, sub, scale, dot, cross, norm, unit, mix, transform, multiply, lookAt, perspective} from "./math.js";
import {clipPlanes, clipPolygon, clipLine, screen, rasterize} from "./rasterizer.js";

function resizeCanvas(canvas, maximum = 960) {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5, maximum/Math.max(box.width, box.height, 1));
  const width = Math.max(1,Math.round(box.width*ratio));
  const height = Math.max(1,Math.round(box.height*ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  return canvas.getContext("2d");
}
function line(ctx,a,b,color,width=1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a[0],a[1]);
  ctx.lineTo(b[0],b[1]);
  ctx.stroke();
}
function gridStep(value) {
  const decade = 10 ** Math.floor(Math.log10(value));
  const multiple = value/decade;
  return (multiple < 1.5 ? 1 : multiple < 3.5 ? 2 : multiple < 7.5 ? 5 : 10)*decade;
}
function bounds(points) {
  const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
  for (const point of points) {
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i],point[i]);
      hi[i] = Math.max(hi[i],point[i]);
    }
  }
  return {lo,hi,span:sub(hi,lo),center:mix(lo,hi,0.5)};
}
const axisColors = ["#f69b91","#9cdb9c","#9bbafe"];

function drawOrtho(canvas, axes, vertices, mesh, box, showTriangles) {
  const ctx = resizeCanvas(canvas), {width,height} = canvas;
  ctx.clearRect(0,0,width,height);
  const [a,b] = axes;
  const ratio = Math.min(width/Math.max(box.span[a],1),height/Math.max(box.span[b],1))*0.73;
  const project = p => [width/2+(p[a]-box.center[a])*ratio,height/2-(p[b]-box.center[b])*ratio];
  const [x0,y0] = project([0,0,0]);
  const step = gridStep(40/ratio), stride = step*ratio;
  for (let x = ((x0%stride)+stride)%stride; x < width; x += stride) line(ctx,[x,0],[x,height],"#252e3d");
  for (let y = ((y0%stride)+stride)%stride; y < height; y += stride) line(ctx,[0,y],[width,y],"#252e3d");
  if (y0 >= 0 && y0 <= height) line(ctx,[0,y0],[width,y0],axisColors[a]);
  if (x0 >= 0 && x0 <= width) line(ctx,[x0,0],[x0,height],axisColors[b]);
  const scaleBarY = height-22;
  line(ctx,[12,scaleBarY],[12+stride,scaleBarY],"#a4b4c8");
  line(ctx,[12,scaleBarY-3],[12,scaleBarY+3],"#a4b4c8");
  line(ctx,[12+stride,scaleBarY-3],[12+stride,scaleBarY+3],"#a4b4c8");
  ctx.font = "11px \"Trebuchet MS\", \"DejaVu Sans\", sans-serif";
  ctx.fillStyle = "#aebcd0";
  ctx.fillText("Шаг сетки " + Number(step.toPrecision(3)),12,height-6);
  ctx.fillStyle = axisColors[a];
  ctx.fillText("xyz"[a],width-18,Math.max(14,Math.min(height-26,y0-6)));
  ctx.fillStyle = axisColors[b];
  ctx.fillText("xyz"[b],Math.max(8,Math.min(width-18,x0+6)),15);
  const projected = vertices.map(project);
  for (const [i,j] of showTriangles ? mesh.edges : mesh.wireEdges) {
    line(ctx,projected[i],projected[j],"#80d9cb",1.3);
  }
  if (x0 < 0 || x0 > width || y0 < 0 || y0 > height) {
    ctx.fillStyle = "#aebcd0";
    ctx.textAlign = "right";
    ctx.fillText("Ноль вне вида",width-12,height-6);
    ctx.textAlign = "left";
  }
}

function drawPerspective(canvas, world, mesh, box, state) {
  const ctx = resizeCanvas(canvas), {width,height} = canvas;
  const {yaw,pitch,zoom,showAxis,p1,p2,light,mode,cull,mirrored,textured} = state;
  const radius = Math.max(1,norm(box.span)/2);
  const distance = radius*3.35*zoom*Math.max(1,height/width);
  const eye = add(box.center,scale([Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)],distance));
  const view = lookAt(eye,box.center,[0,1,0]);
  const P = perspective(radians(44),width/height,Math.max(0.01,radius*0.035),distance+radius*8);
  const pv = multiply(P,view);
  const clip = point => transform(pv,[...point,1]);
  const project = v => screen(v,width,height);
  const vertices = world.map(clip);
  const stats = {drawn:0,culled:0};
  if (mode === "solid") {
    const image = ctx.createImageData(width,height);
    const depth = new Float32Array(width*height).fill(Infinity);
    const frame = {width,height,depth,pixels:image.data};
    const surfaceVertices = textured ? vertices.map((point,i) => {
      const [x,y,z] = mesh.vertices[i];
      return [...point,x+0.61*z,y+0.78*z];
    }) : vertices;
    const projectSurface = textured ? point => {
      const invW = 1/point[3];
      return [...project(point),invW,point[4]*invW,point[5]*invW];
    } : project;
    for (const [i,j,k] of mesh.triangles) {
      const a = world[i], b = world[j], c = world[k];
      const raw = cross(sub(b,a),sub(c,a));
      const length = norm(raw);
      if (length <= EPS) continue;
      const normal = scale(raw,(mirrored ? -1 : 1)/length);
      const center = scale(add(add(a,b),c),1/3);
      if (cull && dot(normal,sub(eye,center)) <= 0) {
        stats.culled++;
        continue;
      }
      const towardLight = sub(light,center);
      const lightDirection = norm(towardLight) > EPS ? unit(towardLight) : [0,0,0];
      const diffuse = Math.max(0,dot(normal,lightDirection));
      const intensity = 0.29+0.71*diffuse;
      const color = [99,220,198].map(channel => Math.round(channel*intensity));
      let textureIntensity = intensity;
      if (textured) {
        const halfDirection = add(lightDirection,unit(sub(eye,center)));
        const glint = diffuse > 0 && norm(halfDirection) > EPS
          ? Math.pow(Math.max(0,dot(normal,unit(halfDirection))),18) : 0;
        textureIntensity = 0.39+0.58*diffuse+0.46*glint;
      }
      const polygon = clipPolygon([surfaceVertices[i],surfaceVertices[j],surfaceVertices[k]]).map(projectSurface);
      if (polygon.length < 3) continue;
      stats.drawn++;
      for (let p = 1; p < polygon.length-1; p++) {
        rasterize(polygon[0],polygon[p],polygon[p+1],color,frame,textured ? sampleTexture : null,textureIntensity);
      }
    }
    ctx.putImageData(image,0,0);
  } else {
    ctx.clearRect(0,0,width,height);
    const edges = mode === "triangles" ? mesh.edges : mesh.wireEdges;
    for (const [a,b] of edges) {
      const ends = clipLine(vertices[a],vertices[b]);
      if (ends) line(ctx,...ends.map(project),"#80d9cb",1.25);
    }
  }

  const drawWorldLine = (a,b,color,width=1) => {
    const ends = clipLine(clip(a),clip(b));
    if (ends) line(ctx,...ends.map(project),color,width);
  };
  ctx.font = "13px \"Trebuchet MS\", \"DejaVu Sans\", sans-serif";
  for (let i = 0; i < 3; i++) {
    const end = [0,0,0];
    end[i] = radius*1.35;
    drawWorldLine([0,0,0],end,axisColors[i],1.3);
    const projected = clip(end);
    if (clipPlanes.every(plane => dot(plane,projected) >= 0)) {
      const [x,y] = project(projected);
      ctx.fillStyle = axisColors[i];
      ctx.fillText("xyz"[i],x+5,y-4);
    }
  }
  if (showAxis && norm(sub(p2,p1)) > EPS) {
    const axis = unit(sub(p2,p1));
    const nearest = add(p1,scale(axis,dot(sub(box.center,p1),axis)));
    ctx.setLineDash([6,5]);
    drawWorldLine(sub(nearest,scale(axis,4*radius)),add(nearest,scale(axis,4*radius)),"#ffc778",1.5);
    ctx.setLineDash([]);
    for (const [index,p] of [p1,p2].entries()) {
      const projected = clip(p);
      if (clipPlanes.every(plane => dot(plane,projected) >= 0)) {
        const [x,y] = project(projected);
        ctx.fillStyle = "#ffd598";
        ctx.beginPath();
        ctx.arc(x,y,3,0,2*Math.PI);
        ctx.fill();
        ctx.fillText("P"+(index+1),x+6,y-5);
      }
    }
  }
  return stats;
}

export {bounds, drawOrtho, drawPerspective};
