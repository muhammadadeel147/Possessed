# Installing the Possessed extension

Possessed is not on the Chrome Web Store yet. Install it unpacked:

1. Download `possessed-extension.zip` from the latest GitHub Release (or build it yourself with `pnpm package:ext`, which writes the zip to the repo root).
2. Unzip it to a folder you will keep. Chrome loads the extension from that folder, so don't delete it.
3. Open `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the unzipped folder.
6. Click the puzzle-piece icon in the toolbar and pin **Possessed**.

Chrome 116 or later is required. On-device AI needs Chrome 138 or later on a machine that supports Gemini Nano.

## Using it

Click the Possessed icon to open the Séance Console in the side panel. It works on normal web pages, including `localhost`. Chrome blocks extensions on `chrome://` pages, the Chrome Web Store and some other built-in pages; the console says so when that happens.

Keyboard shortcuts (change them at `chrome://extensions/shortcuts`):

| Shortcut | Action |
| --- | --- |
| Alt+Shift+P | Possess the page with the spirits the audit finds, or release them |
| Alt+Shift+V | Enter the Void (hear the page as a screen reader would) |
| Alt+Shift+E | Begin the exorcism |

## Permissions

- **activeTab, scripting:** run Possessed on the tab you open it on, only when you click the icon or use a shortcut.
- **storage:** keep your settings on this device.
- **sidePanel:** show the Séance Console.
- **Allow image access** (optional, in Settings): grants access to all sites so AI tiers can read image pixels from other origins to write alt text. Without it, alt text comes from prebaked answers, the page context and heuristics.

## Cloud AI

Cloud AI is **off** by default in the extension. No page content leaves your browser until you turn on **Allow cloud AI fallback** in Settings. The **Cloud API address** setting defaults to the public Possessed function, `https://possessed-rust.vercel.app/api`. Change it to your own deployment, or to `http://localhost:5173/api` for local development. On-device AI is always tried first.
