'use strict';
const R = SW.REGIONS[SW.param('r')] && SW.param('r') !== 'world' ? SW.param('r') : 'india';
SW.shell(R);

const BLURBS = {
  india: 'Army, Navy and Air Force, procurement and indigenous programmes, space and missiles, and defence policy.',
  pakafg: "Pakistan's military and security, the Afghan Taliban, the TTP and Baloch insurgencies, and the Durand Line.",
  ukraine: 'The war in Ukraine: front lines, strikes, weapons deliveries and diplomacy.',
  china: 'The PLA, Taiwan, the South and East China Seas, the Korean peninsula and the wider Indo-Pacific.',
  mideast: 'Israel, Gaza and Lebanon, Iran, the Houthis and Red Sea shipping, Syria and the Gulf.',
};
const TOPICS_FOR = {
  india: ['army', 'navy', 'airforce', 'procurement', 'missiles', 'policy', 'industry'],
  default: ['conflict', 'army', 'navy', 'airforce', 'missiles', 'procurement', 'policy'],
};
const COUNTRIES = { india: ['in'], pakafg: ['pk'], ukraine: ['ua', 'ru'], china: ['cn', 'jp', 'kr'], mideast: ['il', 'tr'] };

document.title = `${SW.REGIONS[R]} · StratWire`;
SW.$('#kicker').textContent = R === 'india' ? 'Region · India first' : 'Region';
SW.$('#title').textContent = SW.REGIONS[R];
SW.$('#blurb').textContent = BLURBS[R];

const PAGE = 25;
const state = { topic: SW.param('topic') || '', q: '', type: '', shown: PAGE };
let stories = [];
const byId = new Map();
SW.bindSaves(SW.$('#feed'), (id) => byId.get(id));

function render() {
  const list = stories.filter((s) => (!state.topic || (s.topics || []).includes(state.topic)) && (!state.type || s.type === state.type) && SW.matches(s, state.q));
  SW.$('#count').textContent = `${SW.fmtNum(list.length)} stories in the last 7 days`;
  SW.$('#feed').innerHTML = list.length ? list.slice(0, state.shown).map((s) => SW.storyHTML(s, { q: state.q })).join('') : '<div class="empty">No stories match.</div>';
  SW.$('#more').hidden = list.length <= state.shown;
}

(async () => {
  const [idx, latest, arsenal] = await Promise.all([SW.data('index.json'), SW.data('latest.json'), SW.data('arsenal.json').catch(() => null)]);
  await SW.glossaryReady;
  stories = latest.stories.filter((s) => s.regions.includes(R));
  stories.forEach((s) => byId.set(s.id, s));

  // Stats
  const outlets = new Set(stories.flatMap((s) => [s.source, ...(s.also || []).map((a) => a.source)]));
  const day = stories.filter((s) => Date.now() - Date.parse(s.published) < 864e5).length;
  const official = stories.filter((s) => s.type === 'official' || (s.also || []).some((a) => a.type === 'official')).length;
  SW.$('#stats').innerHTML = [
    [day, 'stories in 24 hours'], [stories.length, 'stories in 7 days'], [outlets.size, 'outlets reporting'], [official, 'official releases'],
  ].map(([v, l]) => `<div><div class="v">${SW.fmtNum(v)}</div><div class="label">${l}</div></div>`).join('');

  // Tabs
  const topics = TOPICS_FOR[R] || TOPICS_FOR.default;
  const tabs = SW.$('#tabs');
  tabs.innerHTML = [['', 'All'], ...topics.map((t) => [t, (idx.topics || SW.TOPICS)[t] || t])].map(([id, label]) => `<button role="tab" type="button" data-t="${id}" aria-selected="${state.topic === id}">${SW.esc(label)}</button>`).join('');
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    state.topic = b.dataset.t; state.shown = PAGE;
    SW.$$('[data-t]', tabs).forEach((x) => x.setAttribute('aria-selected', x === b));
    SW.setParams({ topic: state.topic });
    render();
  });
  SW.$('#type').insertAdjacentHTML('beforeend', Object.entries(SW.TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''));
  let t;
  SW.$('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); state.shown = PAGE; render(); }, 200); });
  SW.$('#type').addEventListener('change', (e) => { state.type = e.target.value; state.shown = PAGE; render(); });
  SW.$('#more').addEventListener('click', () => { state.shown += PAGE; render(); });
  render();

  // 30-day bars
  const days = Object.entries(idx.daily || {});
  const max = Math.max(1, ...days.map(([, d]) => d[R] || 0));
  SW.$('#spark').innerHTML = days.map(([date, d]) => `<div style="height:${((d[R] || 0) / max) * 100}%" title="${SW.esc(SW.fmtDate(date + 'T12:00:00Z', { day: 'numeric', month: 'short' }))}: ${d[R] || 0} stories"></div>`).join('');
  if (days[0]) SW.$('#ax-start').textContent = SW.fmtDate(days[0][0] + 'T12:00:00Z', { day: 'numeric', month: 'short' });

  // Sources
  const src = (idx.topSources || {})[R] || [];
  SW.$('#sources').innerHTML = src.length ? src.map(([name, n]) => `<div class="row"><span>${SW.esc(name)}</span><span class="n">${n}</span></div>`).join('') : '<p class="note">Not enough data yet.</p>';

  // Pipeline box
  const codes = (COUNTRIES[R] || []).filter((c) => arsenal && arsenal.countries[c]);
  if (codes.length) {
    const c = arsenal.countries[codes[0]];
    const items = Object.entries(c.pipeline || {}).flatMap(([cat, list]) => list.map((p) => ({ name: p[0], qty: p[1], cat }))).filter((p) => p.qty && p.qty !== '—').slice(0, 6);
    if (items.length) {
      SW.$('#pipe-card').hidden = false;
      SW.$('#pipe-title').textContent = `${c.name}'s pipeline`;
      SW.$('#pipe').innerHTML = items.map((p) => `<div class="row"><span>${SW.esc(p.name)}</span><span class="n" style="color:var(--green)">${SW.esc(p.qty)}</span></div>`).join('');
      SW.$('#pipe-link').href = `compare.html?a=${codes[0]}&b=${codes[0] === 'in' ? 'cn' : 'in'}&cat=pipeline`;
    }
  }

  SW.$('#related').innerHTML = Object.keys(SW.REGIONS).filter((r) => r !== R && r !== 'world').map((r) => {
    const n = latest.stories.filter((s) => s.regions.includes(r)).length;
    return `<div class="row"><a href="region.html?r=${r}">${SW.esc(SW.REGIONS[r])}</a><span class="n">${n}</span></div>`;
  }).join('');
})().catch((e) => { SW.$('#feed').innerHTML = `<div class="empty">Couldn't load stories (${SW.esc(e.message)}).</div>`; });
