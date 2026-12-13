'use strict';
SW.shell('industry');

const CAT_LABELS = { drones: 'Drones', 'small-arms': 'Small arms & ammo', optronics: 'Optics & sensors', space: 'Space', 'counter-drone': 'Counter-drone', maritime: 'Maritime', electronics: 'Electronics', simulation: 'Simulation', armour: 'Armour', propulsion: 'Propulsion', autonomy: 'Autonomy & AI' };
const WEEK = 7 * 864e5;
const st = { cat: '', shown: 15 };
let radar, deals = [];
const byId = new Map();

function storyLink(r) {
  return r ? `<a href="${SW.esc(r.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(r.title)}</a> · ${SW.esc(r.source)}, ${SW.esc(SW.timeAgo(r.published))}` : '';
}

function renderDir() {
  const known = radar.companies.filter((c) => c.known && (!st.cat || c.category === st.cat))
    .sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || '') || a.name.localeCompare(b.name));
  SW.$('#dir-count').textContent = `${known.length} companies`;
  SW.$('#dir').innerHTML = known.map((c) => `<div class="co">
      <div><h3>${SW.esc(c.name)}</h3><div class="d">${SW.esc(c.desc)}</div></div>
      <div class="note" style="text-align:right">${SW.esc(c.city)}<br>${SW.esc(CAT_LABELS[c.category] || c.category)}${c.listed ? ' · <span class="status-pill" style="color:var(--blue)">LISTED</span>' : ''}</div>
      <div class="last">${c.recent && c.recent[0] ? `Latest: ${storyLink(c.recent[0])}` : 'No news mentions yet.'}</div>
    </div>`).join('');
}

function renderDeals() {
  SW.$('#deals').innerHTML = deals.length ? deals.slice(0, st.shown).map((s) => SW.storyHTML(s)).join('') : '<div class="empty">No industry stories this week.</div>';
  SW.$('#more').hidden = deals.length <= st.shown;
}

(async () => {
  const [r, latest, budgets] = await Promise.all([SW.data('radar.json'), SW.data('latest.json'), SW.data('budgets.json')]);
  await SW.glossaryReady;
  radar = r;
  const fresh = radar.companies.filter((c) => !c.known && (c.startupHits > 0 || c.mentions > 1));
  const thisWeek = fresh.filter((c) => Date.now() - Date.parse(c.firstSeen) < WEEK);
  deals = latest.stories.filter((s) => (s.topics || []).some((t) => t === 'industry' || t === 'procurement'));
  deals.forEach((s) => byId.set(s.id, s));
  SW.bindSaves(SW.$('#deals'), (id) => byId.get(id));

  const mentioned = radar.companies.filter((c) => c.lastSeen && Date.now() - Date.parse(c.lastSeen) < WEEK).length;
  SW.$('#stats').innerHTML = [
    [radar.companies.filter((c) => c.known).length + fresh.length, 'companies tracked'],
    [thisWeek.length, 'new this week'],
    [mentioned, 'in the news this week'],
    [deals.length, 'industry & deal stories'],
  ].map(([v, l]) => `<div><div class="v">${SW.fmtNum(v)}</div><div class="label">${l}</div></div>`).join('');

  SW.$('#new').innerHTML = fresh.length
    ? fresh.slice(0, 12).map((c) => `<div class="item"><div class="meta"><span class="status-pill" style="color:var(--green)">NEW · UNVERIFIED</span><span>first seen ${SW.esc(SW.timeAgo(c.firstSeen))}</span>${c.mentions > 1 ? `<span>· ${c.mentions} mentions</span>` : ''}</div><h3 style="font-size:20px;margin:4px 0">${SW.esc(c.name)}</h3><div class="note">${storyLink(c.firstStory || c.recent[0])}</div></div>`).join('')
    : '<p class="muted" style="margin:0">No new companies spotted yet. They appear here as soon as one turns up in the news.</p>';

  const cats = [...new Set(radar.companies.filter((c) => c.known).map((c) => c.category))];
  SW.$('#cats').innerHTML = [['', 'All'], ...cats.map((c) => [c, CAT_LABELS[c] || c])].map(([id, l]) => `<button type="button" class="btn${st.cat === id ? ' on' : ''}" data-c="${id}">${SW.esc(l)}</button>`).join('');
  SW.$('#cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    st.cat = b.dataset.c;
    SW.$$('[data-c]').forEach((x) => x.classList.toggle('on', x === b));
    renderDir();
  });
  SW.$('#more').addEventListener('click', () => { st.shown += 15; renderDeals(); });
  renderDir();
  renderDeals();

  const max = Math.max(...budgets.rows.map((x) => x[1]));
  SW.$('#bud-year').textContent = `${budgets.year} · USD bn`;
  SW.$('#budgets').innerHTML = `<thead><tr><th>Country</th><th class="num">$bn</th><th class="num">% GDP</th></tr></thead><tbody>${budgets.rows.map(([c, v, g]) => `<tr class="${c === 'India' ? 'hl' : ''}"><td>${SW.esc(c)}<div style="height:4px;margin-top:4px;background:var(--accent);opacity:.7;width:${Math.max(1, (v / max) * 100)}%"></div></td><td class="num">${v}</td><td class="num">${g}</td></tr>`).join('')}</tbody>`;
  SW.$('#bud-source').textContent = budgets.source;
  SW.$('#bud-notes').innerHTML = budgets.notes.map(([c, t]) => `<p><b>${SW.esc(c)}.</b> ${SW.esc(t)}</p>`).join('');
})().catch((e) => { SW.$('#dir').innerHTML = `<div class="empty">Couldn't load (${SW.esc(e.message)}).</div>`; });
