// Rebuild with node icon.mjs. All seven sizes use 32-bit BGRA DIBs and AND masks.
import { writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const sizes = [16, 24, 32, 48, 64, 128, 256];
const mix = (a, b, t) => a.map((v,i) => v + (b[i]-v)*t);
const tau = Math.PI * 2;

// Sample using icon-width units. Snap each rail to the pixel grid on small icons.
function shade(x, y, n) {
  const u = Math.abs(x)-.25, v = Math.abs(y)-.25;
  const edge = .237 - Math.hypot(Math.max(0,u), Math.max(0,v));
  if (edge < 0) return null;
  const r = Math.hypot(x,y), angle = (Math.atan2(x,-y)+tau)%tau;
  let rgb = mix([11,14,23],[41,49,69],(.5 - .28*x - .72*y)**2);
  if (n >= 32 && edge < Math.max(.007,.65/n))
    rgb = mix(rgb,[172,196,225],.18-.20*y);
  const rails = n===16 ? [[5,2],[2.2,1.65]]
    : n===24 ? [[7.5,3],[3.5,2]] : n===32 ? [[10,4],[4.5,3]]
    : [[n*.323,n*.101],[n*.166,n*.094]];
  for (const [i,[radius,width]] of rails.entries()) {
    const R=radius/n, w=width/(2*n), d=Math.abs(r-R);
    const end=(i ? .603 : .812)*tau;
    const theta = angle<=end ? angle : angle-end<tau-angle ? end : 0;
    const distance = theta===angle ? d : Math.hypot(x-R*Math.sin(theta), y+R*Math.cos(theta));
    if (distance<=w) {
      const main = i ? mix([151,133,255],[222,182,255],theta/end)
                     : mix([135,255,206],[38,211,200],theta/end);
      return mix(main,[255,255,255],Math.max(0,1-distance/w)*.07);
    }
    if (d<=w) return i ? [61,57,84] : [44,68,79];
    rgb=mix(rgb,i ? [131,105,249] : [38,239,204],.085*Math.exp((w-distance)*40));
  }
  return rgb;
}

function dib(n) {
  const stride=Math.ceil(n/32)*4, mask=40+n*n*4;
  const image=Buffer.alloc(mask+stride*n);
  [40,n,n*2].forEach((v,i)=>image.writeUInt32LE(v,4*i));
  image.writeUInt16LE(1,12);
  image.writeUInt16LE(32,14);
  image.writeUInt32LE(n*n*4,20);
  const ss = n<=64 ? 12 : 6;
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const sum=[0,0,0];
    let count=0;
    for(let j=0;j<ss;j++) for(let i=0;i<ss;i++) {
      const c=shade((x+(i+.5)/ss)/n-.5,(y+(j+.5)/ss)/n-.5,n);
      if (!c) continue;
      count++;
      for(let k=0;k<3;k++) sum[k]+=c[k];
    }
    const row=n-y-1, p=40+(row*n+x)*4;
    if (!count) image[mask+row*stride+(x>>3)]|=128>>(x%8);
    else {
      for(let k=0;k<3;k++) image[p+2-k]=Math.round(sum[k]/count);
      image[p+3]=Math.round(255*count/(ss*ss));
    }
  }
  assert.equal(image[43],0);
  assert.equal(image[43+4*(n+1)*(n/2)],255);
  return image;
}

const directory=Buffer.alloc(6+16*sizes.length);
directory.writeUInt16LE(1,2);
directory.writeUInt16LE(sizes.length,4);
let offset=directory.length;
const frames=sizes.map((n,i)=>{
  const frame=dib(n), p=6+16*i;
  directory[p]=directory[p+1]=n%256;
  directory.writeUInt16LE(1,p+4);
  directory.writeUInt16LE(32,p+6);
  directory.writeUInt32LE(frame.length,p+8);
  directory.writeUInt32LE(offset,p+12);
  offset+=frame.length;
  return frame;
});
writeFileSync(new URL('./icon.ico',import.meta.url),Buffer.concat([directory,...frames]));
