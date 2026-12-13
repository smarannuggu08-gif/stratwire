'use strict';
SW.shell('compare');

const PRESETS = [['India vs Pakistan', 'in', 'pk'], ['India vs China', 'in', 'cn'], ['USA vs China', 'us', 'cn'], ['Russia vs Ukraine', 'ru', 'ua'], ['China vs Japan', 'cn', 'jp'], ['India vs South Korea', 'in', 'kr']];
const COLOR_A = 'var(--accent)', COLOR_B = 'var(--blue)';
const statusColor = (s) =>
  /ORDER|DELIVER|ENTERING|INDUCT|PRODUCTION|TRIALS|FITTING|LAUNCHED/.test(s) ? 'var(--green)'
  : /CONSTRUCTION|BUILT|BUILDING|APPROVED|TALKS|LOCAL|REFURB|INTENT/.test(s) ? 'var(--accent)'
  : /DEVELOPMENT|PROTOTYPE|TESTING|UNVEILED/.test(s) ? 'var(--purple)' : 'var(--muted)';

let D, eqIds = new Set();
const st = { a: SW.param('a') || 'in', b: SW.param('b') || 'cn', cat: SW.param('cat') || 'carriers' };

const sum = (K, c) => (c === 'nuclear' ? K.nukes : (K.inService[c] || []).reduce((t, x) => t + (x[1] || 0), 0));
const fmt = (n) => '~' + Number(n).toLocaleString('en-US');

function nameCell(name, id) {
  return id && eqIds.has(id) ? `<a href="equipment.html?id=${encodeURIComponent(id)}">${SW.esc(name)}</a>` : `<span>${SW.esc(name)}</span>`;
}

function render() {
  if (!D.countries[st.a]) st.a = 'in';
  if (!D.countries[st.b]) st.b = 'cn';
  const A = D.countries[st.a], B = D.countries[st.b];
  SW.setParams({ a: st.a, b: st.b, cat: st.cat });
  SW.$('#a').value = st.a; SW.$('#b').value = st.b;
  document.title = `${A.name} vs ${B.name} · Compare arsenals · StratWire`;

  SW.$('#presets').innerHTML = PRESETS.map(([l, x, y]) => `<button type="button" class="btn${st.a === x && st.b === y ? ' on' : ''}" data-a="${x}" data-b="${y}">${SW.esc(l)}</button>`).join('');

  // Summary table
  const coming = (K, c) => { const n = (K.pipeline[c] || []).length; return n ? `+${n} in pipeline` : ''; };
  const rows = [
    { label: 'Defence budget', unit: 'USD billion, 2024 (SIPRI)', x: A.budget, y: B.budget },
    { label: 'Active personnel', unit: 'thousands', x: A.personnel, y: B.personnel },
    ...D.categories.map((c) => ({ id: c.id, label: c.label, unit: c.unit, x: sum(A, c.id), y: sum(B, c.id), ca: coming(A, c.id), cb: coming(B, c.id) })),
  ];
  SW.$('#table').innerHTML = `<thead><tr><th scope="col" style="width:30%">Category · click for details</th><th scope="col" style="width:15%;text-align:right;color:${COLOR_A};font-family:var(--sans);font-size:15px;letter-spacing:0">${SW.esc(A.name)}</th><th scope="col" style="width:40%"><span class="sr-only">Comparison</span></th><th scope="col" style="width:15%;color:${COLOR_B};font-family:var(--sans);font-size:15px;letter-spacing:0">${SW.esc(B.name)}</th></tr></thead><tbody>${rows.map((r) => {
    const m = Math.max(r.x, r.y) || 1, on = r.id && r.id === st.cat;
    const head = r.id
      ? `<button type="button" class="cat-btn" data-cat="${r.id}" aria-pressed="${on}"><span><b>${SW.esc(r.label)}</b><small>${SW.esc(r.unit)}</small></span><span class="cue">${on ? 'SHOWN BELOW ↓' : 'DETAILS →'}</span></button>`
      : `<div class="cat-plain" style="min-height:44px;display:flex;flex-direction:column;justify-content:center"><b>${SW.esc(r.label)}</b><small>${SW.esc(r.unit)}</small></div>`;
    return `<tr class="${on ? 'on' : ''}"><th scope="row" style="text-align:left;font-weight:500">${head}</th>
      <td style="text-align:right"><div class="num${r.x > r.y ? ' win' : ''}">${fmt(r.x)}</div><div class="coming">${r.ca || ''}</div></td>
      <td><div class="duel"><div class="half l"><div style="width:${(r.x / m) * 100}%;background:${COLOR_A}"></div></div><div class="mid"></div><div class="half"><div style="width:${(r.y / m) * 100}%;background:${COLOR_B}"></div></div></div></td>
      <td><div class="num${r.y > r.x ? ' win' : ''}">${fmt(r.y)}</div><div class="coming">${r.cb || ''}</div></td></tr>`;
  }).join('')}</tbody>`;

  // Category chips
  const chips = [...D.categories.map((c) => [c.id, c.label]), ['pipeline', 'All upcoming acquisitions']];
  SW.$('#chips').innerHTML = chips.map(([id, label]) => `<button type="button" class="btn${id === 'pipeline' ? ' green' : ' accent'}${id === st.cat ? ' on' : ''}" data-cat="${id}">${SW.esc(label)}</button>`).join('');

  // Detail panel
  const isPipe = st.cat === 'pipeline';
  const C = isPipe
    ? { label: 'Upcoming acquisitions', explain: 'Everything on order, under construction, in development or planned, across all categories. Green: on order or delivering. Amber: being built or in negotiation. Purple: in development or testing. Grey: planned or only reported.' }
    : D.categories.find((c) => c.id === st.cat) || D.categories[0];
  SW.$('#detail-title').textContent = `${C.label}: ${A.name} vs ${B.name}`;
  SW.$('#explain').innerHTML = SW.gloss(C.explain);
  SW.$('#terms').hidden = !C.terms;
  SW.$('#terms').innerHTML = (C.terms || []).map(([k, v]) => `<div><b>${SW.esc(k)}</b>${SW.esc(v)}</div>`).join('');

  const side = (K, color) => {
    const pipe = isPipe ? D.categories.flatMap((c) => (K.pipeline[c.id] || []).map((p) => [...p.slice(0, 4), c.label, p[4]])) : (K.pipeline[st.cat] || []).map((p) => [...p.slice(0, 4), '', p[4]]);
    const items = isPipe ? [] : K.inService[st.cat] || [];
    const note = (K.notes || {})[st.cat];
    const total = isPipe ? `${pipe.length} programmes` : `${fmt(sum(K, st.cat))} in service`;
    return `<div class="side"><div class="side-head" style="border-color:${color}"><h3>${SW.esc(K.name)}</h3><span class="mono" style="color:${color};font-size:14px">${total}</span></div>
      ${isPipe ? '' : `<div class="label" style="padding-top:12px">In service</div>
      ${items.map(([name, n, tag, info, id]) => `<div class="unit"><div class="q" style="color:${color}">${n === null ? '—' : '×' + Number(n).toLocaleString('en-US')}</div><div style="min-width:0"><div class="nm">${nameCell(name, id)}<span class="tag">${SW.esc(tag)}</span></div><div class="info">${SW.gloss(info)}</div></div></div>`).join('')}
      ${items.length ? '' : `<div class="unit"><em class="muted">${SW.esc(note || 'None in service.')}</em></div>`}`}
      <div class="label" style="padding-top:16px;color:var(--green)">In the pipeline · on order, being built or planned</div>
      ${pipe.map(([name, q, status, info, cat, id]) => `<div class="unit pipe"><div class="q">${SW.esc(q)}</div><div style="min-width:0"><div class="nm">${nameCell(name, id)}<span class="status-pill" style="color:${statusColor(status)}">${SW.esc(status)}</span>${cat ? `<span class="note">${SW.esc(cat)}</span>` : ''}</div><div class="info">${SW.gloss(info)}</div></div></div>`).join('')}
      ${pipe.length ? '' : '<div class="unit"><em class="muted">Nothing announced.</em></div>'}
    </div>`;
  };
  SW.$('#sides').innerHTML = side(A, COLOR_A) + side(B, COLOR_B);
}

(async () => {
  const [arsenal, equipment] = await Promise.all([SW.data('arsenal.json'), SW.data('equipment.json').catch(() => ({ items: [] }))]);
  await SW.glossaryReady;
  D = arsenal;
  eqIds = new Set(equipment.items.map((e) => e.id));
  const opts = Object.entries(D.countries).sort((x, y) => y[1].budget - x[1].budget).map(([id, c]) => `<option value="${id}">${SW.esc(c.name)}</option>`).join('');
  SW.$('#a').innerHTML = opts; SW.$('#b').innerHTML = opts;
  SW.$('#sources').textContent = `${D.sources} Figures as of ${D.asOf}.`;
  SW.$('#a').addEventListener('change', (e) => { st.a = e.target.value; render(); });
  SW.$('#b').addEventListener('change', (e) => { st.b = e.target.value; render(); });
  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-a]');
    if (p) { st.a = p.dataset.a; st.b = p.dataset.b; render(); return; }
    const c = e.target.closest('[data-cat]');
    if (c) {
      st.cat = c.dataset.cat; render();
      if (c.closest('#table')) SW.$('#detail-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  render();
})();
