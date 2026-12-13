'use strict';
SW.shell('digest');

let D, tab = '';

function rankHTML(s, i) {
  return `<article class="rank"><div class="no">${i + 1}</div><div>
    <div class="meta">${SW.typeTag(s.type)}<span class="src">${SW.esc(s.source)}</span><span>${SW.esc(SW.fmtDate(s.published, { weekday: 'short', day: 'numeric', month: 'short' }))}</span>${SW.regionTags(s.regions)}</div>
    <h3><a href="${SW.esc(s.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(s.title)}</a></h3>
    ${s.summary ? `<p class="sum">${SW.gloss(s.summary)}</p>` : ''}
    <div class="srcs">${s.sources > 1 ? `Reported by ${s.sources} outlets: ${[s.source, ...s.also.map((a) => a.source)].slice(0, 6).map(SW.esc).join(', ')}${s.sources > 6 ? '…' : ''}` : 'Single source'}</div>
  </div></article>`;
}

function renderList() {
  const list = tab ? D.byRegion[tab] || [] : D.top;
  SW.$('#top-list').innerHTML = list.length ? list.map(rankHTML).join('') : '<div class="empty">No stories for this region this week.</div>';
}

(async () => {
  const idx = await SW.data('digests/index.json');
  if (!idx.digests.length) { SW.$('#top-list').innerHTML = '<div class="empty">The first digest is published on Sunday.</div>'; return; }
  const want = SW.param('w') || idx.digests[0].id;
  D = await SW.data(`digests/${want}.json`).catch(() => SW.data(`digests/${idx.digests[0].id}.json`));
  await SW.glossaryReady;

  const n = idx.digests.length - idx.digests.findIndex((d) => d.id === D.id);
  SW.$('#issue').textContent = `Weekly digest · Issue ${n} · ${D.id}`;
  // Dates like "2026-12-07" are calendar days: read them at midday UTC so no timezone shifts them.
  const f = (d) => SW.fmtDate(d + 'T12:00:00Z', { day: 'numeric', month: 'short', year: 'numeric' });
  const partial = Date.now() < Date.parse(D.to + 'T23:59:59Z');
  SW.$('#range').textContent = `${f(D.from)} – ${f(D.to)}. The week's biggest stories, ranked by how many outlets covered them.${partial ? ' This week is still in progress, so the list will change until Sunday night.' : ''}`;
  document.title = `Weekly digest ${D.id} · StratWire`;

  const busiest = D.stats.busiestDay ? SW.fmtDate(D.stats.busiestDay.date + 'T12:00:00Z', { weekday: 'long' }) : '—';
  SW.$('#stats').innerHTML = [[SW.fmtNum(D.stats.stories), 'stories'], [SW.fmtNum(D.stats.outlets), 'outlets'], [SW.fmtNum(D.stats.regions.india || 0), 'India stories'], [busiest, 'busiest day']]
    .map(([v, l]) => `<div><div class="v">${SW.esc(v)}</div><div class="label">${l}</div></div>`).join('');

  const tabs = [['', 'Top stories'], ...Object.keys(D.byRegion).map((r) => [r, SW.REGION_SHORT[r] || r])];
  SW.$('#tabs').innerHTML = tabs.map(([id, l]) => `<button role="tab" type="button" data-t="${id}" aria-selected="${id === tab}">${SW.esc(l)}</button>`).join('');
  SW.$('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    tab = b.dataset.t;
    SW.$$('[data-t]').forEach((x) => x.setAttribute('aria-selected', x === b));
    renderList();
  });
  renderList();

  SW.$('#proc').innerHTML = D.procurement.length ? D.procurement.map((s) => `<div class="row" style="display:block"><a href="${SW.esc(s.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(s.title)}</a><div class="note">${SW.esc(s.source)}</div></div>`).join('') : '<p class="note">None this week.</p>';
  SW.$('#radar').innerHTML = D.newCompanies.length ? D.newCompanies.map((c) => `<div class="row" style="display:block"><b>${SW.esc(c.name)}</b>${c.firstStory ? `<div class="note"><a href="${SW.esc(c.firstStory.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(c.firstStory.title)}</a></div>` : ''}</div>`).join('') : '<p class="note">No new companies this week.</p>';
  SW.$('#past').innerHTML = idx.digests.map((d) => `<div class="row"><a href="digest.html?w=${encodeURIComponent(d.id)}"${d.id === D.id ? ' aria-current="page" style="color:var(--accent)"' : ''}>${SW.esc(f(d.from))} – ${SW.esc(f(d.to))}</a><span class="n">${SW.fmtNum(d.stories)}</span></div>`).join('');
})().catch((e) => { SW.$('#top-list').innerHTML = `<div class="empty">Couldn't load (${SW.esc(e.message)}).</div>`; });
