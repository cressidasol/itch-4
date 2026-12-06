# Crumb & Glow bakery

Shop site (home, menu, collection orders, gift tokens) plus a password-protected admin panel.
Runs on **Cloudflare Workers** with a **D1** database. Free plan is enough.

- `public/`: the pages (served as static assets)
- `src/worker.js`: the API (`/api/*`) and uploaded photos (`/uploads/*`)
- `lib/`: menu, orders and tokens logic; WhatsApp messages
- `migrations/`: database tables and the starting menu

## Deploy (first time)

You need Node.js 22 or newer and a free Cloudflare account.

```bash
npm install
npx wrangler login
npx wrangler d1 create crumb-and-glow
```

Copy the `database_id` it prints into `wrangler.toml` (replace `REPLACE_WITH_YOUR_D1_DATABASE_ID`).
Change `SHOP_NAME`, `SHOP_ADDRESS` and the other `[vars]` there too.

```bash
npx wrangler secret put ADMIN_PASSWORD
npm run deploy
```

Wrangler prints the site address (`https://crumb-and-glow.<you>.workers.dev`).
The admin panel is at `/admin`. Add your own domain in the Cloudflare dashboard: Workers, crumb-and-glow, Settings, Domains.

Later updates: `npm run deploy` again. Orders and menu changes are kept.

## Run locally

```bash
echo "ADMIN_PASSWORD=pick-a-local-password" > .dev.vars
npm run dev
```

Open http://localhost:8787. Tests: `npm test`.

## How it works

- **Orders**: customers pick items, a collection day and time slot. Payment is at collection.
  Prices are always recalculated on the server. Closed days: `CLOSED_DAYS` (0 = Sunday, 1 = Monday, comma-separated).
- **Admin**: new orders appear within 15 seconds with a beep. Confirm, mark ready or reject.
  Menu: add, edit, delete, mark sold out, upload photos (resized in the browser).
- **WhatsApp**: on confirm/ready/reject the admin panel opens WhatsApp with the message already written.
  Press send. Automatic sending is optional: set up the WhatsApp Cloud API with a template named `order_update`
  whose body contains `{{1}}`, then `npx wrangler secret put WA_TOKEN` and `npx wrangler secret put WA_PHONE_ID`.
- **Gift tokens**: online requests stay pending until paid at the counter; then "Paid, send code" sends the code
  by WhatsApp. Tokens sold at the counter are active at once. Tokens are spent at checkout and refunded if the order is rejected.

## Backups

```bash
npx wrangler d1 export crumb-and-glow --remote --output backup.sql
```
