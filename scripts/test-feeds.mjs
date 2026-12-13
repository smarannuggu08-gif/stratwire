// Checks every feed in config/feeds.json and prints which ones work.
// Run: npm run test-feeds
import { readFile } from 'node:fs/promises';
import { fetchFeed } from './lib/feeds.mjs';

const all = JSON.parse(await readFile(new URL('../config/feeds.json', import.meta.url), 'utf8')).feeds;
const feeds = process.argv.includes('--all') ? all : all.filter((f) => f.enabled !== false);

const results = await Promise.all(feeds.map(async (f) => {
  const t0 = Date.now();
  try {
    const items = await fetchFeed(f.url, { timeoutMs: 20000 });
    return { id: f.id, ok: items.length > 0, n: items.length, ms: Date.now() - t0, sample: items[0]?.title?.slice(0, 70) || '' , date: items[0]?.published || ''};
  } catch (e) {
    return { id: f.id, ok: false, n: 0, ms: Date.now() - t0, sample: String(e.message || e).slice(0, 70) };
  }
}));

for (const r of results) {
  console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.id.padEnd(16)} ${String(r.n).padStart(3)} items ${String(r.ms).padStart(6)}ms  ${r.sample}${r.date ? '  [' + r.date + ']' : ''}`);
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} feeds working.`);
