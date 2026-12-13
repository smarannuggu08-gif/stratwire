// Startup radar: spots company names in industry stories and keeps a running directory.
import { makeMatcher } from './tagging.mjs';

// A company-like name: up to four capitalised words ("Apollyon Dynamics", "Big Bang Boom Solutions").
const N = "(?<![\\w-])[A-Z][A-Za-z0-9&.'\\-]*(?:\\s+(?:[A-Z][A-Za-z0-9&.'\\-]*|&|of)){0,3}";
// strong: the sentence itself says it's a startup, so any name is accepted.
// weak: the name must also end in a company-like word ("... Dynamics", "... Aerospace"), which filters out people and governments.
const PATTERNS = [
  // "drone startup Apollyon Dynamics"
  { strong: true, re: new RegExp(`start-?ups?\\s+(${N})`, 'g') },
  // "Apollyon Dynamics, a Hyderabad-based drone startup"
  { strong: true, re: new RegExp(`(${N}),\\s+an?\\s+(?:[A-Za-z-]+\\s+){0,4}start-?up`, 'g') },
  // "defence firm XYZ Systems", "Bengaluru-based Tonbo Imaging"
  { strong: false, re: new RegExp(`(?:firm|company|manufacturer|maker|-based)\\s+(${N})`, 'g') },
  // "XYZ Systems raises / bags / wins / secures"
  { strong: false, re: new RegExp(`(${N})\\s+(?:raises|raised|bags|bagged|wins|won|secures|secured|signs|signed|lands|unveils|unveiled|launches|launched)\\b`, 'g') },
];
const COMPANY_WORD = /\b(?:Dynamics|Aerospace|Aero|Aeronautics|Systems|Technologies|Technology|Tech|Robotics|Defence|Defense|Labs|Industries|Space|Solutions|Engineering|Electronics|Electrotech|Innovations|Drones|Unmanned|Automation|AI|Motors|Works|Imaging|Photonics|Avionics|Armour|Armor|Arms|Munitions|Ordnance|Cosmos|Marine|Shipyard|Analytics|Sciences|Electric|Energy|Mobility|Autonomy|Autonomous|Sensors|Optics|Optronics|Forge|Enterprises|Intelligence)$/;

const SIGNAL = /start-?up|raises|raised|funding|iDEX|Series [A-D]|seed round|bags (?:an? )?(?:order|contract)|wins (?:an? )?(?:order|contract)|secures (?:an? )?(?:order|contract)|MSME|private (?:sector|firm)|defence tech|defense tech/i;

// Capitalised words that are not company names.
const STOP = new Set(`the a an this that these india indian indians army navy air force ministry government govt defence defense drdo hal bel isro iaf pm modi union centre center state states us usa uk china chinese pakistan russia ukraine israel iran japan france germany
january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday
new delhi mumbai bengaluru bangalore hyderabad chennai pune kolkata noida gurugram ahmedabad lucknow kanpur nagpur kochi visakhapatnam
make aatmanirbhar bharat startup startups company firm firms its it how why what when who report reports exclusive watch video photos opinion analysis explained
rs crore lakh billion million minister secretary chief general admiral marshal operation rajnath singh president prime court police
trump putin zelensky zelenskyy european commission nato pentagon idex`.split(/\s+/));

const SUFFIX = /\s+(?:Pvt\.?|Private|Ltd\.?|Limited|Inc\.?|LLP|Corp\.?|Corporation|Co\.?)(?=\s|$)/g;

export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function cleanName(raw) {
  let s = raw.replace(SUFFIX, '').replace(/[.,'\-]+$/, '').trim();
  const words = s.split(/\s+/);
  while (words.length && STOP.has(words[0].toLowerCase())) words.shift(); // drop "Hyderabad", "The"...
  while (words.length && STOP.has(words[words.length - 1].toLowerCase())) words.pop();
  s = words.join(' ');
  if (!s || s.length < 3 || s.length > 40) return null;
  if (words.length > 4) return null;
  if (words.every((w) => STOP.has(w.toLowerCase()))) return null;
  if (/^[A-Z]{1,3}$/.test(s)) return null; // bare acronyms are too ambiguous
  if (/^\d/.test(s)) return null;
  return s;
}

export function detectNames(text) {
  if (!SIGNAL.test(text)) return [];
  const out = new Set();
  for (const { strong, re } of PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const n = cleanName(m[1]);
      if (n && (strong || COMPANY_WORD.test(n)) && !/^(?:Biometrics|Commission)\b/.test(n)) out.add(n);
    }
  }
  return [...out];
}

const slim = (s) => ({ title: s.title, link: s.link, source: s.source, published: s.published });

// state: previous radar.json (or null). known: config/companies.json list. stories: only the NEW stories from this run.
export function updateRadar(state, known, stories, nowISO) {
  const byId = new Map((state?.companies || []).map((c) => [c.id, c]));

  // Known companies are always listed, even before they appear in the news.
  const aliasToId = new Map();
  for (const k of known) {
    const id = slugify(k.name);
    const prev = byId.get(id) || { id, mentions: 0, firstSeen: null, lastSeen: null, recent: [] };
    byId.set(id, { ...prev, name: k.name, city: k.city || '', category: k.category || '', desc: k.desc || '', listed: !!k.listed, known: true });
    for (const a of [k.name, ...(k.aliases || [])]) aliasToId.set(a.toLowerCase(), id);
  }
  const knownMatch = makeMatcher(known.flatMap((k) => [k.name, ...(k.aliases || [])]));

  const touch = (id, base, story, text) => {
    const c = byId.get(id) || { id, name: base.name, city: '', category: '', desc: '', known: false, mentions: 0, startupHits: 0, firstSeen: null, lastSeen: null, recent: [] };
    if ((c.recent || []).some((r) => r.link === story.link)) return;
    c.mentions += 1;
    if (/start-?up/i.test(text)) c.startupHits = (c.startupHits || 0) + 1;
    if ((story.regions || []).includes('india')) c.india = true;
    if (!c.firstSeen) { c.firstSeen = story.published; c.firstStory = slim(story); }
    if (!c.lastSeen || story.published > c.lastSeen) c.lastSeen = story.published;
    c.recent = [slim(story), ...(c.recent || []).filter((r) => r.link !== story.link)].slice(0, 5);
    byId.set(id, c);
  };

  for (const s of stories) {
    const text = `${s.title}. ${s.summary || ''}`;
    const hit = new Set();
    for (const a of knownMatch(text)) { const id = aliasToId.get(a); if (id) hit.add(id); }
    const industry = (s.topics || []).includes('industry') || SIGNAL.test(text);
    if (industry) {
      for (const name of detectNames(text)) {
        const id = slugify(name);
        if (!hit.has(id) && !aliasToId.has(name.toLowerCase())) { hit.add(id); touch(id, { name }, s, text); }
      }
    }
    for (const id of hit) if (byId.get(id)?.known) touch(id, byId.get(id), s, text);
  }

  // Forget one-off unknown names after 60 days so the list doesn't fill with noise.
  const cutoff = new Date(Date.parse(nowISO) - 60 * 864e5).toISOString();
  const companies = [...byId.values()]
    .filter((c) => c.known || c.mentions > 1 || (c.lastSeen || '') >= cutoff)
    .sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || ''));
  return { updated: nowISO, companies };
}
