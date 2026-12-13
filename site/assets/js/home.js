'use strict';
SW.shell('home');

const PAGE = 30;
const state = {
  q: SW.param('q') || '',
  region: SW.param('r') || '',
  topic: SW.param('topic') || '',
  type: SW.param('type') || '',
  when: SW.param('when') || '168',
  saved: SW.param('saved') === '1',
  shown: PAGE,
};
let latest = [], archive = null, byId = new Map();

const feedEl = SW.$('#feed');
SW.bindSaves(feedEl, (id) => byId.get(id));

function setupFilters(idx) {
  const chips = SW.$('#region-chips');
  const regions = [['', 'All'], ...Object.entries(SW.REGION_SHORT).filter(([k]) => k !== 'world')];
  chips.innerHTML = regions.map(([id, label]) => `<button type="button" class="btn${state.region === id ? ' on' : ''}" data-r="${id}" aria-pressed="${state.region === id}">${SW.esc(label)}</button>`).join('');
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    state.region = b.dataset.r;
    SW.$$('[data-r]', chips).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    update();
  });
  SW.$('#topic').insertAdjacentHTML('beforeend', Object.entries(idx.topics || SW.TOPICS).map(([k, v]) => `<option value="${k}">${SW.esc(v)}</option>`).join(''));
  SW.$('#type').insertAdjacentHTML('beforeend', Object.entries(SW.TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''));
  SW.$('#q').value = state.q;
  SW.$('#topic').value = state.topic;
  SW.$('#type').value = state.type;
  SW.$('#when').value = state.when;
  let t;
  SW.$('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); update(); }, 200); });
  SW.$('#topic').addEventListener('change', (e) => { state.topic = e.target.value; update(); });
  SW.$('#type').addEventListener('change', (e) => { state.type = e.target.value; update(); });
  SW.$('#when').addEventListener('change', async (e) => { state.when = e.target.value; if (state.when === 'all') await loadArchive(idx); update(); });
  SW.$('#more').addEventListener('click', () => { state.shown += PAGE; render(); });
}

async function loadArchive(idx) {
  if (archive) return;
  SW.$('#mode').textContent = 'Loading the archive…';
  const months = Object.keys(idx.months || {}).sort().reverse();
  const all = await Promise.all(months.map((m) => SW.load(`data/archive/${m}.json`).then((d) => d.stories).catch(() => [])));
  archive = all.flat();
  for (const s of archive) if (!byId.has(s.id)) byId.set(s.id, s);
  SW.$('#mode').textContent = '';
}

function filtered() {
  let list;
  if (state.saved) list = Object.values(SW.saved()).sort((a, b) => b.published.localeCompare(a.published));
  else if (state.when === 'all' && archive) list = archive;
  else {
    const cutoff = Date.now() - Number(state.when) * 36e5;
    list = latest.filter((s) => Date.parse(s.published) >= cutoff);
  }
  return list.filter((s) =>
    (!state.region || s.regions.includes(state.region)) &&
    (!state.topic || (s.topics || []).includes(state.topic)) &&
    (!state.type || s.type === state.type || (s.also || []).some((a) => a.type === state.type)) &&
    SW.matches(s, state.q));
}

function update() {
  state.shown = PAGE;
  SW.setParams({ q: state.q, r: state.region, topic: state.topic, type: state.type, when: state.when === '168' ? '' : state.when, saved: state.saved ? '1' : '' });
  render();
}

function render() {
  const list = filtered();
  const label = state.saved ? 'saved in this browser' : state.when === 'all' ? 'in the archive' : `in the last ${state.when === '24' ? '24 hours' : state.when === '72' ? '3 days' : '7 days'}`;
  SW.$('#count').textContent = `${SW.fmtNum(list.length)} ${list.length === 1 ? 'story' : 'stories'} ${label}`;
  if (state.saved) SW.$('#mode').innerHTML = '<a class="link" href="index.html">← Back to all stories</a>';
  feedEl.innerHTML = list.length
    ? list.slice(0, state.shown).map((s) => SW.storyHTML(s, { q: state.q })).join('')
    : `<div class="empty">${state.saved ? 'Nothing saved yet. Use the bookmark button on any story to keep it here.' : 'No stories match these filters.'}</div>`;
  SW.$('#more').hidden = list.length <= state.shown;
}

function renderLead() {
  const day = latest.filter((s) => Date.now() - Date.parse(s.published) < 36 * 36e5);
  const ranked = [...(day.length >= 5 ? day : latest)].sort((a, b) => SW.leadScore(b) - SW.leadScore(a));
  // India first: the top story is the biggest India story, if there is one.
  const lead = ranked.find((s) => s.regions[0] === 'india') || ranked[0];
  const rest = ranked.filter((s) => s !== lead);
  if (!lead) { SW.$('#lead').innerHTML = '<div class="empty">No stories yet. The first hourly update will fill this page.</div>'; return; }
  // Pick "also leading" stories from different regions where possible.
  const picks = [], used = new Set(lead.regions);
  for (const s of rest) { if (picks.length >= 3) break; if (!s.regions.some((r) => used.has(r))) { picks.push(s); s.regions.forEach((r) => used.add(r)); } }
  for (const s of rest) { if (picks.length >= 3) break; if (!picks.includes(s)) picks.push(s); }
  const seen = new Set();
  SW.$('#lead').innerHTML = `
    <div data-id="${SW.esc(lead.id)}">
      <div class="kicker">Top story · ${SW.esc(SW.REGIONS[lead.regions[0]] || 'World')}</div>
      <h1><a href="${SW.esc(lead.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(lead.title)}</a></h1>
      ${lead.summary ? `<p class="sum">${SW.gloss(lead.summary, seen)}</p>` : ''}
      <div class="meta">${SW.typeTag(lead.type)}<span class="src">${SW.esc(lead.source)}</span><span>${SW.esc(SW.timeAgo(lead.published))}</span>${lead.also.length ? `<span>· ${lead.also.length + 1} outlets: ${lead.also.slice(0, 4).map((a) => SW.esc(a.source)).join(', ')}${lead.also.length > 4 ? '…' : ''}</span>` : ''}</div>
    </div>
    <div class="also-leading"><div class="label">Also leading</div>
      ${picks.map((s) => `<div class="item"><div class="meta">${SW.typeTag(s.type)}<span class="src">${SW.esc(s.source)}</span>${SW.regionTags(s.regions)}</div><h3><a href="${SW.esc(s.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(s.title)}</a></h3></div>`).join('')}
    </div>`;
}

function renderSidebar(idx, radar) {
  SW.$('#trending').innerHTML = (idx.trending || []).slice(0, 8).map((t) => {
    const d = t.count - t.prev;
    return `<div class="row"><a href="index.html?q=${encodeURIComponent(t.term)}">${SW.esc(t.term)}</a><span><span class="n">${t.count}</span> <span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '–'}</span></span></div>`;
  }).join('') || '<p class="note">Not enough data yet.</p>';

  const counts = {};
  for (const s of latest) for (const r of s.regions) counts[r] = (counts[r] || 0) + 1;
  const max = Math.max(1, ...Object.values(counts));
  SW.$('#by-region').innerHTML = Object.keys(SW.REGIONS).filter((r) => r !== 'world').map((r) => `<div class="bar-row"><a href="region.html?r=${r}">${SW.esc(SW.REGION_SHORT[r])}</a><div class="track"><div class="fill" style="width:${(counts[r] || 0) / max * 100}%"></div></div><span class="n">${counts[r] || 0}</span></div>`).join('');

  const recent = radar.companies.filter((c) => c.lastSeen).slice(0, 4);
  SW.$('#radar-card').innerHTML = recent.length
    ? recent.map((c) => `<div class="row"><span>${SW.esc(c.name)}${!c.known ? ' <span class="status-pill" style="color:var(--green)">NEW</span>' : ''}</span><span class="n">${SW.esc(SW.timeAgo(c.lastSeen))}</span></div>`).join('')
    : '<p>No company mentions yet.</p>';
}

(async () => {
  try {
    const [idx, data, radar] = await Promise.all([SW.data('index.json'), SW.data('latest.json'), SW.data('radar.json').catch(() => ({ companies: [] }))]);
    latest = data.stories;
    for (const s of latest) byId.set(s.id, s);
    await SW.glossaryReady;
    setupFilters(idx);
    renderLead();
    renderSidebar(idx, radar);
    if (state.when === 'all') await loadArchive(idx);
    render();
  } catch (e) {
    SW.$('#lead').innerHTML = `<div class="empty">Couldn't load stories (${SW.esc(e.message)}). If you opened this file directly, run <code>npm run serve</code> instead.</div>`;
  }
})();
