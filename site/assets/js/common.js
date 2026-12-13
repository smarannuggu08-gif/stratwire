// Shared code for every StratWire page: header, theme, bookmarks, story cards, glossary pop-ups.
'use strict';

const SW = (window.SW = {});

SW.REGIONS = { india: 'India', pakafg: 'Pakistan & Afghanistan', ukraine: 'Russia–Ukraine', china: 'China & Indo-Pacific', mideast: 'Middle East', world: 'World' };
SW.REGION_SHORT = { india: 'India', pakafg: 'Pak–Afg', ukraine: 'Rus–Ukr', china: 'China/Indo-Pac', mideast: 'Mideast', world: 'World' };
SW.TYPES = { official: 'Official', wire: 'Wire', news: 'News', analysis: 'Analysis', opinion: 'Opinion' };
SW.TOPICS = { army: 'Army', navy: 'Navy', airforce: 'Air Force', procurement: 'Procurement', missiles: 'Space & missiles', policy: 'Policy & diplomacy', industry: 'Industry & startups', budgets: 'Budgets', conflict: 'Conflict & security' };

// ---------- small helpers ----------
SW.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
SW.$ = (sel, root = document) => root.querySelector(sel);
SW.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];
SW.param = (k) => new URLSearchParams(location.search).get(k);
SW.setParams = (obj) => {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(obj)) (v === null || v === undefined || v === '') ? u.searchParams.delete(k) : u.searchParams.set(k, v);
  history.replaceState(null, '', u);
};
SW.fmtNum = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-IN'));

SW.timeAgo = (iso) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  if (s < 7 * 86400) return Math.floor(s / 86400) + ' d ago';
  return SW.fmtDate(iso);
};
SW.fmtDate = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(iso).toLocaleDateString('en-GB', opts);

// Data files change every hour; the "v" stamp stops the browser using an old copy.
SW.load = async (path) => {
  const hour = new Date().toISOString().slice(0, 13);
  const res = await fetch(`${path}${path.includes('?') ? '&' : '?'}v=${hour}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};
const cache = {};
SW.data = (name) => (cache[name] ||= SW.load(`data/${name}`));

// ---------- theme ----------
const root = document.documentElement;
root.dataset.theme = localStorage.getItem('sw:theme') || 'dark';
root.dataset.bg = localStorage.getItem('sw:bg') || 'contour';
SW.toggleTheme = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('sw:theme', root.dataset.theme);
  SW.$$('[data-theme-btn]').forEach((b) => (b.textContent = root.dataset.theme === 'dark' ? 'Light' : 'Dark'));
};

// ---------- bookmarks (saved in this browser only) ----------
SW.saved = () => { try { return JSON.parse(localStorage.getItem('sw:saved') || '{}'); } catch { return {}; } };
SW.isSaved = (id) => !!SW.saved()[id];
SW.toggleSave = (story) => {
  const all = SW.saved();
  if (all[story.id]) delete all[story.id];
  else all[story.id] = { id: story.id, title: story.title, link: story.link, source: story.source, type: story.type, published: story.published, summary: story.summary, regions: story.regions, topics: story.topics, also: story.also, savedAt: new Date().toISOString() };
  localStorage.setItem('sw:saved', JSON.stringify(all));
  SW.$$('[data-saved-count]').forEach((el) => (el.textContent = Object.keys(all).length));
  return !!all[story.id];
};

// ---------- header and footer ----------
const NAV = [
  ['index.html', 'Latest', 'home'],
  ['region.html?r=india', 'India', 'india'],
  ['region.html?r=pakafg', 'Pakistan & Afghanistan', 'pakafg'],
  ['region.html?r=ukraine', 'Russia–Ukraine', 'ukraine'],
  ['region.html?r=china', 'China & Indo-Pacific', 'china'],
  ['region.html?r=mideast', 'Middle East', 'mideast'],
  ['industry.html', 'Industry & startups', 'industry'],
  ['compare.html', 'Compare arsenals', 'compare'],
  ['equipment.html', 'Equipment', 'equipment'],
  ['digest.html', 'Weekly digest', 'digest'],
  ['map.html', 'Map', 'map'],
];

SW.shell = (active) => {
  const top = document.getElementById('top');
  const now = new Date();
  const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
  top.innerHTML = `
    <a class="skip" href="#main">Skip to content</a>
    <header class="masthead">
      <div class="contour" aria-hidden="true"></div>
      <div class="date">${SW.esc(date)}<span class="sync" id="sync"><span class="sync-dot"></span>Checking for updates…</span></div>
      <a class="logo" href="index.html" aria-label="StratWire home">StratWire</a>
      <div class="mast-tools">
        <form class="mast-search" action="index.html" role="search"><label class="sr-only" for="mast-q">Search stories</label><input id="mast-q" name="q" type="search" placeholder="Search stories" value="${SW.esc(SW.param('q') || '')}"></form>
        <a class="btn" href="index.html?saved=1" title="Stories you saved in this browser">Saved <span class="mono" data-saved-count>${Object.keys(SW.saved()).length}</span></a>
        <button class="btn" type="button" data-theme-btn aria-label="Switch colour theme">${root.dataset.theme === 'dark' ? 'Light' : 'Dark'}</button>
      </div>
    </header>
    <nav class="nav" aria-label="Sections">${NAV.map(([href, label, id]) => `<a href="${href}"${id === active ? ' aria-current="page"' : ''}>${SW.esc(label)}</a>`).join('')}</nav>`;
  SW.$('[data-theme-btn]', top).addEventListener('click', SW.toggleTheme);

  const foot = document.getElementById('foot');
  if (foot) foot.innerHTML = `
    <footer class="footer">
      <div>StratWire collects headlines and short snippets from public news feeds and links to the original articles. All rights belong to the publishers.</div>
      <div class="legend"><span>Source labels:</span>${Object.entries(SW.TYPES).map(([k, v]) => `<span class="type ${k}">${v.toUpperCase()}</span>`).join('')}</div>
      <div><a href="about.html">About & sources</a> · <a href="index.html?saved=1">Saved stories</a> · <button class="gl" type="button" id="bg-toggle" style="border:0">Background: ${root.dataset.bg === 'plain' ? 'plain' : 'contour lines'}</button></div>
    </footer>`;
  const bgBtn = document.getElementById('bg-toggle');
  if (bgBtn) bgBtn.addEventListener('click', () => {
    root.dataset.bg = root.dataset.bg === 'plain' ? 'contour' : 'plain';
    localStorage.setItem('sw:bg', root.dataset.bg);
    bgBtn.textContent = 'Background: ' + (root.dataset.bg === 'plain' ? 'plain' : 'contour lines');
  });

  SW.data('index.json').then((idx) => {
    const el = document.getElementById('sync');
    const age = (Date.now() - Date.parse(idx.updated)) / 36e5;
    el.innerHTML = `<span class="sync-dot${age > 3 ? ' warn' : ''}"></span>Updated ${SW.esc(SW.timeAgo(idx.updated))} · ${idx.feeds.ok}/${idx.feeds.total} sources`;
  }).catch(() => { document.getElementById('sync').textContent = 'Offline'; });

  SW.glossaryInit();
};

// ---------- glossary pop-ups ----------
let glossary = null, glossRe = null;
SW.glossaryReady = SW.data('glossary.json').then((g) => {
  glossary = new Map(g.terms.map((t) => [t.term.toLowerCase(), t]));
  for (const t of g.terms) for (const a of t.aliases || []) glossary.set(a.toLowerCase(), t);
  const keys = [...glossary.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  glossRe = new RegExp(`(?<![\\w-])(${keys.join('|')})(?![\\w-])`, 'gi');
}).catch(() => {});

// Escape text and underline glossary terms (each term once per call).
SW.gloss = (text, seen = new Set()) => {
  const safe = SW.esc(text);
  if (!glossRe) return safe;
  return safe.replace(glossRe, (m) => {
    const t = glossary.get(m.toLowerCase());
    if (!t || seen.has(t.term)) return m;
    // Short all-caps terms only match in capitals ("LAC", not "lac").
    if (t.term.length <= 5 && t.term === t.term.toUpperCase() && m !== m.toUpperCase()) return m;
    seen.add(t.term);
    return `<button type="button" class="gl" data-term="${SW.esc(t.term)}">${m}</button>`;
  });
};

SW.glossaryInit = () => {
  if (document.getElementById('gl-tip')) return;
  const tip = document.createElement('div');
  tip.id = 'gl-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let pinned = null;
  const show = (btn) => {
    const t = glossary && glossary.get(btn.dataset.term.toLowerCase());
    if (!t) return;
    tip.innerHTML = `<b>${SW.esc(t.term)}${t.full ? ' · ' + SW.esc(t.full) : ''}</b>${SW.esc(t.def)}`;
    tip.hidden = false;
    const r = btn.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 20);
    tip.style.left = Math.max(10, Math.min(window.scrollX + r.left, window.scrollX + window.innerWidth - w - 10)) + 'px';
    tip.style.top = window.scrollY + r.bottom + 8 + 'px';
  };
  const hide = () => { tip.hidden = true; pinned = null; };
  document.addEventListener('mouseover', (e) => { const b = e.target.closest('.gl[data-term]'); if (b && !pinned) show(b); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest('.gl[data-term]') && !pinned) tip.hidden = true; });
  document.addEventListener('focusin', (e) => { const b = e.target.closest('.gl[data-term]'); if (b) show(b); });
  document.addEventListener('focusout', (e) => { if (e.target.closest('.gl[data-term]') && !pinned) tip.hidden = true; });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.gl[data-term]');
    if (b) { e.preventDefault(); if (pinned === b) hide(); else { show(b); pinned = b; } return; }
    if (!e.target.closest('#gl-tip')) hide();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
};

// ---------- story cards ----------
const BOOKMARK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h8v12l-4-3-4 3z" fill="currentColor"/></svg>';
SW.typeTag = (t) => `<span class="type ${SW.esc(t)}">${SW.esc((SW.TYPES[t] || t).toUpperCase())}</span>`;
SW.regionTags = (rs) => (rs || []).filter((r) => r !== 'world').slice(0, 2).map((r) => `<span class="rtag ${r}">${SW.esc(SW.REGION_SHORT[r] || r)}</span>`).join('');

SW.highlight = (html, q) => {
  if (!q) return html;
  const words = q.trim().split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return html;
  // Only touch text between tags.
  return html.replace(/(^|>)([^<]+)/g, (m, a, txt) => a + txt.replace(new RegExp(`(${words.join('|')})`, 'gi'), '<mark>$1</mark>'));
};

SW.storyHTML = (s, { q = '', summary = true } = {}) => {
  const others = s.also || [];
  const seen = new Set();
  return `<article class="story" data-id="${SW.esc(s.id)}">
    <div>
      <div class="meta">${SW.typeTag(s.type)}<span class="src">${SW.esc(s.source)}</span><time datetime="${SW.esc(s.published)}" title="${SW.esc(new Date(s.published).toLocaleString('en-GB'))}">${SW.esc(SW.timeAgo(s.published))}</time>${SW.regionTags(s.regions)}</div>
      <h3><a href="${SW.esc(s.link)}" target="_blank" rel="noopener noreferrer">${SW.highlight(SW.esc(s.title), q)}</a></h3>
      ${summary && s.summary ? `<p class="sum">${SW.highlight(SW.gloss(s.summary, seen), q)}</p>` : ''}
      ${others.length ? `<details class="others"><summary>Also reported by ${others.length} other outlet${others.length > 1 ? 's' : ''}</summary><ul>${others.map((a) => `<li><a href="${SW.esc(a.link)}" target="_blank" rel="noopener noreferrer">${SW.esc(a.source)}</a> ${a.type && a.type !== 'news' ? SW.typeTag(a.type) : ''}</li>`).join('')}</ul></details>` : ''}
    </div>
    <div><button class="save" type="button" aria-pressed="${SW.isSaved(s.id)}" aria-label="Save story" title="Save for later">${BOOKMARK}</button></div>
  </article>`;
};

// Wire up save buttons inside a container; `lookup(id)` returns the story object.
SW.bindSaves = (container, lookup) => {
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.save');
    if (!btn) return;
    const id = btn.closest('[data-id]').dataset.id;
    const s = lookup(id) || SW.saved()[id];
    if (!s) return;
    btn.setAttribute('aria-pressed', SW.toggleSave(s));
  });
};

// Rank stories for "lead" spots: more outlets and more recent first; India gets a small boost.
SW.leadScore = (s) => {
  const hours = (Date.now() - Date.parse(s.published)) / 36e5;
  return (1 + (s.also?.length || 0)) * 3 + (s.regions.includes('india') ? 2 : 0) + (s.type === 'official' ? 1 : 0) - hours / 6;
};

SW.matches = (s, q) => {
  if (!q) return true;
  const hay = (s.title + ' ' + (s.summary || '') + ' ' + s.source).toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};
