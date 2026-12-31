export type Company = {
  company_number: string; name: string; old_name: string; state: string;
  incorporated: string; status: string; paid_up_capital_inr: string;
};
export type Hit = { company: Company; score: number; via: 'name' | 'old name' | 'number' | '' };

const words = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

// Edit distance where a swap of two neighbouring letters counts as one typo.
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + 1);
    }
  return d[a.length][b.length];
}

const allowed = (w: string) => (w.length <= 3 ? 0 : w.length <= 7 ? 1 : 2);
const isSuffix = (w: string) => w === 'pvt' || w === 'ltd' || ['private', 'limited'].some(s => distance(w, s) <= 1);
const core = (s: string) => words(s).filter(w => !isSuffix(w));

function wordCost(q: string, w: string) {
  if (q === w) return 0;
  if (q.length >= 2 && w.startsWith(q)) return 1;
  const d = distance(q, w);
  return d <= allowed(q) ? 2 + d : Infinity;
}

// Every typed word must match some word in the company name.
function nameScore(query: string[], name: string) {
  let target = core(name), q = query.filter(w => !isSuffix(w));
  if (!q.length) { q = query; target = words(name); }
  if (q.join(' ') === target.join(' ')) return 0;
  let total = 10;
  for (const w of q) total += Math.min(...target.map(t => wordCost(w, t)));
  return total;
}

// Everyday words that are not part of any company name.
const FILLER = new Set('company companies show find list all the in of with from status state named formerly old name'.split(' '));
const ALIASES: Record<string, string> = { 'struck off': 'Strike Off', liquidation: 'Under Liquidation' };

// Pulls states and statuses (even slightly misspelled) out of the typed words.
export function understand(all: Company[], input: string) {
  let rest = words(input.slice(0, 100));
  const take = (phrases: [string, string][]) => {
    for (const [phrase, value] of phrases) {
      const size = phrase.split(' ').length;
      // Also try the phrase typed as one word, e.g. "tamilnadu".
      for (const [n, target] of [[size, phrase], [1, phrase.replace(/ /g, '')]] as const)
        for (let i = 0; i + n <= rest.length; i++)
          if (distance(rest.slice(i, i + n).join(' '), target) <= allowed(target)) {
            rest.splice(i, n);
            return value;
          }
    }
    return '';
  };
  const options = (key: 'state' | 'status'): [string, string][] => [...new Set(all.map(c => c[key]))].map(v => [v.toLowerCase(), v]);
  const state = take(options('state'));
  const status = take([...options('status'), ...Object.entries(ALIASES)]);
  rest = rest.filter(w => !FILLER.has(w));
  return { state, status, rest };
}

export function search(all: Company[], input: string): Hit[] {
  const text = input.trim().slice(0, 100);
  if (!text) return all.map(company => ({ company, score: 0, via: '' }));
  if (!words(text).length) return [];
  const { state, status, rest: q } = understand(all, text);
  const pool = all.filter(c => (!state || c.state === state) && (!status || c.status === status));
  if (!q.length) return pool.map(company => ({ company, score: 0, via: '' as const })).sort((a, b) => a.company.name.localeCompare(b.company.name));
  const num = q.join('').toUpperCase();
  const isNumber = /^U\d/.test(num) || /^\d{5,}$/.test(num);
  const hits: Hit[] = [];
  for (const company of pool) {
    if (isNumber) {
      const n = company.company_number;
      const score = n === num ? 0 : num.length >= 5 && n.includes(num) ? 1 : distance(num, n) <= 2 ? 2 : Infinity;
      if (score < Infinity) hits.push({ company, score, via: 'number' });
      continue;
    }
    const now = nameScore(q, company.name);
    const old = company.old_name ? nameScore(q, company.old_name) + 0.5 : Infinity;
    const score = Math.min(now, old);
    if (score < Infinity) hits.push({ company, score, via: now <= old ? 'name' : 'old name' });
  }
  return hits.sort((a, b) => a.score - b.score || a.company.name.localeCompare(b.company.name));
}
