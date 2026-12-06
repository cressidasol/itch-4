# Gulabi Bakehouse — website

Plain static site: HTML, CSS, JavaScript and images. No build step, no server code.

## Deploy
Upload the contents of this folder (with `index.html` at the top level) to any static host:

- **Netlify / Cloudflare Pages:** drag the unzipped folder (or the zip, on Netlify Drop) into the dashboard.
- **Vercel:** `vercel deploy` inside this folder, framework "Other".
- **GitHub Pages:** push these files to a repo, Settings → Pages → deploy from branch root.
- **cPanel / shared hosting:** upload everything into `public_html/`.

You can also just double-click `index.html` to open it from your computer — no server needed.

To change the site, edit the source files in the repo's `bakery/` folder, then rebuild this folder with `node bakery/build.mjs`.

## Pages
- `index.html` — home with the floating 3D cake (`cake.js`, three.js bundled in `vendor/`)
- `menu.html` — menu with photos and INR prices
- `order.html` — order slip; sends the finished order to WhatsApp

## Before going live, replace the placeholders
- WhatsApp number `919800000000` (in `index.html`, `order.html`)
- Address, phone, email, FSSAI number (`index.html` footer and Visit section, all footers)
- Prices and items: `site.js` (`menu` list). Photos: `img/` (Unsplash placeholders — swap in your own, same file names)
