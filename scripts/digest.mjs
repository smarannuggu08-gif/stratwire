// Weekly digest: runs every Sunday night (and can be run any time: npm run digest).
// Picks the week's biggest stories by how many outlets covered them. No AI, no editing.
import { join } from 'node:path';
import { DATA, readJSON, writeJSON, config, monthOf, prevMonth, readMonth } from './lib/store.mjs';

const DAY = 864e5;
const now = new Date(process.argv[2] ? process.argv[2] + 'T23:59:59Z' : Date.now());

// The digest covers Monday 00:00 to Sunday 23:59 (UTC) of the week that contains `now`.
function weekBounds(d) {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return { start, end: new Date(start.getTime() + 7 * DAY) };
}
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const wk = 1 + Math.round(((t - firstThu) / DAY - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

const { start, end } = weekBounds(now);
const id = isoWeek(start);
const kw = await config('keywords.json');

const m = monthOf(end.toISOString());
const pool = [...(await readMonth(prevMonth(m))), ...(await readMonth(m))];
const week = pool.filter((s) => s.published >= start.toISOString() && s.published < end.toISOString());

const weight = (s) => 1 + (s.also?.length || 0);
const byWeight = (a, b) => weight(b) - weight(a) || b.published.localeCompare(a.published);
const slim = (s) => ({ id: s.id, title: s.title, link: s.link, source: s.source, type: s.type, published: s.published, summary: s.summary, regions: s.regions, topics: s.topics, sources: weight(s), also: (s.also || []).map((a) => ({ source: a.source, link: a.link })) });

const top = [...week].sort(byWeight).slice(0, 12).map(slim);
const byRegion = {};
for (const r of Object.keys(kw.regions)) byRegion[r] = week.filter((s) => s.regions.includes(r)).sort(byWeight).slice(0, 6).map(slim);

const procurement = week.filter((s) => s.topics.includes('procurement') || s.topics.includes('industry')).sort(byWeight).slice(0, 6).map(slim);

const perDay = {};
for (let i = 0; i < 7; i++) perDay[new Date(start.getTime() + i * DAY).toISOString().slice(0, 10)] = 0;
for (const s of week) { const d = s.published.slice(0, 10); if (d in perDay) perDay[d]++; }
const busiest = Object.entries(perDay).sort((a, b) => b[1] - a[1])[0];

const outlets = new Set(week.flatMap((s) => [s.source, ...(s.also || []).map((a) => a.source)]));
const regionCounts = Object.fromEntries(Object.keys(kw.regions).map((r) => [r, week.filter((s) => s.regions.includes(r)).length]));

const radar = await readJSON(join(DATA, 'radar.json'), { companies: [] });
const newCompanies = radar.companies
  .filter((c) => !c.known && c.firstSeen && c.firstSeen >= start.toISOString() && c.firstSeen < end.toISOString())
  .map((c) => ({ name: c.name, firstStory: c.firstStory }));

const digest = {
  id,
  from: start.toISOString().slice(0, 10),
  to: new Date(end.getTime() - DAY).toISOString().slice(0, 10),
  generated: new Date().toISOString(),
  stats: { stories: week.length, outlets: outlets.size, busiestDay: busiest ? { date: busiest[0], stories: busiest[1] } : null, regions: regionCounts },
  top,
  byRegion,
  procurement,
  newCompanies,
};
await writeJSON(join(DATA, 'digests', `${id}.json`), digest, true);

const indexPath = join(DATA, 'digests', 'index.json');
const idx = await readJSON(indexPath, { digests: [] });
idx.digests = [{ id, from: digest.from, to: digest.to, stories: week.length, headline: top[0]?.title || '' }, ...idx.digests.filter((d) => d.id !== id)].sort((a, b) => b.id.localeCompare(a.id));
await writeJSON(indexPath, idx, true);
console.log(`Digest ${id} (${digest.from} → ${digest.to}): ${week.length} stories, ${outlets.size} outlets.`);
