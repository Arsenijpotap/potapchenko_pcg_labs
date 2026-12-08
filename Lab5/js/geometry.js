export const EPS = 1e-7;
export const eq = (a, b) => Math.abs(a - b) <= EPS;
export const inside = (p, r) => p.x >= r.xmin - EPS && p.x <= r.xmax + EPS && p.y >= r.ymin - EPS && p.y <= r.ymax + EPS;
export const rect = (x1, y1, x2, y2) => ({ xmin: Math.min(x1, x2), xmax: Math.max(x1, x2), ymin: Math.min(y1, y2), ymax: Math.max(y1, y2) });
export function outcode(p, r) {
	return (p.x < r.xmin - EPS ? 1 : 0) | (p.x > r.xmax + EPS ? 2 : 0) | (p.y < r.ymin - EPS ? 4 : 0) | (p.y > r.ymax + EPS ? 8 : 0);
}
export function aabb(segment, r) {
	const [a, b] = segment;
	return !(Math.max(a.x, b.x) < r.xmin - EPS || Math.min(a.x, b.x) > r.xmax + EPS || Math.max(a.y, b.y) < r.ymin - EPS || Math.min(a.y, b.y) > r.ymax + EPS);
}
export function maskReject(segment, r) {
	const a = outcode(segment[0], r),
		b = outcode(segment[1], r);
	return (a & b) !== 0;
}
export function cohenSutherland(segment, r) {
	let [a, b] = segment.map((p) => ({ ...p }));
	let mul = 0,
		div = 0;
	for (let i = 0; i < 10; i++) {
		const ca = outcode(a, r),
			cb = outcode(b, r);
		if (!(ca | cb)) return { segment: [a, b], mul, div };
		if (ca & cb) return { segment: null, mul, div };
		const c = ca || cb;
		let p;
		if (c & 8) {
			if (eq(b.y, a.y)) return { segment: null, mul, div };
			p = { x: a.x + ((b.x - a.x) * (r.ymax - a.y)) / (b.y - a.y), y: r.ymax };
			mul++;
			div++;
		} else if (c & 4) {
			if (eq(b.y, a.y)) return { segment: null, mul, div };
			p = { x: a.x + ((b.x - a.x) * (r.ymin - a.y)) / (b.y - a.y), y: r.ymin };
			mul++;
			div++;
		} else if (c & 2) {
			if (eq(b.x, a.x)) return { segment: null, mul, div };
			p = { x: r.xmax, y: a.y + ((b.y - a.y) * (r.xmax - a.x)) / (b.x - a.x) };
			mul++;
			div++;
		} else {
			if (eq(b.x, a.x)) return { segment: null, mul, div };
			p = { x: r.xmin, y: a.y + ((b.y - a.y) * (r.xmin - a.x)) / (b.x - a.x) };
			mul++;
			div++;
		}
		if (c === ca) a = p;
		else b = p;
	}
	return { segment: null, mul, div };
}
export function liangBarsky(segment, r) {
	const [a, b] = segment,
		dx = b.x - a.x,
		dy = b.y - a.y,
		p = [-dx, dx, -dy, dy],
		q = [a.x - r.xmin, r.xmax - a.x, a.y - r.ymin, r.ymax - a.y];
	let u1 = 0,
		u2 = 1,
		mul = 0,
		div = 0;
	for (let i = 0; i < 4; i++) {
		if (Math.abs(p[i]) <= EPS) {
			if (q[i] < -EPS) return { segment: null, mul, div };
			continue;
		}
		const t = q[i] / p[i];
		div++;
		if (p[i] < 0) u1 = Math.max(u1, t);
		else u2 = Math.min(u2, t);
		if (u1 > u2 + EPS) return { segment: null, mul, div };
	}
	mul += 4;
	return {
		segment: [
			{ x: a.x + u1 * dx, y: a.y + u1 * dy },
			{ x: a.x + u2 * dx, y: a.y + u2 * dy },
		],
		mul,
		div,
	};
}
export function clipPolygonSH(poly, r) {
	let result = poly.map((p) => ({ ...p }));
	const sides = [
		{ f: (p) => p.x - r.xmin, g: (a, b) => ({ x: r.xmin, y: a.y + ((b.y - a.y) * (r.xmin - a.x)) / (b.x - a.x) }) },
		{ f: (p) => r.xmax - p.x, g: (a, b) => ({ x: r.xmax, y: a.y + ((b.y - a.y) * (r.xmax - a.x)) / (b.x - a.x) }) },
		{ f: (p) => p.y - r.ymin, g: (a, b) => ({ y: r.ymin, x: a.x + ((b.x - a.x) * (r.ymin - a.y)) / (b.y - a.y) }) },
		{ f: (p) => r.ymax - p.y, g: (a, b) => ({ y: r.ymax, x: a.x + ((b.x - a.x) * (r.ymax - a.y)) / (b.y - a.y) }) },
	];
	for (const s of sides) {
		const input = result;
		result = [];
		for (let i = 0; i < input.length; i++) {
			const a = input[i],
				b = input[(i + 1) % input.length],
				ia = s.f(a) >= -EPS,
				ib = s.f(b) >= -EPS;
			if (ia && ib) result.push(b);
			else if (ia && !ib) {
				if (Math.abs(s.f(a) - s.f(b)) > EPS) result.push(s.g(a, b));
			} else if (!ia && ib) {
				if (Math.abs(s.f(a) - s.f(b)) > EPS) result.push(s.g(a, b));
				result.push(b);
			}
		}
		if (!result.length) break;
	}
	return dedupe(result);
}
export function dedupe(poly) {
	return poly.filter((p, i) => i === 0 || !eq(p.x, poly[i - 1].x) || !eq(p.y, poly[i - 1].y)).filter((p, i, a) => a.length < 2 || i !== a.length - 1 || !eq(p.x, a[0].x) || !eq(p.y, a[0].y));
}
export function polygonRect(r) {
	return [
		{ x: r.xmin, y: r.ymin },
		{ x: r.xmax, y: r.ymin },
		{ x: r.xmax, y: r.ymax },
		{ x: r.xmin, y: r.ymax },
	];
}
export function pointInPolygon(p, poly) {
	let inPoly = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const a = poly[i],
			b = poly[j];
		const cross = (p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x);
		if (Math.abs(cross) <= EPS && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS) return true;
		if (a.y > p.y != b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inPoly = !inPoly;
	}
	return inPoly;
}
export function greinerHormann(subject, r) {
	const clip = polygonRect(r);
	if (subject.length < 3) return [];
	const area = subject.reduce((sum, p, i) => sum + p.x * subject[(i + 1) % subject.length].y - subject[(i + 1) % subject.length].x * p.y, 0);
	if (area < 0) subject = [...subject].reverse();
	const make = (arr) => {
		const nodes = arr.map((p) => ({ x: p.x, y: p.y, intersection: false, visited: false, entry: false, alpha: 0, neighbor: null }));
		nodes.forEach((n, i) => {
			n.next = nodes[(i + 1) % nodes.length];
			n.prev = nodes[(i + nodes.length - 1) % nodes.length];
		});
		return nodes;
	};
	const sa = make(subject),
		ca = make(clip),
		sHits = sa.map(() => []),
		cHits = ca.map(() => []);
	let hits = 0,
		hasCollinear = false;
	for (let i = 0; i < sa.length; i++)
		for (let j = 0; j < ca.length; j++) {
			const a = sa[i],
				b = sa[(i + 1) % sa.length],
				c = ca[j],
				d = ca[(j + 1) % ca.length],
				rx = b.x - a.x,
				ry = b.y - a.y,
				sx = d.x - c.x,
				sy = d.y - c.y,
				den = rx * sy - ry * sx,
				qx = c.x - a.x,
				qy = c.y - a.y;
			if (Math.abs(den) <= EPS) {
				if (Math.abs(qx * ry - qy * rx) <= EPS) hasCollinear = true;
				continue;
			}
			const t = (qx * sy - qy * sx) / den,
				u = (qx * ry - qy * rx) / den;
			if (t > EPS && t < 1 - EPS && u > EPS && u < 1 - EPS) {
				const sn = { x: a.x + t * rx, y: a.y + t * ry, alpha: t, intersection: true, visited: false, entry: false, neighbor: null },
					cn = { x: sn.x, y: sn.y, alpha: u, intersection: true, visited: false, entry: false, neighbor: sn };
				sn.neighbor = cn;
				sHits[i].push(sn);
				cHits[j].push(cn);
				hits++;
			}
		}
	function insert(base, hitLists) {
		for (let i = 0; i < base.length; i++) {
			let node = base[i];
			for (const h of hitLists[i].sort((a, b) => a.alpha - b.alpha)) {
				h.next = node.next;
				h.prev = node;
				node.next.prev = h;
				node.next = h;
				node = h;
			}
		}
	}
	insert(sa, sHits);
	insert(ca, cHits);
	if (!hits) {
		if (subject.some((p) => inside(p, r))) return [clipPolygonSH(subject, r)].filter((a) => a.length >= 3);
		if (pointInPolygon(clip[0], subject)) return [clip];
		return [];
	}
	let inSubject = inside({ x: sa[0].x, y: sa[0].y }, r);
	let cur = sa[0];
	do {
		if (cur.intersection) {
			cur.entry = !inSubject;
			inSubject = !inSubject;
		}
		cur = cur.next;
	} while (cur !== sa[0]);
	const result = [];
	cur = sa[0];
	let candidates = [];
	do {
		if (cur.intersection && cur.entry) candidates.push(cur);
		cur = cur.next;
	} while (cur !== sa[0]);
	for (const start of candidates) {
		if (start.visited) continue;
		let node = start,
			poly = [],
			steps = 0;
		do {
			if (steps++ > 20000) break;
			poly.push({ x: node.x, y: node.y });
			if (node.intersection) {
				node.visited = true;
				node.neighbor.visited = true;
			}
			node = node.next;
			if (node.intersection && node !== start && node !== start.neighbor) node = node.neighbor;
		} while (node !== start && node !== start.neighbor);
		poly = dedupe(poly);
		if (poly.length >= 3) result.push(poly);
	}
	if (!result.length || hasCollinear) {
		const fallback = clipPolygonSH(subject, r);
		return fallback.length >= 3 ? [fallback] : [];
	}
	return result;
}
