# Harvest website

The public website for Harvest. It's plain HTML, CSS and JavaScript, with no build step. GitHub Pages serves it from the root of `main`.

| File | What it holds |
| --- | --- |
| `index.html`, `page.js` | The public page and its demos |
| `access.html`, `access.js` | Access requests, agreements and setup |
| `admin.html`, `admin.js` | Where the team answers requests |
| `guide.js` | Step picker and copy buttons for the setup guide |
| `api.js`, `config.js` | The connection to Supabase |
| `style.css` | Colors and layout |
| `visuals.js` | The 3D models drawn as text characters |
| `three.min.js` | three.js, the 3D library (license in `three.LICENSE.txt`) |

When you change a script or `style.css`, raise the `?v=` number after its name in the three `.html` files, so browsers don't mix old and new files.

The setup guide and the Mac app aren't here. They're in private storage that only approved customers can open. Installed copies of Harvest read `version.json` to see if there's an update.

This repository is public. Don't add keys, trading data, customers' details, the setup guide, the Mac app or bot code. The publishable key in `config.js` is the one exception, because it's meant to be public.
