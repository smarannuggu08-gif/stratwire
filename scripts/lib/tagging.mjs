// Decides whether a story is about defence, and tags it with regions, topics and a source type.

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Short all-caps terms (HAL, LoC, PLA, INS) must match case exactly, or "hal" and "loc" would match ordinary words.
function caseSensitive(term) {
  const caps = (term.match(/[A-Z]/g) || []).length;
  return term.length <= 5 && caps >= 2;
}

// Build a matcher that returns the distinct terms found in a piece of text.
export function makeMatcher(terms) {
  const sens = terms.filter(caseSensitive);
  const insens = terms.filter((t) => !caseSensitive(t));
  const build = (list, flags) => (list.length ? new RegExp('(?<![\\w-])(' + list.map(esc).sort((a, b) => b.length - a.length).join('|') + ')(?![\\w-])', flags) : null);
  const reS = build(sens, 'g');
  const reI = build(insens, 'gi');
  return (text) => {
    const found = new Set();
    if (!text) return found;
    for (const re of [reS, reI]) {
      if (!re) continue;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text))) found.add(m[1].toLowerCase());
    }
    return found;
  };
}

export function makeTagger(kw) {
  const strong = makeMatcher(kw.defence.strong);
  const weak = makeMatcher(kw.defence.weak);
  const exclude = makeMatcher(kw.defence.exclude);
  const regions = Object.entries(kw.regions).map(([id, r]) => ({ id, m: makeMatcher(r.terms) }));
  const topics = Object.entries(kw.topics).map(([id, t]) => ({ id, m: makeMatcher(t.terms) }));
  const st = kw.sourceTypes;
  const wireSet = new Set(st.wire.map((s) => s.toLowerCase()));
  const offSet = new Set(st.official.map((s) => s.toLowerCase()));
  const anaSet = new Set(st.analysis.map((s) => s.toLowerCase()));

  function defenceScore(title, summary) {
    const sT = strong(title).size, wT = weak(title).size, sB = strong(summary).size, wB = weak(summary).size;
    return { sT, wT, sB, wB, score: 3 * sT + wT + sB + 0.5 * wB };
  }

  return {
    // Keep the story? Dedicated defence feeds keep everything except obvious off-topic items.
    isDefence(title, summary, feed) {
      if (exclude(title).size) return false;
      const d = defenceScore(title, summary);
      if (feed.defence) return true;
      return (d.sT >= 1 && d.score >= 4) || d.score >= 5.5;
    },

    regionsOf(title, summary, hint) {
      const scores = regions.map((r) => ({ id: r.id, s: 2 * r.m(title).size + r.m(summary).size + (hint === r.id ? 1 : 0) }));
      scores.sort((a, b) => b.s - a.s);
      const list = scores.filter((x) => x.s >= 2).map((x) => x.id);
      return list.length ? list : (hint ? [hint] : ['world']);
    },

    topicsOf(title, summary) {
      return topics
        .map((t) => ({ id: t.id, s: 2 * t.m(title).size + t.m(summary).size }))
        .filter((x) => x.s >= 2)
        .sort((a, b) => b.s - a.s)
        .slice(0, 3)
        .map((x) => x.id);
    },

    sourceTypeOf(title, link, publisher, feed) {
      const p = (publisher || '').toLowerCase();
      if (offSet.has(p)) return 'official';
      if (wireSet.has(p)) return 'wire';
      const url = (link || '').toLowerCase();
      if (st.opinionUrl.some((u) => url.includes(u)) || st.opinionTitle.some((t) => title.includes(t))) return 'opinion';
      if (anaSet.has(p)) return 'analysis';
      if (st.analysisUrl.some((u) => url.includes(u)) || st.analysisTitle.some((t) => title.startsWith(t))) return 'analysis';
      return feed.type || 'news';
    },
  };
}

// ---- Duplicate detection ----
const STOP = new Set('a an the and or of to in on at for from by with as is are was were be been it its this that these those after over under amid into about says say said new news report reports latest live update updates vs via up out more than will would could can has have had not no his her their our we you they he she who what why how when where which india indian'.split(' '));

export function titleTokens(title) {
  return new Set(
    title.toLowerCase()
      .replace(/[‘’']/g, '')
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .map((w) => w.replace(/^-+|-+$/g, ''))
      .filter((w) => w.length > 1 && !STOP.has(w)),
  );
}

export function sameStory(a, b) {
  if (a.size < 3 || b.size < 3) return false;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  const union = a.size + b.size - inter;
  const jaccard = inter / union;
  const contain = inter / Math.min(a.size, b.size);
  return jaccard >= 0.55 || (contain >= 0.8 && Math.min(a.size, b.size) >= 5);
}
