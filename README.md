# Botty onboarding website

The setup website for Botty. It's plain HTML, CSS and JavaScript, with no build step. GitHub Pages serves it from the root of `main`.

| File | What it holds |
| --- | --- |
| `index.html` | All the text, including the setup steps and packages |
| `style.css` | Colors and layout |
| `page.js` | Step picker, packages, demos and copy buttons |
| `visuals.js` | The 3D models drawn as text characters |
| `three.min.js` | three.js, the 3D library (license in `three.LICENSE.txt`) |

`downloads/` holds the Mac app. When it changes, update the version, link and SHA-256 code in step 4 of `index.html`, then the version in `version.json`. Installed copies of Botty read that file to see if there's an update.

This repository is public. Don't add keys, trading data or bot code.
