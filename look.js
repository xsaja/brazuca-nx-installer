// The page's one moving part besides the progress: confetti, a few bits always falling and a burst when a zip is done
// (app.js sends "goal"). No part in the installing.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const c = document.getElementById('confetti'), x = c.getContext('2d'), colours = ['#cbe334', '#ffe11a', '#2fa84a', '#2f8fe0', '#f5faee'];
let bits = [], running = false;
const bit = (burst) => ({ x: Math.random() * c.width, y: burst ? -Math.random() * c.height * .7 : Math.random() * c.height, w: 3 + Math.random() * 4,
  v: (burst ? 2.2 : .35) + Math.random() * (burst ? 2.4 : .5), p: Math.random() * 6, s: 500 + Math.random() * 900, k: colours[Math.floor(Math.random() * colours.length)], burst });
function size() {
  c.width = innerWidth;
  c.height = innerHeight;
  bits = [...Array(still ? 0 : Math.min(26, Math.round(innerWidth / 55)))].map(() => bit(false));
}
function draw(t) {
  x.clearRect(0, 0, c.width, c.height);
  for (const b of bits) {
    b.y += b.v;
    b.x += Math.sin(t / b.s + b.p) * .5;
    if (b.y > c.height + 8) { if (b.burst) { b.gone = true; continue; } b.y = -8; b.x = Math.random() * c.width; }
    x.save();
    x.globalAlpha = b.burst ? .95 : .5;
    x.translate(b.x, b.y);
    x.rotate(t / b.s + b.p);
    x.scale(1, Math.sin(t / b.s * 2.3 + b.p));
    x.fillStyle = b.k;
    x.fillRect(-b.w / 2, -b.w, b.w, b.w * 2);
    x.restore();
  }
  bits = bits.filter((b) => !b.gone);
  running = bits.length > 0;
  if (running) requestAnimationFrame(draw);
}
const go = () => { if (!running && bits.length) { running = true; requestAnimationFrame(draw); } };
addEventListener('resize', () => { size(); go(); });
addEventListener('goal', () => { if (!still) { bits.push(...[...Array(160)].map(() => bit(true))); go(); } });
size();
go();
