# Waypoint

A desktop web browser for Windows with its own look: the whole window is one field
of colour, pages float on it as cards, and everything moves. Built on Electron (Chromium).

## Download

**[⬇ Download Waypoint for Windows](https://github.com/eltschu/waypoint/releases/latest)**.
None of these need admin rights; pick one from the latest release:

| File | What it is |
| --- | --- |
| `Waypoint-Setup-<version>.exe` | **Installer.** Installs for your Windows account only, adds desktop and Start menu shortcuts, and updates itself. |
| `Waypoint-Portable-<version>.exe` | **Portable.** Nothing to install: double-click to run. Keeps its data in a `Waypoint Data` folder next to the .exe, so it works from a USB stick. |
| `Waypoint-<version>-win.zip` | **Zip.** Unzip anywhere and run `Waypoint.exe`. |

The installed version keeps itself up to date: it checks this repo's releases in the background,
downloads new versions, and installs them the next time you restart it (or right away from the
**Update** button in the toolbar). Portable and zip copies show the **Update** button when a new
version is out, and it takes you to the download.

On a school or work computer, follow that organization's rules about installing and running apps.

> Windows may say "Windows protected your PC" because the installer isn't code-signed.
> Click **More info → Run anyway**.

## Publish a new version

Bump `version` in `package.json`, commit, then tag and push:

```powershell
git tag v1.2.0
git push origin main --tags
```

GitHub Actions builds the installer and publishes the release; every installed Waypoint
picks it up.

## Build it yourself

```powershell
npm install
npm run dist
```

That builds `dist\Waypoint-Setup-<version>.exe`. Run it to install Waypoint for your user
(no admin needed), with Start menu and desktop shortcuts. The installer also lists Waypoint
under **Settings › Apps › Default apps**, so you can make it your default browser there; it
never changes your default browser by itself.

> Windows can't open the installer tool from very long folder paths (over 260 characters).
> If `npm run dist` fails with "could not open file", build from a shorter folder such as
> `C:\dev\waypoint`.

To run straight from the source instead: `npm start`.

## What it does

**Browsing**
- Tabs you can drag, pin, mute and reopen, along the top or down the side
- **Split view**: two tabs side by side, drag the gap to resize (`Ctrl+\`)
- **Command palette** (`Ctrl+K`): jump to any tab, bookmark or history page, or run any action
- **Waypoint Search**: its own results page (web results, a Wikipedia panel, your history)
- Bookmarks, bookmarks bar, history, downloads, find in page, zoom, print, screenshots

**Privacy and speed**
- **Private tabs** (`Ctrl+Shift+N`): cookies, site data and cache live in memory only and are
  wiped when the last private tab closes. No history, not restored after a restart, never synced
- **Tor for private tabs**: send private tabs through Tor (Tor Browser or the Tor service running on
  the PC) to hide your IP address and open `.onion` sites. If Tor stops, private tabs stop loading
  rather than going around it
- **Tracker & ad blocker**: stops pages loading well-known ad and tracking servers.
  The shield in the address bar shows what it blocked; allow a site from there if it misbehaves
- **Maximum privacy**: also strips tracking codes from links (`utm_`, `fbclid`, `gclid`…), blocks
  cookies from other sites on the page, upgrades to HTTPS (falling back if a site has none), hides your
  IP from WebRTC and sends Global Privacy Control
- **Clear site data on close**: optionally sign out of everything each time Waypoint closes
- **Sleeping tabs**: tabs you haven't used for a while let go of their memory and wake
  where they were (back/forward history included) when you click them
- One window at a time; links opened from other apps arrive as tabs

**Password manager**
- Offers to save passwords when you sign in, and fills them in next time. A key in the address bar
  shows the logins saved for the site; right-click a password box to suggest a strong password
- Passwords are encrypted with your Windows account (DPAPI) on the PC, and sync inside your
  passphrase-encrypted account file if you sign in. Private tabs never save passwords
- The Passwords page (menu or `Ctrl+K` › Passwords): search, show, copy, edit, delete, a generator,
  and CSV import/export, which is how passwords come over from Edge, Chrome, Firefox or Bitwarden

**Make it yours** (`Ctrl+,`)
- 7 themes or your own colour, light / dark / match Windows
- **Dark websites** (`Ctrl+Shift+D` or the moon button): every site goes dark. Sites with
  their own dark design use it; the rest are darkened with photos left as they are
- New tab backgrounds (aurora, dusk, ocean, night sky, or your own picture), clock and greeting
- Floating or edge-to-edge pages, compact mode, animation level, the logo loading screen

**Claude**
- A floating Claude button (`Ctrl+Shift+Space`) opens claude.ai beside any page
- Right-click selected text → Ask Claude; menu → Ask Claude about this page

**Accounts & sync**
- Sign in with an account name and passphrase to keep bookmarks, history, settings and open
  tabs the same on every computer. Data is encrypted with your passphrase (AES-256-GCM) and
  stored in a folder that already syncs between your PCs, such as OneDrive. There is no
  Waypoint server.
- The account button lists tabs open on your other computers; they also show on the new tab page
  and in the command palette. Choose per computer what syncs; see every computer on the account
- **Import from Edge, Chrome or Brave** (Settings › Import): bookmarks and history, from any profile.
  Nothing is removed from the other browser, and what you import syncs to your other computers

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+K | Command palette |
| Ctrl+T / Ctrl+W | New tab / close tab |
| Ctrl+Shift+N | New private tab |
| Ctrl+Shift+T | Reopen closed tab |
| Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+1…9 | Switch tabs |
| Ctrl+\ | Split view on / off |
| Ctrl+L, Alt+D, F6 | Focus address bar |
| Alt+Left / Alt+Right | Back / forward |
| Ctrl+R, F5 (Ctrl+F5 bypasses cache) | Reload |
| Ctrl+F, F3 | Find in page |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom in / out / reset |
| Ctrl+D | Bookmark page |
| Ctrl+Shift+B | Show/hide bookmarks bar |
| Ctrl+Shift+D | Dark websites on / off |
| Ctrl+Shift+S | Screenshot page |
| Ctrl+Shift+Space | Claude |
| Ctrl+H / Ctrl+, | History / settings |
| F11 / F12 | Full screen / developer tools |

## Code

- `src/main.js`: window, tabs, private tabs and Tor, split view, sleeping tabs, navigation, shortcuts, menus, settings, storage, updates
- `src/blocker.js`: the tracker & ad blocker's domain list and matcher
- `src/search.js`: Waypoint Search back end
- `src/sync.js`: encrypted account sync (bookmarks, history, settings, open tabs per computer)
- `src/privacy.js`: link cleaning, HTTPS upgrades, finding Tor
- `src/importer.js`: import from Edge, Chrome and Brave
- `src/passwords.js`, `src/tab-preload.js`: password manager (CSV, generator; sign-in detection and filling in pages)
- `src/theme.js`: theme presets and colour tokens
- `src/ui/`: the browser chrome (tabs, toolbar, command palette, loader, Claude button)
- `src/pages/`: built-in pages: `waypoint://newtab`, `search`, `history`, `settings`, error pages
- `build/`: installer icon and the Default apps registration

Self-test: set `WAYPOINT_SMOKE` to an output folder and run `npm start`; it drives the browser
through every feature, saves screenshots and `report.json` there, then exits.
