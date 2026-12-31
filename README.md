# Company search
Search 600 fictional Indian companies by name, old name or company number.

Run: `npm install`, then `npm run dev`. Test: `npm test`. Build: `npm run build`.

## How it works
- The browser loads `public/companies.csv` (unchanged). No backend or database.
- `src/search/search.ts`: ignores case, punctuation and Pvt/Ltd; allows 0, 1 or 2 typos by word length (2 for numbers); ranks exact, then prefix, then typo matches.
- Ignores filler words like "companies" and recognises a state or status typed in the search box.
- `src/App.tsx`: filters, sorting, 20 per page, side panel, shareable URL.

## Limits
- Very short words (1–3 letters) must be typed correctly.
- Search scans every record, fine for 600 but not for millions (that needs a server-side index).
