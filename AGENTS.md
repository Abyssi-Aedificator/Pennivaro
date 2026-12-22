# Repository Guidelines

## Project Structure & Module Organization

Pennivaro is a dependency-free, single-page personal finance application built with HTML, CSS, JavaScript ES modules, and IndexedDB.

- `index.html`, `styles.css`, and `icon.png` define the interface and branding.
- `src/app.js` manages the ledger, settings, and user workflows.
- `src/import.js` handles bank-specific CSV parsing and duplicate detection.
- `src/rules.js` validates and applies transaction rules.
- `src/db.js` manages IndexedDB operations.
- `server.js` serves approved application files locally.
- `tests/` contains automated JavaScript tests.
- Keep `LICENSE` intact.

## Build, Test, and Development Commands

Use Node.js 20 or later. Dependencies and a build step are unnecessary.

- `npm start` or `node server.js` — run the app at `http://127.0.0.1:8080`.
- `npm test` or `node --test` — run the built-in Node.js test runner.
- `node --check src/app.js` — check JavaScript syntax.
- `git status --short` — review local changes before starting work.
- `git diff` — inspect changes to tracked files before committing.

## Coding Style & Naming Conventions

Use two-space indentation, camelCase for JavaScript names, and kebab-case for CSS classes and HTML IDs. Keep browser UI logic separate from import, rule, and database logic. Reuse existing theme variables for Light and Dark styles. Preserve original imported transaction details for duplicate detection, and store monetary amounts as integer cents.

## Testing Guidelines

Use `node:test` and `node:assert/strict`. Name tests `*.test.js` under `tests/` and describe their expected behavior. Cover bank mappings, malformed CSV rows, duplicate imports, rule matching, and compatibility with existing local data. Use synthetic fixtures only. For workflow changes, verify relevant behavior in a local browser, including theme and navigation changes.

## Commit & Pull Request Guidelines

- Write short, descriptive commit messages in the imperative mood.
- Keep each commit focused on a coherent change.
- Update `README.md` and `changelog.txt` when features or development commands change.
- Open pull requests with a summary, relevant verification results, and links to related issues when available.
- Include UI screenshots with fictional transactions for visual changes.

## Security & Configuration

Keep financial data local to the browser. Never commit real bank statements, account numbers, backups, credentials, or personal transaction records. Keep the development server bound to localhost, and preserve existing IndexedDB data when changing its schema or settings.
