'use strict';
SW.shell('equipment');
const main = SW.$('#main');

function listView(items) {
  document.title = 'Equipment · StratWire';
  const groups = {};
  for (const e of items) (groups[e.group] ||= []).push(e);
  main.innerHTML = `<div class="page-head"><div class="kicker">Equipment</div><h1>Ships, submarines and aircraft</h1><p>Key facts, a timeline and the latest news for major weapons systems. Pages are linked from Compare arsenals.</p></div>
    ${Object.entries(groups).map(([g, list]) => `<div class="section-title" style="margin-top:24px"><h2>${SW.esc(g)}</h2></div><div class="eq-list">${list.map((e) => `<a href="equipment.html?id=${encodeURIComponent(e.id)}"><b>${SW.esc(e.name)}</b><span>${SW.esc(e.country)} · ${SW.esc(e.kind)}</span></a>`).join('')}</div>`).join('')}`;
}

function detailView(e, items, stories) {
  document.title = `${e.name} · StratWire`;
  const seen = new Set();
  const terms = e.terms.map((t) => t.toLowerCase());
  const news = stories.filter((s) => { const h = (s.title + ' ' + (s.summary || '')).toLowerCase(); return terms.some((t) => h.includes(t)); }).slice(0, 12);
  const byId = new Map(news.map((s) => [s.id, s]));
  main.innerHTML = `
    <div class="page-head">
      <div class="kicker"><a href="equipment.html" style="color:inherit">Equipment</a> · ${SW.esc(e.country)} · ${SW.esc(e.kind)}</div>
      <h1>${SW.esc(e.name)}</h1>
      <p>${SW.gloss(e.summary, seen)}</p>
    </div>
    <div class="glance">${e.glance.map(([v, l]) => `<div><div class="v">${SW.esc(v)}</div><div class="label">${SW.esc(l)}</div></div>`).join('')}</div>
    <div class="grid-main">
      <div>
        <div class="section-title"><h2>Specifications</h2></div>
        <table class="data-table spec"><tbody>${e.specs.map(([k, v]) => `<tr><th scope="row">${SW.esc(k)}</th><td>${SW.gloss(v, seen)}</td></tr>`).join('')}</tbody></table>
        <div class="section-title" style="margin-top:32px"><h2>In the news</h2><span class="label">Last 7 days</span></div>
        <div id="news">${news.length ? news.map((s) => SW.storyHTML(s)).join('') : '<div class="empty">No stories mention it in the last 7 days.</div>'}</div>
      </div>
      <aside class="sidebar">
        <section class="card"><div class="section-title"><h2>Timeline</h2></div><ol class="timeline">${e.timeline.map(([y, t]) => `<li><div class="y">${SW.esc(y)}</div>${SW.esc(t)}</li>`).join('')}</ol></section>
        <section class="card"><div class="section-title"><h2>Compare with</h2></div>${(e.similar || []).map((id) => items.find((x) => x.id === id)).filter(Boolean).map((x) => `<div class="row"><a href="equipment.html?id=${encodeURIComponent(x.id)}">${SW.esc(x.name)}</a><span class="n">${SW.esc(x.country)}</span></div>`).join('')}<a class="link" href="compare.html">Compare whole arsenals →</a></section>
        <section class="card"><div class="section-title"><h2>Source labels</h2></div><p>${Object.entries(SW.TYPES).map(([k, v]) => SW.typeTag(k)).join(' ')}</p><p class="note">Official: government and military releases. Wire: agencies such as Reuters and PTI. News: newspapers and websites. Analysis: think tanks and explainers. Opinion: columns and editorials.</p></section>
        <p class="note">Figures are approximate, from public sources. Hover or tap underlined terms for a short explanation.</p>
      </aside>
    </div>`;
  SW.bindSaves(SW.$('#news'), (id) => byId.get(id));
}

(async () => {
  const [eq, latest] = await Promise.all([SW.data('equipment.json'), SW.data('latest.json').catch(() => ({ stories: [] }))]);
  await SW.glossaryReady;
  const id = SW.param('id');
  const e = eq.items.find((x) => x.id === id);
  if (e) detailView(e, eq.items, latest.stories); else listView(eq.items);
})().catch((err) => { main.innerHTML = `<div class="empty">Couldn't load (${SW.esc(err.message)}).</div>`; });
