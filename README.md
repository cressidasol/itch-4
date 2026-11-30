# Ledgerline

Invoicing and payment reconciliation for small businesses. Three pipelines feed one ledger:

1. **Website & gateways**: webhooks from Stripe, Razorpay, Cashfree, PayPal, or any website (HMAC-signed). A paid tax invoice is created and a receipt emailed. Hosted invoice links create Stripe Checkout sessions or Razorpay payment links.
2. **Bank transfers**: CSV, Excel or PDF statements parsed in the browser, or bank alert emails forwarded to `reconcile+<id>@…`. Credits are matched by reference, then exact amount within ±7 days, then fuzzy client name, with TDS (1/2/5/10%), fee (≤3.5% or 50.00) and lump-sum detection.
3. **Dashboard, API & CSV**: manual invoices, bulk CSV, REST API, overdue reminder emails, white-label client portal, accountant CSV export (CGST/SGST/IGST columns).

No dependencies. Node 22.13+ (`node:sqlite`, `node:http`).

```bash
npm start      # http://localhost:3000
npm test
```

## Configuration (env)

| Variable | Purpose |
| --- | --- |
| `PORT`, `BASE_URL` | Server port and public URL (used in pay links, webhook URLs, `Secure` cookie when https) |
| `DB_FILE` | SQLite path, default `data/ledgerline.db` |
| `APP_SECRET` | **Required in production.** Encrypts stored gateway keys (AES-256-GCM) |
| `RESEND_API_KEY`, `MAIL_FROM` | Email delivery. Without it, mail stays in the Outbox |
| `INBOUND_SECRET`, `INBOUND_DOMAIN` | Inbound bank-alert email webhook (`POST /inbound/email`, header `x-inbound-secret`, JSON `{to, from, subject, text}`) |

## Layout

- `lib/match.js`, `lib/statement.js`: matching engine and statement parsers (pure; also served to the browser)
- `lib/ledger.js`: the ledger: invoices, payments, bank lines, dunning
- `lib/gateways.js`: webhook verification, checkout creation, secret sealing
- `lib/pages.js`: hosted invoice (print = PDF) and client portal
- `public/`: landing page (`index.html`, `landing.js`), app (`app.html`, `app.js`), docs, legal pages
- `founder/`: unit economics and business plan

## Not built yet

- Billing for Ledgerline's own subscription (trial/plan enforcement)
- Gmail OAuth / SMTP per user (email goes through Resend with the user's verified sender)
- LLM fallback for unreadable PDF statement lines (they are counted and reported)
- Team seats, multi-business, credit notes
