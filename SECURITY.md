# Security and public-release checklist

KasKelas is a browser-only class-cash record keeper. It is not a multi-user service or an access-control boundary. A PIN only gates the UI on the current browser; anyone able to inspect or modify that browser profile can access its local data. Do not store sensitive student, guardian, health, or disciplinary information in this app.

## Before a public release

- Deploy only over HTTPS and configure the hosting provider with a restrictive Content Security Policy, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a suitable `Permissions-Policy`. Confirm these response headers on the deployed site; a client-side build cannot enforce host headers.
- Use an approved privacy notice and confirm the lawful basis, guardian/school permissions, retention period, access roles, incident process, and applicable child-data rules with the school owner. Collect only data strictly necessary for class accounting.
- Restrict Google OAuth to `spreadsheets.currentonly`. The app has no server-side authorization layer; use only a dedicated spreadsheet, review its sharing list, and back it up before sync. Same-named app tabs are overwritten during sync; the reset action changes local app data only and does not erase Google Sheets or backups.
- Treat the optional PIN as a convenience lock, not authentication. It is PBKDF2-hashed in the browser, but local data and lock state remain accessible to a person controlling the device/browser.
- Verify Firebase project ownership, authorized domains, OAuth consent-screen settings, API restrictions, hosting access controls, secrets, backups and recovery using the actual production project. The Firebase web API key is a public client identifier, not a server secret; restrict it to intended APIs and origins in the provider console.
- Run the CI build, TypeScript check, dependency advisory scan, secret scan across the full Git history, and manual security review. Resolve findings against the actual Bun lockfile. Do not treat a successful build as security approval.
- Test backup/restore, reset, authorization revocation, concurrent edits and sync failure/recovery using synthetic data only. Do not test against real student records without owner approval and a verified backup.

## Reporting vulnerabilities

Do not include student data, credentials, OAuth tokens, or private deployment details in public issues. Report suspected vulnerabilities privately to the repository owner.
