import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { expect, test } from 'vitest';
import { search, type Company } from '../src/search/search';

const all = Papa.parse<Company>(readFileSync('public/companies.csv', 'utf8'), { header: true, skipEmptyLines: true }).data;

test('loads all 600 records', () => expect(search(all, '  ')).toHaveLength(600));
test('typo in name ranks all 5 namesakes first', () =>
  expect(search(all, 'devgri chemicals').slice(0, 5).every(h => h.company.name === 'Devgiri Chemicals Private Limited')).toBe(true));
test('old name is found', () =>
  expect(search(all, 'Everline Foods').some(h => h.company.company_number === 'U91543WB1991PTC100411' && h.via === 'old name')).toBe(true));
test('every number is found exactly, and with one typo', () => {
  for (const c of all) {
    const n = c.company_number;
    expect(search(all, n)[0].company).toBe(c);
    expect(search(all, n.slice(0, -1) + 'X')[0].company).toBe(c);
  }
}, 30000);
test('bad input is safe', () => {
  expect(search(all, '@#$%')).toEqual([]);
  expect(search(all, 'z'.repeat(5000))).toEqual([]);
});

test('extra words and capitals are ignored', () =>
  expect(search(all, 'DEVGIRI chemicals Companies')[0].company.name).toBe('Devgiri Chemicals Private Limited'));
test('status and state can be typed, with typos', () => {
  const hits = search(all, 'actve devgri chemicals in tamilnadu');
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.every(h => h.company.status === 'Active' && h.company.state === 'Tamil Nadu')).toBe(true);
});
test('filters alone work', () =>
  expect(search(all, 'struck off companies').length).toBe(85));
