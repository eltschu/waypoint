# Waypoint — notes for Claude

Waypoint is a desktop web browser built on Electron. Entry point `src/main.js` (main
process); the browser UI is `src/ui/`; the built-in pages (new tab, search, history,
settings, passwords, error) are `src/pages/`.

## Versioning
- Semver `MAJOR.MINOR.PATCH` in `package.json`.
- **Use the third number (PATCH) for small changes** — bug fixes, copy tweaks, small
  polish (e.g. 1.7.0 → 1.7.1).
- Bump MINOR for a new user-facing feature (e.g. 1.7.x → 1.8.0).
- Releases are driven by the version tag / the Release workflow; installed copies
  auto-update from GitHub releases.

## Releasing
- The owner is asked before each release. Merge the work branch to `main`, then run the
  Release workflow (tag pushes may be refused here, so dispatch
  `release.yml` with `ref=main` via `gh api` instead).
- Wait for `latest.yml` plus the Setup/Portable/zip assets before calling a release done.

## Commits
- The owner does NOT want AI co-author/attribution lines in commits. Do not add them.
- Commit as the owner's git identity (`POTUS Dev <dev@potus.local>`).

## Errors
- Uncaught main-process errors are caught in `src/main.js` (`logError`), written to
  `<userData>/logs/errors.log`, and surfaced as a toast instead of Electron's default
  "A JavaScript error occurred in the main process" dialog. Menu › Open error log opens it.

## Self-test
- `src/main.js` has an in-app smoke test that exercises each feature and captures
  screenshots; it runs on the owner's Windows PC (screenshots may fail when the screen is
  locked). Keep it updated when adding features.
