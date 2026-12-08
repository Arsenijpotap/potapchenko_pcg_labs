import {EPS, add, sub, scale, cross, norm} from "./math.js";

function edgeKey(a, b) {
  return a < b ? a + ":" + b : b + ":" + a;
}

function indexedMesh(vertices, triangles, wireEdges) {
  const edges = new Map(), neighbors = vertices.map(() => []);
  for (const [a,b,c] of triangles) {
    for (const [i,j] of [[a,b], [b,c], [c,a]]) {
      const key = edgeKey(i,j);
      const edge = edges.get(key) ?? {pair: [i,j], count: 0, balance: 0};
      edge.count++;
      edge.balance += i < j ? 1 : -1;
      edges.set(key, edge);
    }
  }
  for (const {pair:[a,b]} of edges.values()) {
    neighbors[a].push(b);
    neighbors[b].push(a);
  }
  const visited = new Set([0]), stack = [0];
  while (stack.length) {
    for (const index of neighbors[stack.pop()]) {
      if (!visited.has(index)) {
        visited.add(index);
        stack.push(index);
      }
    }
  }
  const chi = vertices.length - edges.size + triangles.length;
  const closed = [...edges.values()].every(edge => edge.count === 2 && edge.balance === 0);
  return {
    vertices, triangles, edges: [...edges.values()].map(edge => edge.pair), wireEdges,
    chi, closed, connected: visited.size === vertices.length
  };
}

function cross2(a, b) {
  return a[0] * b[1] - a[1] * b[0];
}

function ears(points) {
  const active = points.map((_, i) => i), result = [];
  while (active.length > 3) {
    let removed = false;
    for (let i = 0; i < active.length; i++) {
      const a = active[(i + active.length - 1) % active.length];
      const b = active[i], c = active[(i + 1) % active.length];
      const orientation = (i, j, p) => cross2(sub(points[j], points[i]), sub(p, points[i]));
      if (orientation(a, b, points[c]) <= EPS) continue;
      const containsVertex = active.some(j => j !== a && j !== b && j !== c &&
        orientation(a,b,points[j]) >= -EPS && orientation(b,c,points[j]) >= -EPS &&
        orientation(c,a,points[j]) >= -EPS);
      if (containsVertex) continue;
      result.push([a,b,c]);
      active.splice(i, 1);
      removed = true;
      break;
    }
    if (!removed) throw new Error("Контур невозможно триангулировать.");
  }
  return result.concat([active]);
}

function letter() {
  const points = [[-58,-64],[-25,-64],[-25,35],[25,35],[25,-64],[58,-64],[58,64],[-58,64]];
  const n = points.length, vertices = [0,34].flatMap(z => points.map(p => [...p,z,1]));
  const triangles = [], wire = [];
  for (const [a,b,c] of ears(points)) {
    triangles.push([c,b,a], [a+n,b+n,c+n]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    triangles.push([i,j,j+n], [i,j+n,i+n]);
    wire.push([i,j], [i+n,j+n], [i,i+n]);
  }
  return indexedMesh(vertices, triangles, wire);
}

function measurements(mesh, world) {
  const mean = scale(world.reduce((sum, point) => add(sum, point), [0,0,0]), 1/world.length);
  const area = mesh.triangles.reduce((sum, [i,j,k]) => sum +
    norm(cross(sub(world[j],world[i]),sub(world[k],world[i]))) / 2, 0);
  return {mean,area};
}

export {letter, measurements};
