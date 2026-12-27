// Pipeline Reps: sells and delivers The Warm List Playbook, the $27 guide.
//
//   { action: "lead", id, first_name, email }  the sales page, just before checkout
//   { action: "download", session_id }         the thank-you page: short-lived download links
//   { action: "deliver", session_id }          stripe-webhook, after payment: records the sale
//                                              and emails the buyer, once
//
// "download" and "deliver" ask Stripe whether that checkout was really paid, so
// nobody needs to be signed in. The PDFs sit in the private "guides" bucket and
// must never be added to this repository, which is public.
//
// Secrets: STRIPE_SECRET_KEY, APP_URL, RESEND_API_KEY, NOTIFY_FROM (all already set for the app).
// Optional: ADMIN_EMAIL, ALLOWED_ORIGIN.
//
// Deploy with JWT verification turned OFF.

// ---------- shared helpers (repeated in each function so each file stands alone) ----------

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');

function secretKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      const value = keys.default ?? Object.values(keys)[0];
      if (typeof value === 'string' && value) return value;
    } catch { /* fall through to the legacy key */ }
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  throw new Error('No Supabase secret key is available to this function.');
}

function serverHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = secretKey();
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json', ...extra };
  if (!key.startsWith('sb_')) h.Authorization = `Bearer ${key}`;
  return h;
}

function cors(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(), 'Content-Type': 'application/json' } });
}

function fail(status: number, error: string, message: string): Response {
  return reply(status, { error, message });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function sendEmail(to: string, subject: string, text: string, replyTo?: string): Promise<void> {
  const key = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('NOTIFY_FROM');
  const address = from?.match(/<([^>]+)>/)?.[1] ?? from; // the name people see always matches the app
  if (!key || !from) throw Object.assign(new Error('Email is not set up'), { code: 'not_configured' });
  const html = text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>').replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`).join('');
  const res = await fetch(Deno.env.get('RESEND_API_URL') || 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `Pipeline Reps <${address}>`, to: [to], subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) {
    console.error('Resend error', res.status, (await res.text()).slice(0, 500));
    throw Object.assign(new Error(`Resend returned ${res.status}`), { code: 'send_failed' });
  }
}

// ---------- this function ----------

const PLAN = 'warm-list-playbook';
const BUCKET = 'guides';
const GUIDE = 'The-Warm-List-Playbook.pdf';
const TRACKER = 'Warm-List-Tracker.pdf';
const LINK_SECONDS = 3600;

// Resolves to the Stripe checkout only if it bought this guide and was paid.
// deno-lint-ignore no-explicit-any
async function paidSession(id: unknown): Promise<any | null> {
  if (typeof id !== 'string' || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return null;
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw Object.assign(new Error('STRIPE_SECRET_KEY is not set'), { code: 'not_configured' });
  const base = (Deno.env.get('STRIPE_API_BASE') || 'https://api.stripe.com').replace(/\/$/, '');
  const res = await fetch(`${base}/v1/checkout/sessions/${id}`, { headers: { Authorization: `Bearer ${key}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Stripe checkout lookup failed: ${res.status}`);
  const s = await res.json();
  return s.metadata?.plan === PLAN && ['paid', 'no_payment_required'].includes(s.payment_status) ? s : null;
}

async function signedLink(file: string): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${file}`, {
    method: 'POST', headers: serverHeaders(), body: JSON.stringify({ expiresIn: LINK_SECONDS }),
  });
  if (!res.ok) throw new Error(`Signing ${file} failed: ${res.status} ${await res.text()}`);
  return `${SUPABASE_URL}/storage/v1${(await res.json()).signedURL}&download=${file}`;
}

// deno-lint-ignore no-explicit-any
async function orders(method: string, query: string, body: unknown, prefer: string): Promise<any[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/guide_orders?${query}`, {
    method, headers: serverHeaders({ Prefer: prefer }), body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Order ${method} failed: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : [];
}

// deno-lint-ignore no-explicit-any
async function recordSale(s: any): Promise<void> {
  const sale = { session_id: s.id, paid_at: new Date((s.created ?? Date.now() / 1000) * 1000).toISOString(), paid_email: s.customer_details?.email ?? null };
  const ref = String(s.client_reference_id ?? '');
  if (UUID.test(ref)) {
    const rows = await orders('PATCH', `id=eq.${ref}&or=(session_id.is.null,session_id.eq.${s.id})`, sale, 'return=representation');
    if (rows.length) return;
  }
  // No form entry to attach it to, for example when someone opened the checkout link directly.
  await orders('POST', 'on_conflict=session_id', sale, 'resolution=ignore-duplicates,return=minimal');
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors() });
  if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
  try {
    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { /* handled below */ }

    if (body?.action === 'lead') {
      if (body.company) return reply(200, { saved: true }); // a hidden field only bots fill in
      const id = String(body.id ?? ''), first = String(body.first_name ?? '').trim(), email = String(body.email ?? '').trim().toLowerCase();
      if (!UUID.test(id) || !first || first.length > 80 || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return fail(400, 'bad_entry', 'Check the name and email.');
      }
      await orders('POST', 'on_conflict=id', { id, first_name: first, email }, 'resolution=ignore-duplicates,return=minimal');
      return reply(200, { saved: true });
    }

    if (body?.action === 'download' || body?.action === 'deliver') {
      const session = await paidSession(body.session_id);
      if (!session) return fail(404, 'not_paid', "We couldn't find that purchase.");

      if (body.action === 'download') {
        const [guide, tracker] = await Promise.all([signedLink(GUIDE), signedLink(TRACKER)]);
        return reply(200, { guide, tracker });
      }

      await recordSale(session);
      const to = session.customer_details?.email;
      if (!to) return reply(200, { sent: false, reason: 'no_email' });
      const mine = await orders('PATCH', `session_id=eq.${session.id}&emailed_at=is.null`, { emailed_at: new Date().toISOString() }, 'return=representation');
      if (!mine.length) return reply(200, { sent: false, reason: 'already_sent' });
      try {
        const link = new URL(`/playbook/thanks/?session_id=${session.id}`, Deno.env.get('APP_URL')).href;
        const first = mine[0].first_name;
        await sendEmail(to, 'Your copy of The Warm List Playbook',
          `Hi${first ? ` ${first}` : ''},\n\n` +
          `Your playbook is here:\n${link}\n\n` +
          'Keep this email. The link works any time you need to download it again.\n\n' +
          "Before you read it, write down five people you already know. Pick the easiest one and write to them today. You've got this.\n\n" +
          'If you get stuck, just reply. It comes straight to me.\n\nTyler',
          Deno.env.get('ADMIN_EMAIL') || 'me@tylerpigott.com');
      } catch (e) {
        await orders('PATCH', `session_id=eq.${session.id}`, { emailed_at: null }, 'return=minimal').catch(() => {});
        throw e;
      }
      return reply(200, { sent: true });
    }

    return fail(400, 'unknown_action', 'Unknown action.');
  } catch (e) {
    console.error(e);
    const code = (e as { code?: string }).code;
    if (code === 'not_configured') return fail(503, 'not_configured', 'The guide is not set up yet.');
    return fail(500, 'server_error', 'Something went wrong. Try again.');
  }
}

Deno.serve(handler);
