// StratWire hourly update.
// 1. Download every enabled feed in config/feeds.json
// 2. Keep defence stories, tag them (region, topic, source type)
// 3. Merge reports of the same story from different outlets
// 4. Save to site/data/archive/YYYY-MM.json (kept forever), plus latest.json, index.json and radar.json
// Run: npm run fetch
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fetchFeed } from './lib/feeds.mjs';
import { makeTagger, makeMatcher, titleTokens, sameStory } from './lib/tagging.mjs';
import { updateRadar } from './lib/radar.mjs';
import { DATA, readJSON, writeJSON, config, monthOf, prevMonth, readMonth, writeMonth, listMonths } from './lib/store.mjs';

const NOW = new Date();
const NOW_ISO = NOW.toISOString();
const DAY = 864e5;
const MAX_AGE_DAYS = 30;   // ignore items older than this (feeds sometimes resurface old posts)
const LATEST_DAYS = 7;     // how much the home page loads
const LATEST_MAX = 1500;

const [feedCfg, kw, companies] = await Promise.all([config('feeds.json'), config('keywords.json'), config('companies.json')]);
const tagger = makeTagger(kw);
const feeds = feedCfg.feeds.filter((f) => f.enabled !== false);

const PUBLISHER_ALIASES = { 'press information bureau': 'PIB', 'pib india': 'PIB', 'the times of india': 'Times of India', 'the economic times': 'Economic Times', 'reuters.com': 'Reuters', 'institute for the study of war': 'ISW', 'hindustan times': 'Hindustan Times', 'ndtv.com': 'NDTV', 'ap news': 'AP' };
const tidyPublisher = (p) => PUBLISHER_ALIASES[p.toLowerCase()] || p;

function toISO(s) {
  const t = Date.parse(s);
  if (Number.isNaN(t)) return NOW_ISO;
  return new Date(Math.min(t, NOW.getTime())).toISOString(); // never in the future
}

const idOf = (link) => createHash('sha1').update(link).digest('hex').slice(0, 12);

// ---------- 1. Download ----------
console.log(`Fetching ${feeds.length} feeds…`);
const health = {};
const raw = [];
await Promise.all(feeds.map(async (f) => {
  const t0 = Date.now();
  try {
    const items = await fetchFeed(f.url, { timeoutMs: 25000 });
    health[f.id] = { name: f.name, ok: true, items: items.length, ms: Date.now() - t0 };
    for (const it of items) raw.push({ ...it, feed: f });
  } catch (e) {
    health[f.id] = { name: f.name, ok: false, error: String(e.message || e).slice(0, 120), ms: Date.now() - t0 };
  }
}));
const okCount = Object.values(health).filter((h) => h.ok).length;
console.log(`  ${okCount}/${feeds.length} feeds OK, ${raw.length} items downloaded`);

// ---------- 2. Filter and tag ----------
const candidates = [];
let kept = 0, dropped = 0, old = 0;
for (const it of raw) {
  const f = it.feed;
  let title = it.title;
  let publisher = f.name;
  if (f.aggregator) {
    if (!it.origin) { dropped++; continue; }
    publisher = tidyPublisher(it.origin);
    // Google News titles end with " - Publisher"
    const suffix = ' - ' + it.origin;
    if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
    else title = title.replace(/\s+[-–|]\s+[^-–|]{2,60}$/, '').trim();
  }
  const published = toISO(it.published);
  if (NOW - Date.parse(published) > MAX_AGE_DAYS * DAY) { old++; continue; }
  const summary = f.aggregator ? '' : (it.summary === title ? '' : it.summary); // Google News "summaries" just repeat the title
  if (!tagger.isDefence(title, summary, f)) { dropped++; continue; }
  kept++;
  candidates.push({
    id: idOf(it.link),
    title,
    link: it.link,
    source: publisher,
    feed: f.id,
    type: tagger.sourceTypeOf(title, it.link, publisher, f),
    published,
    summary,
    regions: tagger.regionsOf(title, summary, f.region),
    topics: tagger.topicsOf(title, summary),
    ...(it.image ? { image: it.image } : {}),
  });
}
console.log(`  kept ${kept} defence items, dropped ${dropped} off-topic, ${old} too old`);

// ---------- 3. Merge with what we already have ----------
const thisMonth = monthOf(NOW_ISO);
const lastMonth = prevMonth(thisMonth);
const months = { [lastMonth]: await readMonth(lastMonth), [thisMonth]: await readMonth(thisMonth) };
const touched = new Set();

const all = [...months[lastMonth], ...months[thisMonth]];
const byLink = new Set();
for (const s of all) { byLink.add(s.link); for (const a of s.also || []) byLink.add(a.link); }

// Only compare against stories from the last 3 days when looking for duplicates.
const recent = all.filter((s) => NOW - Date.parse(s.published) < 3 * DAY).map((s) => ({ s, tok: titleTokens(s.title) }));

// Prefer to keep the best version as the "main" report: official > wire > well-known outlet > anything else.
const MAJOR = new Set(['reuters', 'ap', 'afp', 'pti', 'ani', 'bbc news', 'al jazeera', 'the guardian', 'dw', 'cnn', 'cbs news', 'nbc news', 'abc news', 'the new york times', 'the washington post', 'financial times', 'bloomberg', 'france 24', 'euronews.com', 'the hindu', 'the indian express', 'indian express', 'hindustan times', 'times of india', 'ndtv', 'theprint', 'economic times', 'dawn', 'the express tribune', 'south china morning post', 'the straits times', 'arab news', 'kyiv independent', 'the kyiv independent', 'defense news', 'breaking defense', 'the war zone', 'naval news', 'defense one', 'the diplomat', 'nikkei asia', 'japan times', 'the times of israel', 'politico', 'pib', 'isw']);
const typeRank = { official: 0, wire: 1, analysis: 2, news: 3, opinion: 4 };
const priority = (x) => (typeRank[x.type] ?? 3) * 10 + (MAJOR.has(String(x.source).toLowerCase()) ? 0 : 5) + (feeds.find((f) => f.id === x.feed)?.aggregator ? 1 : 0);
candidates.sort((a, b) => a.published.localeCompare(b.published));

const fresh = [];
let merged = 0;
for (const c of candidates) {
  if (byLink.has(c.link)) continue;
  byLink.add(c.link);
  const tok = titleTokens(c.title);
  const match = recent.find((r) => Math.abs(Date.parse(r.s.published) - Date.parse(c.published)) < 2 * DAY && sameStory(r.tok, tok));
  if (match) {
    const s = match.s;
    const sources = new Set([s.source, ...(s.also || []).map((a) => a.source)]);
    if (!sources.has(c.source)) {
      s.also = [...(s.also || []), { source: c.source, link: c.link, type: c.type, published: c.published }];
      if (priority(c) < priority(s)) { // swap in the more authoritative report as the headline
        const prev = { source: s.source, link: s.link, type: s.type, published: s.published };
        Object.assign(s, { title: c.title, link: c.link, source: c.source, type: c.type, feed: c.feed });
        s.also = s.also.filter((a) => a.link !== c.link).concat(prev);
      }
      if (!s.summary && c.summary) s.summary = c.summary;
      s.regions = [...new Set([...s.regions, ...c.regions])].slice(0, 3);
      s.topics = [...new Set([...s.topics, ...c.topics])].slice(0, 4);
      touched.add(monthOf(s.published));
      merged++;
    }
    continue;
  }
  const story = { ...c, also: [] };
  const m = monthOf(story.published);
  (months[m] ||= await readMonth(m)).push(story);
  touched.add(m);
  recent.push({ s: story, tok });
  fresh.push(story);
}
console.log(`  ${fresh.length} new stories, ${merged} extra sources merged into existing stories`);

for (const m of touched) {
  months[m].sort((a, b) => b.published.localeCompare(a.published));
  await writeMonth(m, months[m]);
}

// ---------- 4. Summaries for the website ----------
const pool = [...(months[thisMonth] || []), ...(months[lastMonth] || [])];
const latest = pool
  .filter((s) => NOW - Date.parse(s.published) < LATEST_DAYS * DAY)
  .sort((a, b) => b.published.localeCompare(a.published))
  .slice(0, LATEST_MAX);
await writeJSON(join(DATA, 'latest.json'), { updated: NOW_ISO, days: LATEST_DAYS, count: latest.length, stories: latest });

// Trending terms: mentions in the last 24h vs the 24h before.
const trendMatch = makeMatcher(kw.trending);
const count24 = {}, countPrev = {};
for (const s of latest) {
  const age = NOW - Date.parse(s.published);
  const bucket = age < DAY ? count24 : age < 2 * DAY ? countPrev : null;
  if (!bucket) continue;
  for (const t of trendMatch(s.title + ' ' + (s.summary || ''))) bucket[t] = (bucket[t] || 0) + 1 + (s.also?.length || 0) * 0.5;
}
const label = new Map(kw.trending.map((t) => [t.toLowerCase(), t]));
const trending = Object.entries(count24)
  .map(([t, n]) => ({ term: label.get(t) || t, count: Math.round(n), prev: Math.round(countPrev[t] || 0) }))
  .sort((a, b) => b.count - a.count)
  .slice(0, 10);

// Daily story counts per region for the last 30 days (bar charts).
const regionIds = Object.keys(kw.regions);
const daily = {};
for (let i = 29; i >= 0; i--) daily[new Date(NOW - i * DAY).toISOString().slice(0, 10)] = Object.fromEntries([...regionIds, 'all'].map((r) => [r, 0]));
const sourceTally = {};
for (const s of pool) {
  const d = s.published.slice(0, 10);
  if (daily[d]) { daily[d].all++; for (const r of s.regions) if (daily[d][r] !== undefined) daily[d][r]++; }
  if (NOW - Date.parse(s.published) < 30 * DAY) {
    for (const src of [s.source, ...(s.also || []).map((a) => a.source)]) {
      for (const r of s.regions) ((sourceTally[r] ||= {})[src] = (sourceTally[r][src] || 0) + 1);
    }
  }
}
const topSources = Object.fromEntries(Object.entries(sourceTally).map(([r, t]) => [r, Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 8)]));

const allMonths = await listMonths();
const monthCounts = {};
for (const m of allMonths) monthCounts[m] = m in months ? months[m].length : (await readJSON(join(DATA, 'archive', `${m}.json`), { count: 0 })).count;

await writeJSON(join(DATA, 'index.json'), {
  updated: NOW_ISO,
  feeds: { total: feeds.length, ok: okCount, health },
  regions: Object.fromEntries(Object.entries(kw.regions).map(([id, r]) => [id, r.label])),
  topics: Object.fromEntries(Object.entries(kw.topics).map(([id, t]) => [id, t.label])),
  months: monthCounts,
  totalStories: Object.values(monthCounts).reduce((a, b) => a + b, 0),
  newThisRun: fresh.length,
  trending,
  daily,
  topSources,
}, true);

// ---------- 5. Startup radar ----------
const radarPath = join(DATA, 'radar.json');
const radar = updateRadar(await readJSON(radarPath), companies.companies, fresh, NOW_ISO);
await writeJSON(radarPath, radar, true);
console.log(`  radar: ${radar.companies.length} companies (${radar.companies.filter((c) => !c.known).length} found automatically)`);
console.log('Done.');
