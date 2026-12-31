import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { search, understand, type Company } from './search/search';

const SIZE = 20;
const date = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const rupees = (s: string) => '₹' + Number(s).toLocaleString('en-IN');
const start = new URLSearchParams(location.search);

export default function App() {
  const [all, setAll] = useState<Company[]>([]);
  const [error, setError] = useState(false);
  const [q, setQ] = useState((start.get('q') ?? '').slice(0, 100));
  const [state, setState] = useState(start.get('state') ?? '');
  const [status, setStatus] = useState(start.get('status') ?? '');
  const [sort, setSort] = useState(start.get('sort') ?? 'best');
  const [page, setPage] = useState(Number(start.get('page')) || 1);
  const [open, setOpen] = useState(start.get('c') ?? '');

  useEffect(() => {
    Papa.parse<Company>('/companies.csv', {
      download: true, header: true, skipEmptyLines: true,
      complete: r => (r.data[0]?.company_number ? setAll(r.data) : setError(true)),
      error: () => setError(true),
    });
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen('');
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries({ q, state, status, sort: sort === 'best' ? '' : sort, page: page > 1 ? String(page) : '', c: open })
      .forEach(([k, v]) => v && p.set(k, v));
    history.replaceState(null, '', p.size ? '?' + p : location.pathname);
  }, [q, state, status, sort, page, open]);

  const found = useMemo(() => search(all, q), [all, q]);
  const read = useMemo(() => understand(all, q), [all, q]);
  const rows = useMemo(() => {
    const list = found.filter(h => (!state || h.company.state === state) && (!status || h.company.status === status));
    if (sort === 'best' && q.trim()) return list;
    return [...list].sort(({ company: a }, { company: b }) =>
      sort === 'new' ? b.incorporated.localeCompare(a.incorporated)
      : sort === 'old' ? a.incorporated.localeCompare(b.incorporated)
      : sort === 'za' ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name));
  }, [found, state, status, sort, q]);

  const pages = Math.max(1, Math.ceil(rows.length / SIZE));
  const current = Math.min(Math.max(page, 1), pages);
  const selected = all.find(c => c.company_number === open);
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const clear = () => { setQ(''); setState(''); setStatus(''); setSort('best'); setPage(1); };

  const filter = (label: string, value: string, set: (v: string) => void, key: 'state' | 'status') => (
    <label>{label}
      <select value={value} onChange={e => reset(set)(e.target.value)}>
        <option value="">All</option>
        {[...new Set(all.map(c => c[key]))].sort().map(v => <option key={v}>{v}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <header>
        <h1>Company search</h1>
        <input type="search" aria-label="Search companies" placeholder="Company name, old name or company number"
          maxLength={100} value={q} onChange={e => reset(setQ)(e.target.value)} />
        {q.length >= 100 && <p>Search is limited to 100 characters. Try a shorter name.</p>}
      </header>
      <main>
        <div className="bar">
          {filter('State', state, setState, 'state')}
          {filter('Status', status, setStatus, 'status')}
          <label>Sort
            <select value={sort} onChange={e => reset(setSort)(e.target.value)}>
              <option value="best">{q.trim() ? 'Best match' : 'Name A to Z'}</option>
              {q.trim() && <option value="az">Name A to Z</option>}
              <option value="za">Name Z to A</option>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
          </label>
          <button onClick={clear}>Clear filters</button>
        </div>

        {(read.state || read.status) && <p>From your search: {[read.status, read.state].filter(Boolean).join(', ')}</p>}

        {error ? <p role="alert">The company list could not load. Refresh the page.</p>
        : !all.length ? <p>Loading companies…</p>
        : !rows.length ? (
          <div className="empty">
            <h2>No companies found</h2>
            <p>Check the spelling, use fewer words, enter the full company number, or remove a filter.</p>
            <button onClick={clear}>Clear filters</button>
          </div>
        ) : (
          <>
            <p aria-live="polite">{rows.length} of {all.length} companies</p>
            <table>
              <thead><tr><th>Company</th><th>Company number</th><th>State</th><th>Status</th><th>Incorporated</th></tr></thead>
              <tbody>
                {rows.slice((current - 1) * SIZE, current * SIZE).map(({ company: c, via }) => (
                  <tr key={c.company_number} onClick={() => setOpen(c.company_number)}>
                    <td><button className="name">{c.name}</button>
                      {c.old_name && <small>{via === 'old name' && <b>Matched old name. </b>}Formerly {c.old_name}</small>}</td>
                    <td data-label="Number">{c.company_number}</td>
                    <td data-label="State">{c.state}</td>
                    <td data-label="Status"><span className={c.status === 'Active' ? 'tag on' : 'tag'}>{c.status}</span></td>
                    <td data-label="Incorporated">{date(c.incorporated)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <nav>
              <button disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
              <span>Page {current} of {pages}</span>
              <button disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
            </nav>
          </>
        )}
      </main>
      {selected && (
        <aside aria-label="Company details">
          <button autoFocus onClick={() => setOpen('')}>Close</button>
          <h2>{selected.name}</h2>
          <dl>
            {[['Company number', selected.company_number], ['Old name', selected.old_name || 'None listed'], ['State', selected.state],
              ['Status', selected.status], ['Incorporated', date(selected.incorporated)], ['Paid-up capital', rupees(selected.paid_up_capital_inr)]]
              .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </aside>
      )}
    </>
  );
}
