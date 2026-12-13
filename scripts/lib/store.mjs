// Reading and writing the data files the website uses (all under site/data/).
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA = join(ROOT, 'site', 'data');
export const ARCHIVE = join(DATA, 'archive');

export async function readJSON(path, fallback = null) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

export async function writeJSON(path, value, pretty = false) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, pretty ? 2 : 0) + '\n', 'utf8');
}

export const config = (name) => readJSON(join(ROOT, 'config', name));

export const monthOf = (iso) => iso.slice(0, 7); // "2026-12"

export function prevMonth(m) {
  const [y, mo] = m.split('-').map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
}

export async function listMonths() {
  try {
    return (await readdir(ARCHIVE)).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 7)).sort();
  } catch { return []; }
}

export const readMonth = async (m) => (await readJSON(join(ARCHIVE, `${m}.json`), { month: m, stories: [] })).stories;
export const writeMonth = (m, stories) => writeJSON(join(ARCHIVE, `${m}.json`), { month: m, count: stories.length, stories });
