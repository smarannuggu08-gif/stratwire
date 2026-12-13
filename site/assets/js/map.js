'use strict';
SW.shell('map');

const REGION_COLOR = { india: '--accent', pakafg: '--pink', ukraine: '--blue', china: '--red', mideast: '--teal' };
const cssVar = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
let spots = [], selected = null, layer, map;
const byId = new Map();

function storiesFor(h, stories) {
  const res = h.terms.map((t) => new RegExp(`(?<![\\w-])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, t === t.toUpperCase() && t.length <= 4 ? '' : 'i'));
  return stories.filter((s) => { const text = s.title + ' ' + (s.summary || ''); return res.some((re) => re.test(text)); });
}

function select(id, pan = true) {
  selected = spots.find((h) => h.id === id);
  if (!selected) return;
  SW.$$('#list button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
  SW.$('#panel').innerHTML = `<div class="section-title"><h2>${SW.esc(selected.name)}</h2><span class="label">${selected.stories.length} stories</span></div>
    <p>${SW.esc(selected.about)}</p>
    <div id="spot-stories">${selected.stories.slice(0, 8).map((s) => SW.storyHTML(s, { summary: false })).join('') || '<p class="note">No stories this week.</p>'}</div>
    ${selected.stories.length > 8 ? `<a class="link" href="index.html?q=${encodeURIComponent(selected.terms[0])}">All ${selected.stories.length} stories →</a>` : ''}`;
  if (pan && map) map.flyTo([selected.lat, selected.lon], Math.max(map.getZoom(), 4), { duration: 0.6 });
  draw();
}

function draw() {
  if (!map) return;
  if (layer) layer.remove();
  layer = L.layerGroup().addTo(map);
  const max = Math.max(1, ...spots.map((h) => h.stories.length));
  for (const h of spots) {
    const color = cssVar(REGION_COLOR[h.region] || '--muted');
    const n = h.stories.length;
    const m = L.circleMarker([h.lat, h.lon], {
      radius: 6 + Math.sqrt(n / max) * 26,
      color, weight: h === selected ? 3 : 1.5, fillColor: color, fillOpacity: n ? 0.35 : 0.08, opacity: n ? 1 : 0.5,
      keyboard: true, title: `${h.name}: ${n} stories`,
    }).addTo(layer);
    m.bindTooltip(`<b>${SW.esc(h.name)}</b><br>${n} stories this week`, { direction: 'top' });
    m.on('click', () => select(h.id, false));
  }
}

// Standard OpenStreetMap tiles (free, no key). In dark mode a CSS filter darkens them (see map.html).
function tiles() {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 10, minZoom: 2, className: 'osm-tiles',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
}

(async () => {
  const [hs, latest] = await Promise.all([SW.data('hotspots.json'), SW.data('latest.json')]);
  await SW.glossaryReady;
  spots = hs.hotspots.map((h) => ({ ...h, stories: storiesFor(h, latest.stories) }));
  latest.stories.forEach((s) => byId.set(s.id, s));
  SW.bindSaves(SW.$('#panel'), (id) => byId.get(id));

  const sorted = [...spots].sort((a, b) => b.stories.length - a.stories.length);
  SW.$('#list').innerHTML = sorted.map((h) => `<button type="button" data-id="${h.id}" aria-pressed="false"><span><span class="rtag ${h.region}" style="margin-right:8px">●</span>${SW.esc(h.name)}</span><span class="n">${h.stories.length}</span></button>`).join('');
  SW.$('#list').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) select(b.dataset.id); });
  SW.$('#legend').innerHTML = Object.entries(REGION_COLOR).map(([r, v]) => `<span><i style="background:var(${v})"></i>${SW.esc(SW.REGIONS[r])}</span>`).join('');

  if (window.L) {
    map = L.map('map', { worldCopyJump: true, zoomSnap: 0.5 }).setView([30, 70], 3);
    let base = tiles().addTo(map);
    SW.$$('[data-theme-btn]').forEach((b) => b.addEventListener('click', () => { base.remove(); base = tiles().addTo(map); draw(); }));
    draw();
  } else {
    SW.$('#map').innerHTML = '<div class="empty">The map library could not load. The list on the right still works.</div>';
  }
  const first = SW.param('h') || sorted[0]?.id;
  if (first) select(first, false);
})().catch((e) => { SW.$('#panel').innerHTML = `<div class="empty">Couldn't load (${SW.esc(e.message)}).</div>`; });
