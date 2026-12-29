// News bulletin template, 1080x1920. Data comes from bulletin.py; render(t) is deterministic.
const W = 1080, H = 1920;
const cv = document.getElementById('out'), ctx = cv.getContext('2d');
let D = null, SHOT = null;

const INK = '#121417', INK2 = '#1B1E23', INK3 = '#22262C', PAPER = '#F4F1E8', GREY = '#C9CCD2', GREY2 = '#7D838D';
const B8 = s => `800 ${s}px Barlow`, B6 = s => `600 ${s}px Barlow`, MONO = s => `500 ${s}px Plex`;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const eo = x => 1 - Math.pow(1 - x, 3);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = (x, s = 1.7) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);

function text(s, x, y, font, color, align = 'left', ls = 0) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = ls + 'px'; ctx.fillText(s, x, y); ctx.letterSpacing = '0px';
}
function tw(s, font, ls = 0) { ctx.font = font; ctx.letterSpacing = ls + 'px'; const w = ctx.measureText(s).width; ctx.letterSpacing = '0px'; return w; }
function wrap(s, font, maxW) {
  const out = []; let line = '';
  for (const w of String(s).split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + w : w;
    if (line && tw(next, font) > maxW) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  return out;
}
// largest size at which the text fits the box
function block(s, mk, maxW, maxH, size, lead = 1.08) {
  for (; size > 26; size -= 3) {
    const lines = wrap(s, mk(size), maxW);
    if (lines.length * size * lead <= maxH && lines.every(l => tw(l, mk(size)) <= maxW)) return { lines, size, lead };
  }
  return { lines: wrap(s, mk(size), maxW), size, lead };
}
function lines(b, x, y, mk, colorOf, lt, t0, step = .08) {
  b.lines.forEach((l, i) => {
    const k = eo(seg(lt, t0 + i * step, t0 + i * step + .3)); if (k <= 0) return;
    ctx.save(); ctx.globalAlpha = k;
    text(l, x, y + b.size * (.82 + i * b.lead) + (1 - k) * 46, mk(b.size), colorOf(i)); ctx.restore();
  });
  return y + b.lines.length * b.size * b.lead;
}

// the figure a scene is about, if it has a striking one (never invents: copies the slide's own words)
const UNIT = '(?:%|x\\b|\\s?(?:billion|million|trillion|thousand|hours?|minutes?|days?|seconds?|stars?|users?|times)\\b)';
const FIGURE = new RegExp(`\\$\\s?\\d[\\d,.]*\\+?(?:\\s?(?:billion|million|trillion|[BMK]\\b))?|\\b\\d[\\d,.]*\\+?${UNIT}|\\b\\d{1,3}(?:,\\d{3})+\\+?|\\b(?!(?:19|20)\\d\\d\\b)\\d{3,}\\+?`, 'i');
function figure(s) { const m = String(s).match(FIGURE); return m ? m[0].trim().replace(/[.,]$/, '') : null; }

function background(t) {
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * .7, 520, 40, W * .5, 760, 1300);
  g.addColorStop(0, '#262B35'); g.addColorStop(1, INK); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = .05; ctx.fillStyle = D.accent;
  for (let i = 0; i < 4; i++) { const x = ((t * 46 + i * 380) % 1700) - 200; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x - 320, H); ctx.lineTo(x - 410, H); ctx.fill(); }
  ctx.restore();
}
function plate(cx, cy, s) {
  const w = 760 * s, h = 180 * s, k = h * .28;
  ctx.save(); ctx.translate(cx, cy);
  const p = new Path2D(); p.moveTo(-w / 2 + k, -h / 2); p.lineTo(w / 2 + k, -h / 2); p.lineTo(w / 2 - k, h / 2); p.lineTo(-w / 2 - k, h / 2); p.closePath();
  ctx.fillStyle = D.accent; ctx.fill(p); ctx.save(); ctx.clip(p);
  const gx = -w / 2 - k; ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(gx + 2 * k, -h / 2); ctx.lineTo(gx + 2 * k + w * .06, -h / 2); ctx.lineTo(gx + w * .06, h / 2); ctx.lineTo(gx, h / 2); ctx.fill();
  text('ALGORITHMZ', w * .03, h * .27, B8(h * .74), INK, 'center'); ctx.restore(); ctx.restore();
}
function stamp(s, cx, cy, ang, lt, t0, size = 52) {
  const k = seg(lt, t0, t0 + .16); if (k <= 0) return;
  const w = tw(s, B8(size), 3) + 66, h = size * 1.65, sc = lerp(1.9, 1, eo(k));
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang * Math.PI / 180); ctx.scale(sc, sc); ctx.globalAlpha = clamp(k * 4);
  ctx.fillStyle = D.accent; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
  text(s, 0, size * .34, B8(size), INK, 'center', 3); ctx.restore();
}
// the source page itself, in a framed window that scrolls slowly through it
const PX = 30, PW = 1020, PBOT = 1520;   // the page window
function panel(x, y, w, h, frac, k, img = SHOT, label = D.domain) {
  if (!img || k <= 0) return;
  ctx.save(); ctx.globalAlpha = k; ctx.translate(0, (1 - eo(k)) * 60);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 10, y + 10, w, h);
  ctx.fillStyle = INK3; ctx.fillRect(x, y, w, 56); ctx.fillStyle = D.accent; ctx.fillRect(x, y, w, 6);
  [0, 1, 2].forEach(i => { ctx.fillStyle = GREY2; ctx.beginPath(); ctx.arc(x + 28 + i * 26, y + 32, 8, 0, 7); ctx.fill(); });
  text(label, x + 116, y + 40, MONO(label.length > 46 ? 20 : 24), GREY, 'left', 1);
  const vh = h - 56, sc = w / img.width, max = Math.max(0, img.height - vh / sc);
  ctx.drawImage(img, 0, max * clamp(frac), img.width, Math.min(img.height, vh / sc), x, y + 56, w, Math.min(vh, img.height * sc));
  ctx.restore();
}
// under the page window: the section chip and the source / disclaimer line
function footer() {
  const tabW = tw(D.tab, B8(32), 2) + 44;
  ctx.fillStyle = D.accent; ctx.fillRect(PX, 1542, tabW, 52); text(D.tab, PX + 22, 1580, B8(32), INK, 'left', 2);
  text(D.source, PX + tabW + 20, 1577, MONO(19), GREY, 'left', 1);
}

function sceneHook(sp, lt, t) {
  const img = sp.img || SHOT;
  text(D.eyebrow, img ? 50 : 84, img ? 248 : 300, MONO(24), D.accent, 'left', 4);
  const b = block(sp.headline, B8, img ? 980 : 912, img ? 400 : 800, img ? 140 : 170, 1.0);
  const split = Math.ceil(b.lines.length / 2);
  const y = lines(b, img ? 50 : 84, img ? 272 : 340, B8, i => i >= split && b.lines.length > 1 ? D.accent : '#FFFFFF', lt + .25, 0, .07);
  const top = Math.max(y + 40, 600);
  if (img) { panel(PX, top, PW, PBOT - top, seg(lt, 0, sp.b - sp.a) * .04, seg(lt, .25, .6), img, sp.label || D.domain); footer(); }
  stamp(D.stamp, 840, img ? top - 6 : Math.min(y + 110, 1330), -6, lt, 1.0);
}
function scenePage(sp, lt, n, img) {
  const dur = sp.b - sp.a, fig = sp.figure;
  let y = 222;
  if (fig) {
    const size = Math.min(180, Math.floor(180 * 980 / tw(fig, B8(180))));
    text(fig, 50, y + size * .86, B8(size), D.accent); y += size + 10;
  } else {
    ctx.fillStyle = D.accent; ctx.fillRect(PX, 118, 96, 66); text(String(n).padStart(2, '0'), PX + 48, 169, B8(52), INK, 'center');
  }
  const head = block(sp.headline, B8, 980, 160, fig ? 58 : 78, 1.02);
  y = lines(head, 50, y, B8, () => '#FFFFFF', lt, .15) + 16;
  const body = block(sp.body, B6, 980, 180, 44, 1.18);
  y = lines(body, 50, y, B6, () => PAPER, lt, .4, .08);
  // a scene's own page starts at its top; the shared page carries on from scene to scene
  const top = Math.max(y + 24, 540), from = sp.img ? 0 : .1 + .85 * (n - 1) / D.contentCount, to = sp.img ? .1 : .1 + .85 * n / D.contentCount;
  panel(PX, top, PW, PBOT - top, lerp(from, to, eio(seg(lt, 0, dur))), seg(lt, 0, .3), img, sp.label || D.domain);
  footer();
}
function sceneContent(sp, lt, t, n) {
  const dur = sp.b - sp.a, fig = sp.figure;
  let y = 270;
  if (fig) {
    const size = Math.min(330, Math.floor(330 * 912 / tw(fig, B8(330))));
    const m = fig.match(/\d[\d,]*/), k = eo(seg(lt, .15, .9));
    const shown = m && !/\d\.\d/.test(fig) ? fig.replace(m[0], Math.round(Number(m[0].replace(/,/g, '')) * k).toLocaleString('en-US')) : fig;
    text(shown, 80, y + size * .86, B8(size), D.accent); y += size * 1.0 + 20;
  } else {
    const k = back(seg(lt, .1, .45)); ctx.save(); ctx.translate(144, y + 50); ctx.scale(clamp(k), clamp(k));
    ctx.fillStyle = D.accent; ctx.fillRect(-60, -50, 120, 100); text(String(n).padStart(2, '0'), 0, 27, B8(78), INK, 'center'); ctx.restore(); y += 140;
  }
  const floor = 1300;
  const head = block(sp.headline, B8, 912, Math.max(120, (floor - y) * (fig ? .5 : .55)), fig ? 76 : 112, 1.04);
  y = lines(head, 84, y, B8, () => '#FFFFFF', lt, .2) + 26;
  const body = block(sp.body, B6, 912, Math.max(100, floor - y), 62, 1.2);
  y = lines(body, 84, y, B6, () => PAPER, lt, .55, .1);
}
function sceneCta(sp, lt) {
  const k = back(seg(lt, .05, .5)); ctx.save(); ctx.translate(540, 450); ctx.scale(clamp(k, 0, 1.15), clamp(k, 0, 1.15)); ctx.translate(-540, -450); plate(540, 450, 1.0); ctx.restore();
  const head = block(sp.headline, B8, 820, 300, 96, 1.04), body = block(sp.body, B6, 820, 240, 52, 1.2);
  const h = head.lines.length * head.size * 1.04 + body.lines.length * body.size * 1.2 + 130;
  const a = eo(seg(lt, .25, .6)); ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 40);
  ctx.fillStyle = PAPER; ctx.fillRect(84, 640, 912, h); ctx.fillStyle = D.accent; ctx.fillRect(84, 640, 912, 10);
  head.lines.forEach((l, i) => text(l, 540, 690 + head.size * (.82 + i * 1.04), B8(head.size), INK, 'center'));
  const y = 690 + head.lines.length * head.size * 1.04 + 30;
  body.lines.forEach((l, i) => text(l, 540, y + body.size * (.82 + i * 1.2), B6(body.size), '#4A4D55', 'center'));
  ctx.restore();
  ctx.save(); ctx.globalAlpha = seg(lt, .8, 1.2);
  text('@thealgorithmzedge', 540, Math.min(640 + h + 110, 1400), B8(62), D.accent, 'center', 1); ctx.restore();
}

function strap(lt, enter) {
  const x = 60, y = 1410, h = 124, w = 850;
  ctx.save(); ctx.translate(enter ? -(1 - eo(seg(lt, .15, .6))) * 1100 : 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x + 8, y + 8, w, h);
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h); ctx.fillStyle = D.accent; ctx.fillRect(x, y, 14, h);
  const b = block(D.title, B8, w - 70, h - 18, 50, 1.04);
  b.lines.slice(0, 2).forEach((l, i) => text(l, x + 38, y + (b.lines.length > 1 ? 52 + i * b.size * 1.04 : 78), B8(b.size), INK));
  const tabW = tw(D.tab, B8(30), 2) + 48; ctx.fillStyle = D.accent; ctx.fillRect(x, y - 46, tabW, 46); text(D.tab, x + 24, y - 12, B8(30), INK, 'left', 2);
  ctx.restore();
  text(D.source, x, y + h + 44, MONO(18), GREY, 'left', 2);
}
function bug() { plate(860, 150, .42); text(D.bug, 640, 162, B8(34), '#FFFFFF', 'right', 4); }

// illustrated presenter, bottom right (a drawing, not a real or photoreal person)
function avatar(t) {
  const R = 108, cx = 862, cy = 1672, bob = Math.sin(t * 2.1) * 2.5;
  const nod = D.scenes.reduce((a, s, i) => i && t > s.a + .15 && t < s.a + .85 ? Math.sin((t - s.a - .15) / .7 * Math.PI * 2) * 6 : a, 0);
  const blink = (t % 3.1) < .13 || (t % 7.3) < .12, m = D.env[Math.round(t * D.fps)] || 0;
  const ell = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); };
  ctx.save(); ctx.translate(cx, cy);
  ell(6, 8, R + 6, R + 6, 'rgba(0,0,0,.35)'); ell(0, 0, R + 7, R + 7, D.accent); ell(0, 0, R, R, '#2A3040');
  ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.clip();
  ell(0, 134, 100, 74, INK);
  ctx.fillStyle = PAPER; ctx.beginPath(); ctx.moveTo(-27, 64); ctx.lineTo(27, 64); ctx.lineTo(0, 114); ctx.fill();
  ctx.fillStyle = D.accent; ctx.beginPath(); ctx.moveTo(-8, 72); ctx.lineTo(8, 72); ctx.lineTo(12, 104); ctx.lineTo(0, 118); ctx.lineTo(-12, 104); ctx.fill();
  ctx.translate(0, bob + nod);
  ctx.fillStyle = '#B97F5C'; ctx.fillRect(-18, 33, 36, 35);
  ell(-51, -4, 10, 14, '#C98F6A'); ell(51, -4, 10, 14, '#C98F6A'); ell(0, -10, 51, 60, '#D9A079');
  ctx.fillStyle = '#20191A'; ctx.beginPath(); ctx.moveTo(-54, -6); ctx.bezierCurveTo(-65, -89, 39, -100, 54, -40); ctx.lineTo(53, -8);
  ctx.bezierCurveTo(46, -29, 39, -42, 29, -46); ctx.bezierCurveTo(4, -27, -29, -33, -44, -37); ctx.lineTo(-48, -4); ctx.fill();
  ctx.strokeStyle = '#20191A'; ctx.lineCap = 'round'; ctx.lineWidth = 5;
  [-21, 21].forEach(x => { ctx.beginPath(); ctx.moveTo(x - 11, -21); ctx.quadraticCurveTo(x, -27, x + 11, -21); ctx.stroke(); });
  [-20, 20].forEach(x => { if (blink) { ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 7, -6); ctx.lineTo(x + 7, -6); ctx.stroke(); } else { ell(x, -6, 6, 7, '#20191A'); ell(x + 2, -9, 2, 2, '#FFFFFF'); } });
  ctx.strokeStyle = '#B97F5C'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(1, 2); ctx.quadraticCurveTo(8, 15, -2, 16); ctx.stroke();
  if (m > .08) { ell(0, 34, 12 + m * 4, 3 + m * 11, '#4A1D1D'); if (m > .35) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-8, 34 - (3 + m * 11) + 2, 16, 4); } }
  else { ctx.strokeStyle = '#7A3B36'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-17, 29); ctx.quadraticCurveTo(0, 43, 17, 29); ctx.stroke(); }
  ctx.strokeStyle = GREY; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(53, 2); ctx.quadraticCurveTo(56, 40, 25, 39); ctx.stroke();
  ell(53, -4, 7, 12, INK3); ell(23, 39, 8, 6, INK);
  ctx.restore();
}

const WIPE = .14;
function scene(i, t) {
  const sp = D.scenes[i], lt = Math.max(0, t - (i ? sp.a - WIPE : 0));
  ctx.save(); background(t);
  if (sp.kind === 'hook') sceneHook(sp, lt, t);
  else if (sp.kind === 'cta') sceneCta(sp, lt);
  else if (sp.img || SHOT) scenePage(sp, lt, sp.n, sp.img || SHOT);
  else { sceneContent(sp, lt, t, sp.n); strap(lt, sp.n === 1); }
  ctx.restore();
}
function draw(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  const S = D.scenes;
  let cut = S.findIndex((s, i) => i && Math.abs(t - s.a) < WIPE);
  if (cut > 0) {
    const x = lerp(-60, W + 60, eio(seg(t, S[cut].a - WIPE, S[cut].a + WIPE)));
    ctx.save(); ctx.beginPath(); ctx.rect(x, 0, W - x, H); ctx.clip(); scene(cut - 1, t); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x, H); ctx.clip(); scene(cut, t); ctx.restore();
    ctx.fillStyle = D.accent; ctx.fillRect(x - 42, 0, 84, H); ctx.fillStyle = INK; ctx.fillRect(x + 42, 0, 5, H);
  } else {
    let i = S.findIndex(s => t >= s.a && t < s.b); scene(i < 0 ? S.length - 1 : i, t);
  }
  bug(); avatar(t);
}
async function setup(data) {
  D = data;
  await Promise.all([B8(40), B6(40), MONO(40)].map(f => document.fonts.load(f, 'Aa0')));
  const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  if (D.shot) SHOT = await load(D.shot);
  for (const s of D.scenes) if (s.shot) s.img = await load(s.shot);
  let n = 0;
  for (const s of D.scenes) if (s.kind === 'content') { s.n = ++n; s.figure = figure(s.headline) || figure(s.body); }
  D.contentCount = n;
}
window.setup = setup; window.render = t => { draw(t); return cv.toDataURL('image/jpeg', .92); };
