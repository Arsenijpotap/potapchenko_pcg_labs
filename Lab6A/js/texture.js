// The tile is sampled in model space, so the pattern stays on the surface.
const size = 512;
const mask = size-1;
const texelsPerUnit = 2;

function hash(x,y,seed) {
  let value = Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495)^seed;
  value = Math.imul(value^(value>>>16),0x7feb352d);
  value = Math.imul(value^(value>>>15),0x846ca68b);
  return ((value^(value>>>16))>>>0)/4294967295;
}

function smooth(t) {
  const u = Math.max(0,Math.min(1,t));
  return u*u*(3-2*u);
}

function noise(x,y,stepX,stepY,seed) {
  const px = x/stepX, py = y/stepY;
  const ix = Math.floor(px), iy = Math.floor(py);
  const tx = smooth(px-ix), ty = smooth(py-iy);
  const mx = size/stepX-1, my = size/stepY-1;
  const a = hash(ix&mx,iy&my,seed), b = hash((ix+1)&mx,iy&my,seed);
  const c = hash(ix&mx,(iy+1)&my,seed), d = hash((ix+1)&mx,(iy+1)&my,seed);
  return (a+(b-a)*tx)*(1-ty)+(c+(d-c)*tx)*ty;
}

const olive = [103,111,68];
const lightOlive = [146,141,91];
const darkGreen = [61,72,42];
const brown = [112,88,58];

function over(base,paint,amount) {
  return base.map((channel,i) => channel+(paint[i]-channel)*amount);
}

const pixels = Array.from({length:size*size}, (_,i) => {
  const x = i&mask, y = i>>>9;
  const broad = 0.72*noise(x,y,64,64,11)+0.28*noise(x,y,32,32,23);
  const green = 0.73*noise(x,y,64,64,307)+0.27*noise(x,y,16,16,71);
  const earth = 0.67*noise(x,y,32,32,709)+0.33*noise(x,y,16,16,17);
  let color = over(olive,lightOlive,smooth((broad-0.46)/0.052));
  color = over(color,darkGreen,smooth((green-0.54)/0.06));
  color = over(color,brown,smooth((earth-0.64)/0.055));
  const weave = (hash(x,y,41)-0.5)*7 + (((x+y)&1) ? 1.3 : -1.3);
  return color.map(channel=>Math.round(channel+weave));
});

function sampleTexture(u,v) {
  const x = Math.floor(u*texelsPerUnit)&mask;
  const y = Math.floor(v*texelsPerUnit)&mask;
  return pixels[y*size+x];
}

export {sampleTexture};
