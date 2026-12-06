# Crumb & Glow bakery

Shop website with online collection orders, gift tokens and a password-protected admin panel.
No dependencies: Node 22.13+ (built-in `node:sqlite` and `node:http`).

```bash
cd bakery
ADMIN_PASSWORD='choose-a-long-password' npm start   # http://localhost:3100, admin at /admin
npm test
```

## How it works

1. A customer adds items on **/menu**, picks a collection date and time on **/order**, and gives their WhatsApp number. Prices are always recalculated on the server.
2. The order appears in **/admin → Orders** within 15 seconds, with a sound and a counter in the tab title.
3. The shop taps **✓ Confirm & WhatsApp**. WhatsApp opens (phone app or WhatsApp Web) with the confirmation already written to the customer; press send. Later: **Ready for collection** (sends a "ready" message), then **Collected**. **Can't do it** cancels and tells the customer; any gift token money goes back on the token.
4. **/admin → Menu**: add, edit or delete items, upload a photo, and flip **In stock** off to show "Sold out today" without deleting.
5. **/admin → Gift tokens**: customers request a token on **/tokens**; once they've paid, **Paid, send code** activates it and WhatsApps them the code. Tokens sold at the counter can be created directly. Codes are redeemed at checkout and the balance carries over.

Customers pay when they collect (card or cash). There is no online payment.

## Automatic WhatsApp (optional)

Without setup, every message is a one-tap `wa.me` link sent from the shop's own WhatsApp. To send automatically instead, use the
WhatsApp Cloud API (Meta Business account, a dedicated phone number, and an approved message template):

1. In Meta Business Manager create a template, e.g. name `order_update`, language `en`, body `Update from Crumb & Glow: {{1}}`.
2. Set `WA_TOKEN` (permanent access token) and `WA_PHONE_ID` (phone number ID). Optional: `WA_TEMPLATE`, `WA_LANG`.

If an automatic send fails, the admin panel falls back to the `wa.me` link.

## Configuration (env)

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | none | **Required** to use /admin. At least 10 characters. |
| `PORT` | `3100` | HTTP port |
| `DATA_DIR` | `bakery/data` | SQLite database and uploaded photos. **Must be on a persistent disk.** |
| `COUNTRY_CODE` | `44` | Added to local numbers that start with 0 (use `91` for India) |
| `CLOSED_DAYS` | `1` | Weekdays the shop is closed, 0 = Sunday … 6 = Saturday, comma-separated (`""` for none) |
| `TZ` | server's | Shop timezone, e.g. `Europe/London`, so "today" is right |
| `TRUST_PROXY` | off | Set `1` behind a reverse proxy / load balancer (real client IPs, HTTPS cookies) |
| `BASE_URL` | none | Public URL; if it starts with `https` the admin cookie is marked Secure |
| `SHOP_NAME`, `SHOP_ADDRESS`, `CURRENCY` | Crumb & Glow, 12 Mill Lane, £ | Used in WhatsApp messages |
| `WA_TOKEN`, `WA_PHONE_ID`, `WA_TEMPLATE`, `WA_LANG` | none | Automatic WhatsApp (see above) |

## Hosting

Any host that runs a Node 22 process with a persistent disk works (a small VPS, Railway or Render with a volume, Fly.io with a volume).
Start command `node server.js` from the `bakery/` folder; mount the volume at `DATA_DIR`; serve over HTTPS.
Back up `DATA_DIR/bakery.db` regularly: it holds every order and gift token.

## Layout

- `server.js`: routes, admin login (HttpOnly SameSite=Strict session cookie, rate-limited), uploads, static files
- `lib/store.js`: SQLite schema, menu, orders, gift tokens, validation
- `lib/whatsapp.js`: message text, `wa.me` links, optional Cloud API sending
- `lib/seed.js`: the first-run menu (after that, the admin panel owns the menu)
- `public/`: shop pages (`index`, `menu`, `order`, `tokens`) and `admin.html`
