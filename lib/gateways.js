// Gateway webhook verification + normalisation, and hosted checkout creation.
// Each parser returns a normalised event for ledger.gatewayPayment, or null to ignore.
import { createHmac, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';

const hmac = (key, data, enc = 'hex') => createHmac('sha256', key).update(data).digest(enc);
export function safeEq(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

// --- secrets at rest (gateway keys) ---
if (process.env.NODE_ENV === 'production' && !process.env.APP_SECRET) throw new Error('APP_SECRET must be set in production');
const KEY = () => createHash('sha256').update(process.env.APP_SECRET || 'dev-only-secret-change-me').digest();
export function seal(obj) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', KEY(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
export function unseal(s) {
  if (!s) return {};
  const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', KEY(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
}

const day = (unix) => new Date((unix || Date.now() / 1000) * 1000).toISOString().slice(0, 10);

// --- Stripe: Stripe-Signature: t=...,v1=... over `${t}.${body}` ---
export function stripe(raw, headers, secrets) {
  if (!secrets.stripe_webhook_secret) throw new Error('Stripe webhook secret not set');
  const parts = Object.fromEntries(String(headers['stripe-signature'] || '').split(',').map((p) => p.split('=')));
  if (!parts.t || Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) throw new Error('stale or missing timestamp');
  const sigs = String(headers['stripe-signature']).split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  const want = hmac(secrets.stripe_webhook_secret, `${parts.t}.${raw}`);
  if (!sigs.some((s) => safeEq(s, want))) throw new Error('bad signature');
  const e = JSON.parse(raw), o = e.data?.object || {};
  if (e.type === 'checkout.session.completed' && o.payment_status === 'paid') {
    return { source: 'stripe', external_id: o.payment_intent || o.id, amount: o.amount_total, currency: o.currency,
      customer: { name: o.customer_details?.name, email: o.customer_details?.email }, invoice_ref: o.metadata?.invoice_ref, date: day(e.created) };
  }
  if (e.type === 'payment_intent.succeeded' && !o.metadata?.checkout) {
    return { source: 'stripe', external_id: o.id, amount: o.amount_received ?? o.amount, currency: o.currency,
      customer: { name: o.shipping?.name, email: o.receipt_email }, invoice_ref: o.metadata?.invoice_ref, description: o.description, date: day(o.created) };
  }
  return null;
}

// --- Razorpay: X-Razorpay-Signature = hex HMAC(body) ---
export function razorpay(raw, headers, secrets) {
  if (!secrets.razorpay_webhook_secret) throw new Error('Razorpay webhook secret not set');
  if (!safeEq(headers['x-razorpay-signature'], hmac(secrets.razorpay_webhook_secret, raw))) throw new Error('bad signature');
  const e = JSON.parse(raw);
  const p = e.payload?.payment?.entity;
  if (!p || !['payment.captured', 'payment_link.paid', 'order.paid'].includes(e.event)) return null;
  const link = e.payload?.payment_link?.entity;
  return { source: 'razorpay', external_id: p.id, amount: p.amount, currency: p.currency,
    customer: { name: p.notes?.name || link?.customer?.name, email: p.email || link?.customer?.email },
    invoice_ref: p.notes?.invoice_ref || link?.notes?.invoice_ref, description: p.description, date: day(p.created_at) };
}

// --- Cashfree (2023-08-01): x-webhook-signature = base64 HMAC(timestamp + body) ---
export function cashfree(raw, headers, secrets) {
  if (!secrets.cashfree_secret) throw new Error('Cashfree secret not set');
  const want = hmac(secrets.cashfree_secret, `${headers['x-webhook-timestamp']}${raw}`, 'base64');
  if (!safeEq(headers['x-webhook-signature'], want)) throw new Error('bad signature');
  const e = JSON.parse(raw), d = e.data || {};
  if (e.type !== 'PAYMENT_SUCCESS_WEBHOOK') return null;
  return { source: 'cashfree', external_id: String(d.payment?.cf_payment_id), amount: Math.round(Number(d.order?.order_amount) * 100),
    currency: d.order?.order_currency, customer: { name: d.customer_details?.customer_name, email: d.customer_details?.customer_email },
    invoice_ref: d.order?.order_tags?.invoice_ref, date: (d.payment?.payment_time || '').slice(0, 10) || undefined };
}

// --- PayPal: verify by asking PayPal (their recommended path) ---
export async function paypal(raw, headers, secrets) {
  const { paypal_client_id: id, paypal_secret: sec, paypal_webhook_id: hook } = secrets;
  if (!id || !sec || !hook) throw new Error('PayPal credentials not set');
  const api = secrets.paypal_sandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  const tok = await fetch(`${api}/v1/oauth2/token`, { method: 'POST', body: 'grant_type=client_credentials',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${sec}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' } }).then((r) => r.json());
  const v = await fetch(`${api}/v1/notifications/verify-webhook-signature`, { method: 'POST',
    headers: { Authorization: `Bearer ${tok.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ auth_algo: headers['paypal-auth-algo'], cert_url: headers['paypal-cert-url'], transmission_id: headers['paypal-transmission-id'],
      transmission_sig: headers['paypal-transmission-sig'], transmission_time: headers['paypal-transmission-time'], webhook_id: hook, webhook_event: JSON.parse(raw) }) }).then((r) => r.json());
  if (v.verification_status !== 'SUCCESS') throw new Error('bad signature');
  const e = JSON.parse(raw), r = e.resource || {};
  if (e.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return null;
  return { source: 'paypal', external_id: r.id, amount: Math.round(Number(r.amount?.value) * 100), currency: r.amount?.currency_code,
    customer: { name: r.payee?.display_name, email: r.payer?.email_address }, invoice_ref: r.custom_id || r.invoice_id, date: (r.create_time || '').slice(0, 10) || undefined };
}

// --- Universal: any website. X-Ledgerline-Signature = hex HMAC(body, account webhook secret) ---
export function universal(raw, headers, secrets, account) {
  if (!safeEq(headers['x-ledgerline-signature'], hmac(account.webhook_secret, raw))) throw new Error('bad signature');
  const e = JSON.parse(raw);
  if (!e.order_id || !(Number(e.amount) > 0)) throw new Error('order_id and amount are required');
  return { source: 'web', external_id: String(e.order_id), amount: Math.round(Number(e.amount) * 100), currency: e.currency,
    customer: e.customer || {}, invoice_ref: e.invoice_ref, description: e.description, date: e.paid_at?.slice(0, 10) };
}

export const parsers = { stripe, razorpay, cashfree, paypal, universal };

// --- Hosted payment link checkout ---
export async function createCheckout(inv, secrets, returnUrl) {
  if (secrets.stripe_secret_key) {
    const body = new URLSearchParams({ mode: 'payment', success_url: `${returnUrl}?paid=1`, cancel_url: returnUrl,
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': inv.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(inv.balance), 'line_items[0][price_data][product_data][name]': `Invoice ${inv.number}`,
      'metadata[invoice_ref]': inv.pay_token, 'payment_intent_data[metadata][invoice_ref]': inv.pay_token,
      'payment_intent_data[metadata][checkout]': '1', ...(inv.client_email ? { customer_email: inv.client_email } : {}) });
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', body,
      headers: { Authorization: `Bearer ${secrets.stripe_secret_key}` } }).then((x) => x.json());
    if (!r.url) throw new Error(r.error?.message || 'Stripe checkout failed');
    return r.url;
  }
  if (secrets.razorpay_key_id && secrets.razorpay_key_secret) {
    const r = await fetch('https://api.razorpay.com/v1/payment_links', { method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${secrets.razorpay_key_id}:${secrets.razorpay_key_secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: inv.balance, currency: inv.currency, description: `Invoice ${inv.number}`, reference_id: `${inv.number}-${Date.now()}`,
        customer: { name: inv.client_name, email: inv.client_email || undefined }, notes: { invoice_ref: inv.pay_token },
        callback_url: `${returnUrl}?paid=1`, callback_method: 'get', upi_link: false }) }).then((x) => x.json());
    if (!r.short_url) throw new Error(r.error?.description || 'Razorpay link failed');
    return r.short_url;
  }
  return null;
}
