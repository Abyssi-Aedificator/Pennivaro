# Pennivaro

Pennivaro is a local-first personal finance ledger for importing bank statements, organizing transactions, and tracking account activity.

## Features

- Royal Bank of Canada (RBC) CSV imports with previews and duplicate detection.
- Monthly income, spending, and net movement summaries in CAD, with account and transaction filters.
- Customizable transaction categories and automatic transaction rules.
- Desktop-style sidebar navigation, with smooth-scrolling shortcuts to Settings sections.
- Light, Dark, and System appearance modes.
- Local database backup, restore, and CSV export.

## Getting started

Install Node.js 20 or later, then run the following from the repository root.

```sh
npm start
```

Alternatively, run `node server.js` directly.

Open [http://127.0.0.1:8080](http://127.0.0.1:8080) in your browser. The local server serves the application on your device. No dependencies, account, or external service is required.

## Statement import

Select the bank under **Settings → Bank import**, then choose **Import statement** in the Ledger and select a CSV file. RBC is the currently supported bank.

| RBC CSV column | Pennivaro field |
| --- | --- |
| `Type de compte` | Account |
| `Date de l'opération` | Transaction date |
| `Description 1` | Transaction name |
| `CAD` | Signed amount in Canadian dollars |

The importer supports UTF-8 and Windows-1252 encoding, month/day/year dates, and quoted fields. Preview and review valid rows before importing. Repeated imports skip previously imported transactions.

## Transaction rules

Create rules under **Settings → Transaction rules** to match a transaction's original name or account by text. A rule can set a new transaction name, account, or category.

Enabled rules run in priority order during import, and the first matching rule is applied. Use **Apply rules** in the Ledger or Settings to process existing transactions. Original statement names and account types are retained for duplicate detection.

## Local data

Transactions, categories, rules, bank and theme preferences are stored in the browser's IndexedDB database. Financial data is processed on the device. The RBC account-number column is unused.

Use **Settings → Local database** to download a JSON backup or restore an existing backup. The Ledger provides a CSV export of the selected month's transactions and account. Backups are portable between browsers.

## Development

| Path | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `icon.png` | Single-page interface and branding |
| `src/app.js` | Interface, settings, and workflow logic |
| `src/import.js` | Bank-specific CSV parsing and duplicate detection |
| `src/rules.js` | Transaction rule validation and application |
| `src/db.js` | IndexedDB access |
| `server.js` | Local static file server |
| `tests/` | CSV import and transaction rule tests |

Run `npm test` (or `node --test`) to execute the automated tests. Test fixtures use fictional financial data.

## Contributing

Contributors should follow the [repository guidelines](AGENTS.md) when proposing or implementing changes.

## License

Pennivaro is licensed under the [GNU General Public License v3.0](LICENSE).
