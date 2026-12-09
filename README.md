# KasKelas — Class Cash Contributions

KasKelas is a browser-based app for recording weekly class contributions, tracking student payment status, and viewing weekly/monthly summaries and class cash flow. It is intended for a class treasurer or teacher using a trusted device. It is **not** a multi-user service or a security boundary.

> **Student-data caution:** Do not enter sensitive student, guardian, health, disciplinary, or other unnecessary personal information. The optional PIN only locks the app interface on the current browser; it does not protect data from someone with access to the browser profile or device. Review [`SECURITY.md`](SECURITY.md) before any public deployment.

## Features

- Student roster and active/inactive status.
- Weekly contribution records, partial payments, advance payments, and outstanding balances.
- Weekly and monthly summaries and class cash flow.
- JSON export/import for backup and recovery.
- Optional Google Sheets import/export using user-authorized Google sign-in.
- Optional UI PIN lock; PINs set by this version are stored as PBKDF2 hashes. Existing legacy plaintext PINs are upgraded after a successful unlock.

## Requirements

- Node.js 22 or a compatible current Node.js release.
- Bun (recommended; the repository includes `bun.lock`).
- A modern browser. Use HTTPS for a hosted deployment; Web Crypto requires a secure context (HTTPS or localhost).

## Run locally

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite (normally `http://localhost:3000`). To validate before submitting changes:

```sh
bun run lint
bun run build
bun audit
```

The equivalent npm scripts are `npm run lint` and `npm run build`; the supported committed lockfile is `bun.lock`, so use Bun for reproducible dependency installs and advisory checks.

## Demo data and first use

In development, the app loads clearly synthetic records labelled “Contoh Siswa.” A fresh production install starts with an empty roster and payment history by default. To explicitly enable synthetic demo records for a production preview, set `VITE_ENABLE_DEMO_DATA=true` at build time. Keep it false for real deployments.

Use **Settings → Data** to export a JSON backup, restore a backup, load demo data, or clear local student/payment/expense records. Loading or clearing data only changes this app’s local browser storage. It does **not** remove linked Google Sheets, downloaded JSON backups, other browser profiles, or copies held elsewhere. Export a backup before a destructive action if the local records matter.

Data is stored in the browser’s local storage on the device. Clearing browser data, switching devices/profiles, or losing the device may make the records unavailable; keep backups in an appropriately protected location. A JSON backup contains the records and should be handled as private data.

## Google Sheets

Google sign-in requests the `https://www.googleapis.com/auth/spreadsheets.currentonly` scope, which permits access to spreadsheets the user has opened with this app. The app offers these database tabs:

- `Siswa`
- `Pembayaran`
- `Rekap Mingguan`
- `Rekap Bulanan`
- `Cashflow`

**Use a dedicated spreadsheet for KasKelas.** When connecting an existing sheet, the app may create missing tabs and its sync replaces the app data in the named tabs. Sync clears those tab data columns to remove stale rows, then writes the local app state. Never select a spreadsheet containing other information. Review who can access the spreadsheet and make a Google Sheets copy before syncing. The app does not manage Google Drive sharing permissions. Pulling from a sheet replaces the corresponding local roster, payment, and expense data; back up local data first.

A local reset does not delete anything in Google Sheets. To remove a remote copy, use Google Sheets directly and verify that the correct file is selected before deleting it.

## PIN and privacy limits

Set or change the optional PIN in **Settings → PIN**. This release hashes new PINs with PBKDF2-SHA-256 in the browser and upgrades an old plaintext PIN after a successful unlock. Hashing is an improvement for accidental exposure in stored settings, not a substitute for server-side access control or device security. Because the application and data are client-side, someone controlling the browser profile can inspect or alter local data, bypass the UI lock, or use an already authorized browser session. Do not treat PIN entry as identity verification.

Collect only information needed to account for class contributions. Before using real student records, the school owner should decide and document collection purpose, guardian/school permissions, sharing, access roles, retention, backup handling, and incident response. Avoid public links to sheets containing student records.

## Deployment and release checks

KasKelas is a client-side Vite app. A successful build does not secure a hosting account, Firebase project, OAuth configuration, or Google spreadsheet. Before a public launch:

1. Review and test the current CI workflow, which installs from the Bun lockfile and runs TypeScript checks, a production build, and `bun audit`.
2. Deploy over HTTPS and configure hosting response headers, including a restrictive Content Security Policy, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, a referrer policy, and an appropriate Permissions Policy. Verify the actual deployed responses.
3. Check Firebase project ownership, authorized domains, OAuth consent-screen configuration, API restrictions, host access controls, backup/recovery, and secret handling in the live provider consoles.
4. Test sign-in, authorization revocation, sheet linking, sync overwrite, pull, backup/restore, and reset using synthetic records only.
5. Complete the school owner’s privacy and child-data review before entering real student information.

See [`SECURITY.md`](SECURITY.md) for the release checklist and vulnerability reporting guidance. Do not publish the repository or deploy it for real student data solely because the checks pass.

## Project scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the Vite development server on port 3000. |
| `bun run lint` | Run the TypeScript compiler without emitting files. |
| `bun run build` | Build the production client into `dist/`. |
| `bun run preview` | Preview the production build locally. |
| `bun audit` | Check dependencies in `bun.lock` for known advisories. |

## Repository status

This README documents the current security-readiness branch. Review its changes before merging; merging and deployment are separate decisions. Keep the repository private unless the owner explicitly decides otherwise.
