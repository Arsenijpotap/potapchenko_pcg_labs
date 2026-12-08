import { EPS, radians, add, sub, scale, cross, norm } from "./math.js";

function edgeKey(a, b) {
	return a < b ? a + ":" + b : b + ":" + a;
}

function indexedMesh(vertices, triangles, wireEdges, parameters = null) {
	const edges = new Map(),
		neighbors = vertices.map(() => []);
	for (const [a, b, c] of triangles) {
		for (const [i, j] of [
			[a, b],
			[b, c],
			[c, a],
		]) {
			const key = edgeKey(i, j);
			const edge = edges.get(key) ?? { pair: [i, j], count: 0, balance: 0 };
			edge.count++;
			edge.balance += i < j ? 1 : -1;
			edges.set(key, edge);
		}
	}
	for (const {
		pair: [a, b],
	} of edges.values()) {
		neighbors[a].push(b);
		neighbors[b].push(a);
	}
	const visited = new Set([0]),
		stack = [0];
	while (stack.length) {
		for (const index of neighbors[stack.pop()]) {
			if (!visited.has(index)) {
				visited.add(index);
				stack.push(index);
			}
		}
	}
	const chi = vertices.length - edges.size + triangles.length;
	const closed = [...edges.values()].every((edge) => edge.count === 2 && edge.balance === 0);
	return {
		vertices,
		triangles,
		edges: [...edges.values()].map((edge) => edge.pair),
		wireEdges,
		parameters,
		chi,
		closed,
		connected: visited.size === vertices.length,
	};
}

function cross2(a, b) {
	return a[0] * b[1] - a[1] * b[0];
}

function seededRandom(seed) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let value = Math.imul(state ^ (state >>> 15), state | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

function rayHit(direction, polygon) {
	let closest = Infinity;
	for (let i = 0; i < polygon.length; i++) {
		const a = polygon[i],
			edge = sub(polygon[(i + 1) % polygon.length], a);
		const denominator = cross2(direction, edge);
		if (Math.abs(denominator) < EPS) continue;
		const alongRay = cross2(a, edge) / denominator;
		const alongEdge = cross2(a, direction) / denominator;
		if (alongRay > 0 && alongEdge >= -EPS && alongEdge <= 1 + EPS) {
			closest = Math.min(closest, alongRay);
		}
	}
	if (!Number.isFinite(closest)) throw new Error("Луч не пересёк контур.");
	return scale(direction, closest);
}

function flange(seed, layers) {
	const random = seededRandom(seed);
	const range = (a, b) => a + random() * (b - a);
	const N = Math.floor(range(5, 9)),
		M = Math.floor(range(3, 7));
	const Rout = 100,
		Rin = range(55, 75),
		hole = range(0.28, 0.54) * Rin;
	const H = range(40, 80),
		twist = range(15, 45),
		taper = range(0.75, 0.95);
	const phase = range(0, 2 * Math.PI);
	const polar = (phi) => [Math.cos(phi), Math.sin(phi)];
	const outer = Array.from({ length: 2 * N }, (_, i) => scale(polar((i * Math.PI) / N), i % 2 ? Rin : Rout));
	const inner = Array.from({ length: M }, (_, i) => scale(polar(phase + (i * 2 * Math.PI) / M), hole));

	const angles = outer
		.concat(inner)
		.map(([x, y]) => {
			return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
		})
		.sort((a, b) => a - b)
		.filter((value, i, array) => i === 0 || value - array[i - 1] > EPS);
	if (angles[0] + 2 * Math.PI - angles.at(-1) <= EPS) angles.pop();
	const rays = angles.map(polar);
	const capRings = [outer, inner].flatMap((poly) => rays.map((ray) => rayHit(ray, poly)));
	const K = rays.length,
		ringSize = 2 * K,
		vertices = [],
		triangles = [],
		wire = [];
	for (let layer = 0; layer <= layers; layer++) {
		const progress = layer / layers;
		const factor = 1 + (taper - 1) * progress,
			angle = radians(twist) * progress;
		const c = Math.cos(angle),
			s = Math.sin(angle);
		for (const [x, y] of capRings) {
			vertices.push([factor * (c * x - s * y), factor * (s * x + c * y), H * progress, 1]);
		}
	}
	for (let i = 0; i < K; i++) {
		const j = (i + 1) % K;
		const top = layers * ringSize;
		triangles.push([i, j + K, j], [i, i + K, j + K]);
		triangles.push([top + i, top + j, top + j + K], [top + i, top + j + K, top + i + K]);
		wire.push([i, j], [i + K, j + K], [top + i, top + j], [top + i + K, top + j + K]);
		for (let layer = 0; layer < layers; layer++) {
			const front = layer * ringSize,
				back = front + ringSize;
			triangles.push([front + i, front + j, back + j], [front + i, back + j, back + i]);
			triangles.push([front + i + K, back + j + K, front + j + K], [front + i + K, back + i + K, back + j + K]);
			wire.push([front + i, back + i], [front + i + K, back + i + K]);
		}
	}
	return indexedMesh(vertices, triangles, wire, { seed, N, M, Rout, Rin, hole, H, twist, taper, K, layers });
}

function measurements(mesh, world) {
	const mean = scale(
		world.reduce((sum, point) => add(sum, point), [0, 0, 0]),
		1 / world.length,
	);
	const area = mesh.triangles.reduce((sum, [i, j, k]) => sum + norm(cross(sub(world[j], world[i]), sub(world[k], world[i]))) / 2, 0);
	return { mean, area };
}

export { flange, measurements };
