// Loads the quiz data. With a web map set in config.js it reads that map and
// the public layers in it. Without one it reads sample.json.
// Everything ends up in one flat coordinate system shared with context.json.
window.SD = (() => {
  const cfg = window.STREETDRILLS || {};
  let geo; // scale and offset from web mercator metres to map units
  let MILE = 972;

  // ---------- geometry ----------
  const decode = a => { let x = 0, y = 0; const out = []; for (let i = 0; i < a.length; i += 2) out.push([x += a[i], y += a[i + 1]]); return out; };
  const project = ([lon, lat]) => [
    lon * 111319.49079327357 * geo.s + geo.x,
    geo.y - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 6378137 * geo.s];
  const unproject = ([x, y]) => [
    (x - geo.x) / geo.s / 111319.49079327357,
    (Math.atan(Math.exp((geo.y - y) / geo.s / 6378137)) * 360 / Math.PI) - 90];
  const bounds = lines => { const b = [1 / 0, 1 / 0, -1 / 0, -1 / 0]; for (const l of lines) for (const [x, y] of l) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
  // Even-odd across all rings, so holes and separate parts both work.
  const inside = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  const distance = (lines, x, y) => { let m = 1 / 0; for (const l of lines) for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, d] = l[i], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(a + u * t - x, b + v * t - y)); } return m; };
  const path = (lines, close) => { const p = new Path2D; for (const l of lines) { l.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); if (close) p.closePath(); } return p; };

  // ---------- reading ArcGIS ----------
  const plain = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  class Problem extends Error {}
  async function getJson(url, params) {
    let r;
    try { r = await fetch(url, { method: 'POST', body: new URLSearchParams({ f: 'json', ...params }) }); }
    catch { throw new Problem('Could not reach ' + new URL(url).host + '. Check the internet connection, or whether a firewall blocks it.'); }
    let j; try { j = await r.json(); } catch { throw new Problem('Unexpected answer from ' + new URL(url).host + ' (code ' + r.status + ').'); }
    if (j.error) {
      const c = j.error.code;
      if (c === 499 || c === 498 || c === 403 || c === 401 || /not have permissions|token required/i.test(j.error.message || '')) throw new Problem('Not shared with Everyone (public).');
      if (/does not exist|inaccessible/i.test(j.error.message || '')) throw new Problem('Not found, or not shared with Everyone (public).');
      throw new Problem((j.error.message || 'Error') + (c ? ' (code ' + c + ')' : ''));
    }
    return j;
  }
  const flatten = ls => (ls || []).flatMap(l => l.layers && !l.url ? flatten(l.layers) : [l]);

  function guessName(meta) {
    const text = (meta.fields || []).filter(f => /String$/.test(f.type) && !/^(created_user|last_edited_user|creator|editor|globalid)$/i.test(f.name));
    const tests = [/^(full_?(street_?)?name|street_?name|st_?name|road_?name|rd_?name|hwy_?name|subdiv(ision)?_?name|sub_?name|neighborhood|subdivision|fullname|name)$/i, /name/i, /label|street|road|route|station|gpz|zone|subdiv/i];
    for (const t of tests) { const f = text.find(f => t.test(f.name)) || text.find(f => t.test(f.alias || '')); if (f) return f.name; }
    return (text.find(f => f.name === meta.displayField) || text[0] || {}).name;
  }

  async function readLayer(want, map, box, report) {
    const row = { want: want.layer, need: want.need || want.label, state: 'bad' }; report.push(row);
    try {
      let url = want.layer, where = '1=1';
      if (!/^https?:/i.test(url)) {
        const all = flatten(map.operationalLayers), hit = all.find(l => l.title === url) || all.find(l => plain(l.title) === plain(url));
        if (!hit) throw new Problem('No layer with this title in the web map. Titles there: ' + all.map(l => l.title).join(', ') + '.');
        if (!hit.url) throw new Problem('This layer is stored inside the web map itself. Publish it as a hosted layer first.');
        url = hit.url; where = hit.layerDefinition?.definitionExpression || where;
      }
      url = url.replace(/^http:/i, 'https:').replace(/[?#].*$/, '').replace(/\/+$/, '');
      if (/(Feature|Map)Server$/i.test(url)) url += '/0';
      row.url = url;
      const meta = await getJson(url, {});
      if (!meta.geometryType) throw new Problem('This address is not a feature layer.');
      const fields = meta.fields || []; row.fields = fields.map(f => f.name);
      let name = want.name ? fields.find(f => f.name.toLowerCase() === want.name.toLowerCase())?.name : guessName(meta);
      if (want.name && !name) throw new Problem('There is no field called "' + want.name + '".');
      if (!name && want.need !== 'District boundary') throw new Problem('Found no text field to use as the name. Set "name" in config.js.');
      row.name = name;
      const codes = fields.find(f => f.name === name)?.domain?.codedValues, decodeName = v => codes?.find(c => c.code === v)?.name ?? v;
      const oid = meta.objectIdField || fields.find(f => /OID$/.test(f.type))?.name;
      const q = { where, outFields: name || oid || '*', returnGeometry: 'true', outSR: '4326', geometryPrecision: '6', maxAllowableOffset: '0.00002' };
      if (oid) q.orderByFields = oid;
      if (box) Object.assign(q, { geometry: box.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' });
      const feats = [];
      for (let page = 0; page < 60; page++) {
        const j = await getJson(url + '/query', { ...q, resultOffset: String(feats.length) });
        feats.push(...(j.features || []));
        if (!j.exceededTransferLimit || !j.features?.length) break;
      }
      const type = { esriGeometryPolyline: 'line', esriGeometryPolygon: 'area', esriGeometryPoint: 'point', esriGeometryMultipoint: 'point' }[meta.geometryType];
      if (!type) throw new Problem('This kind of layer (' + meta.geometryType + ') is not supported.');
      const out = [];
      for (const f of feats) {
        const g = f.geometry; if (!g) continue;
        const n = String(decodeName(f.attributes[name]) ?? '').replace(/\s+/g, ' ').trim();
        // A multipoint record can hold several places, so each point counts on its own.
        if (g.points) { for (const p of g.points) out.push({ n, L: [[project(p)]] }); continue; }
        const lines = type === 'point' ? (Number.isFinite(g.x) ? [[[g.x, g.y]]] : []) : (g.paths || g.rings || []);
        if (lines.length) out.push({ n, L: lines.map(l => l.map(project)) });
      }
      row.count = out.length; row.blank = want.label ? out.filter(f => !f.n).length : 0;
      row.names = [...new Set(out.map(f => f.n).filter(Boolean))];
      if (!out.length) throw new Problem('The layer loaded but has nothing in or near the district.');
      if (want.label && !row.names.length) throw new Problem('None of its ' + out.length + ' features has a name in the field "' + name + '", so there is nothing to ask. Add a text field called Name to the layer and fill it in.');
      row.state = 'good';
      return { type, feats: out };
    } catch (e) { row.why = e instanceof Problem ? e.message : 'Unexpected problem: ' + e.message; if (!(e instanceof Problem)) console.error(e); return null; }
  }

  // Which first-due areas a thing is in, and which it is only near.
  function locate(o, gpz) {
    const near = (cfg.nearMiles ?? 1) * MILE, g = [], b = [];
    let pts = [], total = 0;
    if (o.type === 'line') for (const l of o.L) for (let i = 1; i < l.length; i++) {
      const [x, y] = l[i - 1], [u, v] = l[i], d = Math.hypot(u - x, v - y), n = Math.max(1, Math.ceil(d / 60));
      for (let k = 0; k < n; k++) pts.push([x + (u - x) * (k + .5) / n, y + (v - y) * (k + .5) / n, d / n]); total += d;
    } else if (o.type === 'area') {
      const e = o.b; for (let i = 0; i < 9; i++) for (let k = 0; k < 9; k++) { const x = e[0] + (e[2] - e[0]) * (i + .5) / 9, y = e[1] + (e[3] - e[1]) * (k + .5) / 9; if (inside(o.L, x, y)) { pts.push([x, y, 1]); total++; } }
      if (!pts.length) { pts = o.L[0].map(p => [...p, 1]); total = pts.length; }
    } else { pts = [[...o.L[0][0], 1]]; total = 1; }
    for (const a of gpz) {
      const e = a.b; let len = 0, close = false;
      for (const [x, y, w] of pts) {
        if (x < e[0] - near || x > e[2] + near || y < e[1] - near || y > e[3] + near) continue;
        if (inside(a.L, x, y)) { len += w; close = true; } else if (!close && distance(a.L, x, y) < near) close = true;
      }
      if (o.type === 'line' ? len > .15 * MILE || len > .5 * total : len > .3 * total) g.push(a.id); else if (close) b.push(a.id);
    }
    o.g = g; o.near = b;
  }

  const finish = o => Object.assign(o, { P: o.type === 'point' ? null : path(o.L, o.type === 'area'), b: bounds(o.L) });
  const area = (id, L, s) => { const P = path(L, true), out = new Path2D; out.rect(-2e5, -2e5, 6e5, 6e5); out.addPath(P); return { id, L, P, out, s, b: bounds(L) }; };
  const stationNumber = s => (String(s).match(/\d+/g) || []).pop();

  async function live(report) {
    const row = { need: 'Web map', want: cfg.webMap, state: 'bad' }; report.push(row);
    let map; const usesMap = [cfg.areas, cfg.boundary, cfg.stations, ...cfg.topics.filter(t => t.on)].some(l => l?.layer && !/^https?:/i.test(l.layer));
    if (usesMap || cfg.webMap) try {
      map = await getJson(cfg.portal.replace(/\/+$/, '') + '/sharing/rest/content/items/' + encodeURIComponent(cfg.webMap.trim()) + '/data', {});
      if (!map.operationalLayers) throw new Problem('This item is not a web map.');
      row.state = 'good'; row.count = flatten(map.operationalLayers).length;
    } catch (e) { row.why = e.message; if (usesMap) return null; }
    const [A, B] = await Promise.all([
      readLayer({ ...cfg.areas, need: 'First-due areas' }, map, null, report),
      cfg.boundary?.layer ? readLayer({ ...cfg.boundary, need: 'District boundary' }, map, null, report) : null]);
    if (!A) return null;
    if (A.type !== 'area') { report.find(r => r.need === 'First-due areas').state = 'bad'; report.find(r => r.need === 'First-due areas').why = 'This layer must hold polygons.'; return null; }
    const byId = new Map; for (const f of A.feats) { const id = stationNumber(f.n) || f.n; if (id) byId.set(id, [...(byId.get(id) || []), ...f.L]); }
    const gpz = [...byId].map(([id, L]) => area(id, L)).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    const esdLines = B?.type === 'area' ? B.feats.flatMap(f => f.L) : [], all = bounds(gpz.flatMap(g => g.L)), pad = ((cfg.nearMiles ?? 1) + .5) * MILE;
    const [w, n] = unproject([all[0] - pad, all[1] - pad]), [e, s] = unproject([all[2] + pad, all[3] + pad]), box = [w, s, e, n];
    const wanted = cfg.topics.filter(t => t.on);
    const [S, ...T] = await Promise.all([cfg.stations?.layer ? readLayer({ ...cfg.stations, need: 'Stations' }, map, box, report) : null, ...wanted.map(t => readLayer(t, map, box, report))]);
    if (S?.type === 'point') for (const f of S.feats) { const p = f.L[0][0], g = gpz.find(g => g.id === stationNumber(f.n)) || gpz.find(g => inside(g.L, ...p)); if (g && !g.s) g.s = p; }
    const same = Object.fromEntries(Object.entries(cfg.sameAs || {}).map(([k, v]) => [k.toLowerCase(), v])), skip = new Set((cfg.skip || []).map(s => s.toLowerCase()));
    const topics = wanted.map((t, i) => {
      const src = T[i]; if (!src) return { ...t, items: [] };
      const m = new Map;
      for (const f of src.feats) {
        const n = same[f.n.toLowerCase()] || f.n, k = n.toLowerCase(); if (!n || skip.has(k)) continue;
        // Two apartment sites can share a name; roads and neighborhoods with one name are one thing.
        const o = m.get(k); if (o && src.type !== 'point') o.L.push(...f.L); else if (!o) m.set(k, { n, type: src.type, L: [...f.L] });
      }
      const items = [...m.values()].map(finish); items.forEach(o => locate(o, gpz));
      return { ...t, type: src.type, items: items.filter(o => o.g.length || o.near.length) };
    });
    return { gpz, esd: path(esdLines, true), b: esdLines.length ? bounds(esdLines) : all, topics };
  }

  async function sample() {
    const m = await (await fetch('sample.json')).json(), keys = ['hw', 'main', 'maj', 'hood'];
    const topics = cfg.topics.slice(0, 4).map((t, i) => ({ ...t, type: i === 3 ? 'area' : 'line', items: m.topics[keys[i]].map(r => finish({ n: r.n, g: r.g, near: r.b, type: i === 3 ? 'area' : 'line', L: r.l.map(decode) })) }));
    const esd = m.esd.map(decode);
    return { sample: true, gpz: m.gpz.map(g => area(g.id, g.p.map(decode), g.s)), esd: path(esd, true), b: bounds(esd), topics };
  }

  async function load() {
    const c = await (await fetch('context.json')).json(), report = [];
    geo = c.geo; MILE = geo.s * 1609.34 / .8655;
    const useLive = !!(cfg.webMap || '').trim() || /^https?:/i.test(cfg.areas?.layer || '');
    const data = useLive ? await live(report) : await sample();
    if (data) {
      data.topics = data.topics.filter(t => t.items.length);
      for (const t of data.topics) for (const o of t.items) { o.topic = t; const p = o.type === 'point' ? o.L[0][0] : [(o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2]; o.x = p[0]; o.y = p[1]; }
      data.base = Object.fromEntries(Object.entries(c.base).map(([k, v]) => [k, path(v.map(decode))]));
      data.parks = path(c.parks.map(decode), true); data.water = path(c.water.map(decode), true); data.creek = path(c.creek.map(decode));
    }
    return { data, report };
  }
  return { load, inside, distance };
})();
