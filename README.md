# Waypoint

A tabbed desktop web browser for Windows, built on Electron (Chromium).

## Run

```powershell
npm install
npm start
```

## Features

- Tabs: open, close, drag to reorder, middle-click to close, right-click menu, mute, reopen closed tabs
- Address bar that takes URLs or searches (DuckDuckGo), with suggestions from history and bookmarks
- Back / forward / reload / stop / home, mouse back/forward buttons
- Bookmarks (star or Ctrl+D) and a bookmarks bar
- History page with search and clear
- New tab page with your bookmarks and most-visited sites
- Find in page, zoom, print, full screen, developer tools
- Downloads with progress and "Show in folder"
- Permission prompts for camera, microphone, location, notifications
- Friendly error pages, light and dark themes, tabs restored on restart

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+T / Ctrl+W | New tab / close tab |
| Ctrl+Shift+T | Reopen closed tab |
| Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+1…9 | Switch tabs |
| Ctrl+L, Alt+D, F6 | Focus address bar |
| Alt+Left / Alt+Right | Back / forward |
| Ctrl+R, F5 (Ctrl+F5 bypasses cache) | Reload |
| Ctrl+F, F3 | Find in page |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom in / out / reset |
| Ctrl+D | Bookmark page |
| Ctrl+Shift+B | Show/hide bookmarks bar |
| Ctrl+H | History |
| F11 / F12 | Full screen / developer tools |

## Code

- `src/main.js` – window, tabs, navigation, shortcuts, menus, permissions, downloads, storage
- `src/preload.js` – bridge for the toolbar UI
- `src/ui/` – tab strip, toolbar, bookmarks bar, find bar
- `src/pages/` – built-in `waypoint://newtab`, `waypoint://history` and error pages

Change the search engine with `SEARCH_NAME` / `SEARCH_URL` at the top of `src/main.js`.

Self-test: set `WAYPOINT_SMOKE` to an output folder and run `npm start`; it drives the browser,
saves screenshots and `report.json` there, then exits.
