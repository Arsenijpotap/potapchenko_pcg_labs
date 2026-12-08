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

const colors = Array.from({length:256},(_,value)=>[value-4,value,value+7]);
const pixels = new Uint8Array(size*size);
for (let y=0; y<size; y++) {
  for (let x=0; x<size; x++) {
    const grain = noise(x,y,64,2,37)-0.5;
    const fine = noise(x,y,16,1,123)-0.5;
    const mottling = noise(x,y,32,16,99)-0.5;
    pixels[y*size+x] = Math.round(174+grain*16+fine*8+mottling*7+(hash(x,y,8)-0.5)*4);
  }
}

function sampleTexture(u,v) {
  const x = Math.floor(u*texelsPerUnit)&mask;
  const y = Math.floor(v*texelsPerUnit)&mask;
  return colors[pixels[y*size+x]];
}

export {sampleTexture};
