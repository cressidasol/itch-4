# Gulabi Bakehouse — bakery site

Static site, no build step. Serve the folder and open `index.html`:

    cd bakery && python3 -m http.server 8000

- `index.html` — home with the floating 3D cake (`cake.js`, three.js vendored in `vendor/`)
- `menu.html` — filterable menu with INR prices
- `site.js` — menu data and prices (edit here), `icons.js` — item illustrations
- WhatsApp number, address and FSSAI number are placeholders: search for `919800000000`, `Lane 6` and `FSSAI`.
