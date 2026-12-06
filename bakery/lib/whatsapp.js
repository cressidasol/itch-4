// WhatsApp messages for order/token updates.
// Default: a wa.me link the shop taps to send from its own WhatsApp (works today, no setup).
// Optional: automatic sending through the WhatsApp Cloud API when WA_TOKEN + WA_PHONE_ID are set.
// cfg is the Worker env (vars from wrangler.toml)
const money = (p, cfg) => (cfg.CURRENCY || '£') + (p / 100).toFixed(2);
const shop = (cfg) => cfg.SHOP_NAME || 'Crumb & Glow';
const where = (cfg) => cfg.SHOP_ADDRESS || '12 Mill Lane';
const first = (n) => String(n).trim().split(/\s+/)[0];
const day = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export function orderMessage(o, cfg = {}) {
  const lines = o.items.map((i) => `• ${i.qty} × ${i.name}`).join('\n');
  if (o.status === 'confirmed') return `Hi ${first(o.name)}! Your ${shop(cfg)} order ${o.no} is confirmed ✅\n\n${lines}\n\nTotal to pay at collection: ${money(o.total_p, cfg)}${o.token_p ? ` (after ${money(o.token_p, cfg)} gift token)` : ''}\nCollect: ${day(o.date)}, ${o.slot} at ${where(cfg)}.\n\nSee you soon!`;
  if (o.status === 'ready') return `Hi ${first(o.name)}! Your ${shop(cfg)} order ${o.no} is ready to collect at ${where(cfg)} 🧁`;
  if (o.status === 'rejected') return `Hi ${first(o.name)}, sorry! We can't make your ${shop(cfg)} order ${o.no} for ${day(o.date)}. Please reply here and we'll sort out another day.`;
  return null;
}
export const tokenMessage = (t, cfg = {}) =>
  `Hi! Your ${shop(cfg)} gift token for ${t.to_name} is active 🎁\nCode: ${t.code}\nValue: ${money(t.balance_p, cfg)}\nUse it at checkout on our website or show it at the counter.`;

export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

// Business-initiated messages must use an approved template. Create one (default name "order_update") whose body is
// "{{1}}" plus fixed text, e.g. "Update from Crumb & Glow: {{1}}". Template params cannot hold newlines, so they are flattened.
export async function sendWhatsApp(phone, text, env = {}) {
  if (!env.WA_TOKEN || !env.WA_PHONE_ID) return false;
  const param = text.replace(/\s*\n+\s*/g, ' · ').replace(/ {4,}/g, ' ').slice(0, 1000);
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${env.WA_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.WA_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: phone, type: 'template',
        template: { name: env.WA_TEMPLATE || 'order_update', language: { code: env.WA_LANG || 'en' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: param }] }] } }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error('whatsapp send failed', r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error('whatsapp send failed', e.message);
    return false;
  }
}
