{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const main = $('main'), side = $('side'), cv = $('cv'), cx = cv.getContext('2d');
const { inside, distance } = SD;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const BLUE = '#174ea6', MISS = '#b34700';
let D, report = [], W = 0, H = 0, cam = { x: 0, y: 0, s: .05 }, anim = 0;
let marks = [];      // [thing, color, label] drawn on top
let Z = null;        // the running quiz, or null on the setup screen
const set = { area: '', topics: new Set, near: false, mode: 'mix', n: 10 };
try { set.area = localStorage.getItem('streetdrills-area') || ''; } catch {}
if (window.top !== window) $('top').hidden = true; // inside Experience Builder the app has its own header

const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const zone = () => D.gpz.find(g => g.id === set.area);
const picked = () => D.topics.filter(t => set.topics.has(t.label));
const inPlay = t => t.items.filter(o => !set.area ? o.g.length : o.g.includes(set.area) || (set.near && o.near.includes(set.area)));
const pool = () => picked().flatMap(inPlay);

// ---------- map ----------
const sx = x => (x - cam.x) * cam.s + W / 2, sy = y => (y - cam.y) * cam.s + H / 2;
const wx = x => (x - W / 2) / cam.s + cam.x, wy = y => (y - H / 2) / cam.s + cam.y;
const world = () => { const r = cv.width / W; cx.setTransform(r * cam.s, 0, 0, r * cam.s, r * (W / 2 - cam.x * cam.s), r * (H / 2 - cam.y * cam.s)); };
const screen = () => { const r = cv.width / W; cx.setTransform(r, 0, 0, r, 0, 0); };
const line = (p, c, w) => { cx.strokeStyle = c; cx.lineWidth = w / cam.s; cx.stroke(p); };
let queued = 0; const draw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; paint(); }); };
function fit(b, pad = 36, max = .7) { const s = Math.min((W - pad * 2) / Math.max(1, b[2] - b[0]), (H - pad * 2) / Math.max(1, b[3] - b[1]), max); fly({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.max(s, .02) }); }
function fly(t) {
  cancelAnimationFrame(anim); if (still.matches) { cam = t; return draw(); }
  const f = cam, t0 = performance.now(), step = n => { const k = Math.min(1, Math.max(0, (n - t0) / 420)), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; cam = { x: f.x + (t.x - f.x) * e, y: f.y + (t.y - f.y) * e, s: f.s * (t.s / f.s) ** e }; draw(); if (k < 1) anim = requestAnimationFrame(step); };
  anim = requestAnimationFrame(step);
}
const home = () => fit(zone()?.b || D.b, set.area ? 44 : 24);
const clip = (b, a, m) => [Math.max(b[0], a[0] - m), Math.max(b[1], a[1] - m), Math.min(b[2], a[2] + m), Math.min(b[3], a[3] + m)];
function show(o) { // zoom to one thing, keeping enough around it to get your bearings
  const a = zone()?.b || D.b, b = o.b;
  if (o.type !== 'line') { const w = 2200; return fit([b[0] - w, b[1] - w, b[2] + w, b[3] + w], 10); }
  if (!set.area) return fit(clip(b, a, 500), 100, .2);
  if (b[0] > a[2] || b[2] < a[0] || b[1] > a[3] || b[3] < a[1]) return fit([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  home();
}
function tag(t, x, y, c) {
  x = Math.max(80, Math.min(W - 80, x)); y = Math.max(20, Math.min(H - 40, y));
  cx.font = '700 15px Overpass,Arial'; const w = cx.measureText(t).width; cx.fillStyle = c; cx.beginPath(); cx.roundRect(x - w / 2 - 8, y - 12, w + 16, 24, 4); cx.fill();
  cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, x, y + 1);
}
function middle(o) { // the point of a road nearest the middle of the screen
  let best, m = 1 / 0; for (const l of o.L) for (const [x, y] of l) { const d = Math.hypot(x - cam.x, y - cam.y); if (d < m) { m = d; best = [x, y]; } } return best;
}
const dot = (o, r, c) => { cx.fillStyle = c; cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.arc(sx(o.x), sy(o.y), r, 0, 7); cx.fill(); cx.stroke(); };
function paint() {
  if (!D || !W) return;
  screen(); cx.fillStyle = '#f0eee8'; cx.fillRect(0, 0, W, H); world(); cx.lineJoin = cx.lineCap = 'round';
  cx.fillStyle = '#dbe6cd'; cx.fill(D.parks); line(D.creek, '#a9cde0', 1.3); cx.fillStyle = '#b4d5e6'; cx.fill(D.water);
  const z = Math.max(.7, Math.min(2.2, cam.s / .09)), B = D.base;
  if (cam.s > .1) { line(B.r, '#d3d0c8', 2.4); line(B.r, '#fff', 1.4); }
  const widths = [['t', 1.6, .9], ['s', 2, 1.2], ['p', 2.4, 1.5], ['maj', 2, 1], ['main', 3, 1.8], ['m', 3, 2], ['hw', 4.6, 3]];
  for (const [k, w] of widths) line(B[k], '#c0bcb1', w * z);
  for (const [k, , w] of widths) line(B[k], k === 'm' || k === 'hw' ? '#e9d9b8' : '#fff', w * z);
  const q = Z?.phase === 'ask' ? Z.qs[Z.i] : null;
  // Roads that can be the answer stand out from the rest.
  if (q && q.o.type === 'line') for (const t of D.topics) if (t.type === 'line') for (const o of t.items) { line(o.P, '#5f646b', 3 * z); line(o.P, '#fff', 1.4 * z); }
  if (q && q.o.type === 'area') for (const o of q.o.topic.items) { const c = q.o.topic.color || '#7a3fa0'; cx.fillStyle = c + '26'; cx.fill(o.P); line(o.P, c, 1.2); }
  const g = zone(); if (g) { cx.fillStyle = '#ffffff80'; cx.fill(g.out, 'evenodd'); }
  for (const a of D.gpz) line(a.P, '#0d2345', 2);
  line(D.esd, '#bc1f41', g ? 2.5 : 3.5); if (g) line(g.P, '#0d2345', 4);
  screen(); if (q && q.o.type === 'point') for (const o of q.o.topic.items) dot(o, 8, q.o.topic.color || '#7a3fa0');
  world(); for (const [o, c] of marks) {
    if (o.type === 'area') { cx.globalAlpha = .4; cx.fillStyle = c; cx.fill(o.P); cx.globalAlpha = 1; line(o.P, c, 3); }
    else if (o.type === 'line') { line(o.P, '#fff', 12); line(o.P, c, 7); }
  }
  screen(); for (const [o, c] of marks) if (o.type === 'point') dot(o, 12, c);
  for (const a of D.gpz) if (a.s) { const x = sx(a.s[0]), y = sy(a.s[1]); cx.fillStyle = '#bc1f41'; cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.roundRect(x - 17, y - 12, 34, 24, 5); cx.fill(); cx.stroke(); cx.fillStyle = '#fff'; cx.font = '800 16px Overpass,Arial'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(a.id, x, y + 1); }
  for (const [o, c, t] of marks) { const [x, y] = o.type === 'line' ? middle(o) : [o.x, o.y]; tag(t, sx(x), sy(y) - (o.type === 'point' ? 28 : 0), c); }
}
const reframe = () => { const q = Z?.phase === 'ask' && Z.qs[Z.i]; if (q && (q.t === 'name' || Z.ans)) show(q.o); else home(); };
const sizer = new ResizeObserver(() => {
  const b = cv.getBoundingClientRect(); if (!b.width || !b.height) return; const first = !W, r = Math.min(2, devicePixelRatio || 1);
  W = b.width; H = b.height; cv.width = W * r; cv.height = H * r; if (!D) return;
  if (first) cam = { x: (D.b[0] + D.b[2]) / 2, y: (D.b[1] + D.b[3]) / 2, s: .04 }; reframe();
});

// ---------- tapping ----------
function touches(o, px, py, tol) {
  const x = wx(px), y = wy(py), m = tol / cam.s, b = o.b;
  if (x < b[0] - m || y < b[1] - m || x > b[2] + m || y > b[3] + m) return 1 / 0;
  if (o.type === 'area') return inside(o.L, x, y) ? (b[2] - b[0]) * (b[3] - b[1]) : 1 / 0; // smallest wins
  const d = o.type === 'line' ? distance(o.L, x, y) : Math.hypot(o.x - x, o.y - y); return d < m ? d : 1 / 0;
}
function pick(px, py, things, tol) { let best = null, m = 1 / 0; for (const o of things) { const d = touches(o, px, py, tol); if (d < m) { m = d; best = o; } } return best; }
function tap(px, py) {
  if (!D) return;
  if (!Z) { const g = D.gpz.find(g => inside(g.L, wx(px), wy(py))); if (g) choose(g.id); return; }
  if (Z.phase !== 'ask' || Z.ans) return; const q = Z.qs[Z.i]; if (q.t !== 'find') return;
  if (touches(q.o, px, py, 14) < 1 / 0) return answer(q.o);
  const o = pick(px, py, q.o.type === 'line' ? D.topics.filter(t => t.type === 'line').flatMap(t => t.items) : q.o.topic.items, 16);
  if (o) answer(o); else $('hint').textContent = { line: 'No street there. Tap right on one of the darker roads.', area: 'Nothing there. Tap inside one of the outlines.', point: 'Nothing there. Tap one of the dots.' }[q.o.type];
}
const zoom = (f, px = W / 2, py = H / 2) => { const s = Math.max(.02, Math.min(1.2, cam.s * f)), x = wx(px), y = wy(py); cam = { s, x: x - (px - W / 2) / s, y: y - (py - H / 2) / s }; draw(); };
{
  const P = new Map; let moved = 0, last = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.offsetX, e.offsetY]); if (P.size === 1) moved = 0; last = null; cancelAnimationFrame(anim); });
  cv.addEventListener('pointermove', e => {
    const p = P.get(e.pointerId); if (!p) return; const n = [e.offsetX, e.offsetY];
    if (P.size === 1) { moved += Math.hypot(n[0] - p[0], n[1] - p[1]); if (moved > 5) { cam.x -= (n[0] - p[0]) / cam.s; cam.y -= (n[1] - p[1]) / cam.s; draw(); } }
    P.set(e.pointerId, n); if (P.size === 2) { moved = 99; const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (last) zoom(d / last, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); last = d; }
  });
  const up = e => { if (!P.delete(e.pointerId)) return; last = null; if (e.type === 'pointerup' && !P.size && moved <= 5) tap(e.offsetX, e.offsetY); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(anim); zoom(Math.exp(-e.deltaY * .0015), e.offsetX, e.offsetY); }, { passive: false });
}
$('zi').onclick = () => zoom(1.5); $('zo').onclick = () => zoom(1 / 1.5); $('zh').onclick = () => D && home();

// ---------- screens ----------
const chip = (at, v, on, t) => `<button data-${at}="${esc(v)}" aria-pressed="${on}">${esc(t)}</button>`;
function render() {
  const q = Z?.phase === 'ask' ? Z.qs[Z.i] : null; main.className = q && !Z.ans && q.t === 'find' ? 'finding' : '';
  if (!Z) {
    const n = pool().length, failed = report.filter(r => r.state === 'bad');
    const few = !n ? 'Nothing to ask with these choices. Add a topic or change the area.' : n < set.n ? `Only ${n} to ask about here, so this quiz has ${n}.` : `Draws from ${n} names.`;
    side.innerHTML = `<div class="stack"><h2>Set up your quiz</h2>${failed.length ? `<p class="warn">Some layers did not load: ${esc(list(failed.map(r => r.need)))}. <a href="#check">See why</a></p>` : ''}
      <h3>First-due area</h3><div class="chips">${chip('area', '', !set.area, 'All')}${D.gpz.map(g => chip('area', g.id, g.id === set.area, g.id)).join('')}</div>
      ${set.area ? `<div class="chips">${chip('near', 1, set.near, 'Include streets just past the line')}</div>` : ''}
      <h3>Topics</h3><div class="chips">${D.topics.map(t => chip('topic', t.label, set.topics.has(t.label), t.label)).join('')}</div>
      <h3>Question style</h3><div class="chips">${chip('mode', 'mix', set.mode === 'mix', 'Mix')}${chip('mode', 'find', set.mode === 'find', 'Find it on the map')}${chip('mode', 'name', set.mode === 'name', 'Name it')}</div>
      <h3>Questions</h3><div class="chips">${[5, 10, 20].map(v => chip('n', v, set.n === v, v)).join('')}</div>
      <button class="go" id="start" ${n ? '' : 'disabled'}>Start quiz</button><p class="note">${few}</p></div>`;
  } else if (q) {
    const a = Z.ans, ok = a?.ok, one = q.o.topic.one || 'place', road = q.o.type === 'line';
    const where = q.o.g.length ? (road ? 'runs through the area' : 'is in the area') + (q.o.g.length > 1 ? 's of Stations ' : ' of Station ') + list(q.o.g) : 'is just outside the district';
    side.innerHTML = `<div class="stack"><div class="meta"><span>Question ${Z.i + 1} of ${Z.qs.length}</span><span>${Z.log.filter(l => l.ok).length} right</span></div><div class="bar"><i style="width:${(Z.i + (a ? 1 : 0)) / Z.qs.length * 100}%"></i></div>` +
      (q.t === 'find' ? `<h2>Tap this ${esc(one)} on the map</h2><div class="sign">${esc(q.o.n)}</div>${a ? '' : '<p class="note" id="hint" aria-live="polite">Zoom and pan all you like.</p><button class="alt" id="give">Show me</button>'}`
        : `<h2>Which ${esc(one)} is highlighted?</h2><div class="opts">${q.opts.map((o, i) => `<button data-pick="${i}" ${a ? 'disabled' : ''} class="${a ? o === q.o.n ? 'ok' : a.said === o ? 'no' : '' : ''}">${esc(o)}${a && o === q.o.n ? '<span>Correct</span>' : a && a.said === o ? '<span>Your pick</span>' : ''}</button>`).join('')}</div>`) +
      (a ? `<div class="fb ${ok ? '' : 'no'}" role="status"><b>${ok ? 'That’s it' : 'Not this time'}</b>${ok || !a.said || q.t === 'name' ? '' : `You tapped ${esc(a.said)}. `}${esc(q.o.n)} ${esc(where)}.</div><button class="go" id="next">${Z.i + 1 < Z.qs.length ? 'Next question' : 'See how I did'}</button>` : '') + '<button class="alt" id="quit">End quiz</button></div>';
  } else {
    const miss = Z.log.filter(l => !l.ok);
    side.innerHTML = `<div class="stack"><h2>${set.area ? 'Station ' + esc(set.area) : 'All areas'}</h2><div class="score">${Z.log.length - miss.length} <small>of ${Z.log.length} right</small></div>
      ${miss.length ? '<p>What you missed is marked on the map. Pick a name to zoom to it.</p><button class="go" id="again">Quiz me on those again</button>' : ''}<button class="${miss.length ? 'alt' : 'go'}" id="new">New quiz</button>
      <ul class="res">${Z.log.map((l, i) => `<li><button data-see="${i}">${esc(l.o.n)}<span class="${l.ok ? '' : 'm'}">${l.ok ? 'Right' : 'Missed'}</span></button></li>`).join('')}</ul><p class="note">Just for you. Nothing is sent or saved.</p></div>`;
  }
  draw();
}
function choose(id) { set.area = id; try { localStorage.setItem('streetdrills-area', id); } catch {} render(); home(); }
function start(things) {
  const qs = things.map((o, i) => {
    const near = p => Math.hypot(p.x - o.x, p.y - o.y), others = o.topic.items.filter(p => p.n !== o.n).sort((a, b) => near(a) - near(b)).slice(0, 6);
    const wrong = [...new Set(mix(others).map(p => p.n))].slice(0, 3);
    // Naming needs at least two choices to be a question.
    const t = !wrong.length ? 'find' : set.mode === 'mix' ? i % 2 ? 'name' : 'find' : set.mode; return { o, t, opts: mix([o.n, ...wrong]) };
  });
  Z = { phase: 'ask', qs, i: 0, ans: null, log: [] }; ask();
}
function ask() { const q = Z.qs[Z.i]; Z.ans = null; marks = q.t === 'name' ? [[q.o, BLUE, '?']] : []; render(); reframe(); if (innerWidth <= 760) scrollTo(0, 0); }
function answer(o) { // a thing on the map, a name, or null for "Show me"
  const q = Z.qs[Z.i], said = typeof o === 'string' ? o : o?.n, ok = said === q.o.n; Z.ans = { ok, said }; Z.log.push({ o: q.o, ok });
  marks = []; if (!ok && o?.L) marks.push([o, MISS, o.n]); marks.push([q.o, BLUE, q.o.n]); render(); $('next').focus({ preventScroll: true });
  const b = q.o.b; if (q.t === 'find' && !ok && (q.o.type !== 'line' || sx(b[2]) < 0 || sx(b[0]) > W || sy(b[3]) < 0 || sy(b[1]) > H)) show(q.o);
}
function finish() { Z.phase = 'done'; marks = Z.log.filter(l => !l.ok).map(l => [l.o, MISS, l.o.n]); render(); home(); }
side.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  const redo = s => { render(); side.querySelector(s)?.focus({ preventScroll: true }); };
  if ('area' in d) { choose(d.area); return side.querySelector(`[data-area="${CSS.escape(d.area)}"]`)?.focus({ preventScroll: true }); }
  if (d.topic) { set.topics.has(d.topic) ? set.topics.delete(d.topic) : set.topics.add(d.topic); return redo(`[data-topic="${CSS.escape(d.topic)}"]`); }
  if (d.mode) { set.mode = d.mode; return redo(`[data-mode=${d.mode}]`); }
  if (d.n) { set.n = +d.n; return redo(`[data-n="${d.n}"]`); }
  if (d.near) { set.near = !set.near; return redo('[data-near]'); }
  if (d.pick) return answer(Z.qs[Z.i].opts[d.pick]);
  if (d.see) { const l = Z.log[d.see]; marks = [[l.o, l.ok ? BLUE : MISS, l.o.n]]; return show(l.o), draw(); }
  if (b.id === 'start') start(mix(pool()).slice(0, set.n));
  if (b.id === 'give') answer(null);
  if (b.id === 'next') ++Z.i < Z.qs.length ? ask() : finish();
  if (b.id === 'quit') { if (Z.log.length) finish(); else { Z = null; marks = []; render(); home(); } }
  if (b.id === 'new') { Z = null; marks = []; render(); home(); }
  if (b.id === 'again') start(mix(Z.log.filter(l => !l.ok).map(l => l.o)));
});

// ---------- layer check ----------
function check() {
  const on = location.hash === '#check'; $('check').hidden = !on; main.hidden = on; if (!on) return;
  $('check').innerHTML = `<h2>Layer check</h2>` + (!report.length ? '<p style="margin-top:12px">The quiz is running on sample data. Put your web map’s item ID in config.js to use your own layers, then come back here.</p>' :
    `<table><thead><tr><th>Used for</th><th>Layer</th><th>Result</th><th>Names</th></tr></thead><tbody>${report.map(r => `<tr><td>${esc(r.need)}</td><td>${esc(r.want)}</td><td>${r.state === 'good' ? `<span class="good">OK</span>, ${r.count} ${r.need === 'Web map' ? 'layers' : 'features'}${r.blank ? `, ${r.blank} with no name (left out)` : ''}` : `<span class="bad">Problem.</span> ${esc(r.why)}`}</td><td>${r.name ? `From field <b>${esc(r.name)}</b>: ` : ''}${esc((r.names || []).slice(0, 6).join(', '))}${r.fields ? `<details><summary>All names and fields</summary><p>Fields: ${esc(r.fields.join(', '))}</p><p>Names: ${esc((r.names || []).sort().join(', '))}</p></details>` : ''}</td></tr>`).join('')}</tbody></table>`) + (D ? '<p style="margin-top:12px"><a href="#quiz">Back to the quiz</a></p>' : '');
}
addEventListener('hashchange', check);

SD.load().then(r => {
  ({ data: D, report } = r);
  if (!D) { side.innerHTML = '<div class="stack"><h2>The quiz is not available right now</h2><p>Its map or first-due areas did not load. <a href="#check">See why</a></p></div>'; return check(); }
  D.topics.forEach(t => set.topics.add(t.label)); if (!zone()) set.area = ''; $('foot').hidden = !D.sample;
  sizer.observe(cv); render(); check(); document.fonts?.ready.then(draw);
  window.__sd = { D, get Z() { return Z; }, sx, sy };
}).catch(e => { console.error(e); side.innerHTML = '<p>The quiz did not load. Reload the page to try again.</p>'; });
}
