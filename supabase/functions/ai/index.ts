// Pipeline Reps: the AI writing function.
//
// The app sends a task name and the agency's own data. The prompts live
// here on the server, so nobody can use your Claude API key for anything
// else. Every call checks that the person is signed in and paid
// up (or comped), and counts against a daily limit.
//
// Tasks:
//   brief     researches the company from its website, its own notes and the web
//   plays     invents three value-first ideas for its type of customer
//   polish    turns rough notes for one setup question into a clear answer
//   find      best-fit people from Moltsets (or companies from web search when
//             Moltsets isn't connected), at most 25 per workspace in any 7 days
//   people    who to talk to at one company (Moltsets)
//   research  one finding and a full outreach sequence for one prospect
//   asset     the finished one-page piece
//   recap     the coach's kickoff recap
//   rewrite   one message, said a different way
//   free_brief, free_idea   the one free idea each person gets before payment
//   status    which optional services are connected (not counted)
//
// Secrets this function reads (set them under Edge Functions > Secrets):
//   ANTHROPIC_API_KEY   required, from console.anthropic.com
//   MOLTSETS_API_KEY    optional, from app.moltsets.com > API keys. Without it,
//                       "find" uses web search and there are no contact details.
//   FREE_IDEA_DAILY_LIMIT  optional, free ideas a day across everyone, defaults to 40
//   ANTHROPIC_MODEL     optional, defaults to claude-sonnet-5-5
//   AI_DAILY_LIMIT      optional, calls per person per day, defaults to 150
//   ALLOWED_ORIGIN      optional, e.g. https://you.github.io, defaults to *
// Supabase provides SUPABASE_URL and the secret key automatically.
//
// Deploy with JWT verification turned OFF: this function checks the
// signed-in user itself.

import { type Any, SUGGEST_WEEKLY, TIME_BUDGET, SUGGEST_BATCH, QUESTIONS, s, list, safeUrl, domainOf, htmlToText, type Site, sameSiteLinks, pagesToRead } from './lib.ts';
import { buildPrompt, parseJson, shape } from './prompts.ts';

// ---------- shared helpers (repeated in each function so each function stands alone) ----------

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

type User = { id: string; email?: string };
type Profile = {
  id: string; email: string; status: string; is_admin: boolean; comped: boolean;
  plan: string | null; subscription_status: string | null; stripe_customer_id: string | null;
};

async function signedInUser(req: Request): Promise<User | null> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+/.test(auth)) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: secretKey(), Authorization: auth } });
  if (!res.ok) return null;
  const user = await res.json();
  return user && typeof user.id === 'string' ? user : null;
}

async function loadProfile(id: string): Promise<Profile | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=*`, { headers: serverHeaders() });
  if (!res.ok) throw new Error(`Profile lookup failed: ${res.status}`);
  const rows = await res.json();
  return rows[0] ?? null;
}

// New people come with the plans that include them.
function hasLeads(p: Profile): boolean {
  return p.is_admin || p.comped || ['leads', 'coaching'].includes(p.plan ?? '');
}

function hasAccess(p: Profile): boolean {
  return p.status === 'approved' && (p.is_admin || p.comped || ['active', 'trialing'].includes(p.subscription_status ?? ''));
}

// ---------- this function ----------
async function readSite(raw: unknown): Promise<Site> {
  let u = safeUrl(raw);
  if (!u) throw Object.assign(new Error('That does not look like a public website address.'), { code: 'bad_url' });
  for (let hop = 0; hop < 5; hop++) {
    let res: Response;
    try {
      res = await fetch(u.href, {
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PipelineReps/1.0; +https://pipelinereps.com/)',
          'Accept': 'text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8',
          'Accept-Language': 'en',
        },
      });
    } catch {
      throw Object.assign(new Error('The site did not answer in time.'), { code: 'site_unreadable' });
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      await res.body?.cancel();
      const next = safeUrl(new URL(res.headers.get('location')!, u).href);
      if (!next) throw Object.assign(new Error('The site redirected somewhere we cannot read.'), { code: 'site_unreadable' });
      u = next;
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw Object.assign(new Error(`The site answered with an error (${res.status}).`), { code: 'site_unreadable' });
    }
    const type = res.headers.get('content-type') ?? '';
    if (type && !/html|text\/plain/i.test(type)) {
      await res.body?.cancel();
      throw Object.assign(new Error('That address is not a web page.'), { code: 'site_unreadable' });
    }
    // Read at most about 1 MB.
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (reader) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value); size += value.length;
      if (size > 1_000_000) { await reader.cancel(); break; }
    }
    const all = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) { all.set(c, offset); offset += c.length; }
    const html = new TextDecoder().decode(all);
    const page = htmlToText(html);
    if (page.text.length < 150) {
      throw Object.assign(new Error('The site loads its words with JavaScript, so there was almost nothing to read.'), { code: 'site_unreadable' });
    }
    return { url: u.href, ...page, links: sameSiteLinks(html, u) };
  }
  throw Object.assign(new Error('The site redirected too many times.'), { code: 'site_unreadable' });
}

type Material = { url: string; title: string; text: string; pages: { url: string; title: string }[] };

// Reads the homepage plus the most useful other pages. If the site blocks us or
// builds its words with JavaScript, Moltsets' copy of the homepage is the backup.
async function readMaterial(raw: unknown, extraPages: number): Promise<Material> {
  let home: Site;
  try { home = await readSite(raw); } catch (e) {
    const backup = (e as { code?: string }).code === 'site_unreadable' ? await scrapedSite(domainOf(raw)) : null;
    if (!backup) throw e;
    home = backup;
  }
  const more = (await Promise.allSettled(pagesToRead(home.links, extraPages).map((l) => readSite(l.url))))
    .flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const seenText = new Set<string>();
  const parts = [home, ...more].map((p, n) => {
    // Menus and footers repeat on every page; keep each line once.
    const lines = p.text.split('\n').filter((l) => (seenText.has(l) ? false : (seenText.add(l), true)));
    return [`Page: ${p.url}`, p.title ? `Title: ${p.title}` : '', p.description ? `Description: ${p.description}` : '', lines.join('\n').slice(0, n ? 4500 : 9000)]
      .filter(Boolean).join('\n');
  });
  return { url: home.url, title: home.title, text: parts.join('\n\n').slice(0, 19500), pages: [home, ...more].map((p) => ({ url: p.url, title: p.title.slice(0, 120) })) };
}

// ---------- Moltsets: people and company data ----------

const moltsetsOn = (): boolean => !!Deno.env.get('MOLTSETS_API_KEY');

async function moltsets(tool: string, body: Record<string, unknown>): Promise<Any> {
  const base = (Deno.env.get('MOLTSETS_API_BASE') || 'https://api.moltsets.com/api/v1/tools').replace(/\/$/, '');
  const res = await fetch(`${base}/${tool}`, {
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${Deno.env.get('MOLTSETS_API_KEY')}`, 'User-Agent': 'ClientPipeline/1.0', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = s(out?.error?.code, 60) || `http_${res.status}`;
    console.error('Moltsets error', tool, res.status, code, s(out?.error?.message, 200));
    throw Object.assign(new Error(`Moltsets: ${code}`), { code: 'moltsets', reason: code });
  }
  if (out?.status === 'not_found') return null;
  return out?.results ?? out;
}
const rowsOf = (r: Any): Any[] => list(Array.isArray(r) ? r : r?.results);

async function scrapedSite(domain: string): Promise<Site | null> {
  if (!moltsetsOn() || !domain) return null;
  try {
    const r = await moltsets('scrape_website', { domain });
    const page = r?.text_excerpt || r?.headings ? r : rowsOf(r)[0];
    if (!page) return null;
    const heads = [...list(page.headings?.h1).map((t) => '# ' + s(t, 300)), ...list(page.headings?.h2).map((t) => '## ' + s(t, 300)), ...list(page.headings?.h3).map((t) => '### ' + s(t, 200))];
    const text = [...new Set([...heads, s(page.text_excerpt, 6000)])].join('\n').trim();
    if (text.length < 150) return null;
    const url = safeUrl(page.url || domain)!;
    return { url: url.href, title: s(page.title, 300), description: s(page.description, 500), text,
      links: list(page.navigation).flatMap((l) => { const u = safeUrl(l?.url); return u && domainOf(u.href) === domainOf(url.href) ? [{ url: u.href, label: s(l?.label, 80) }] : []; }) };
  } catch (e) { console.warn('No backup copy of the site:', (e as Error).message); return null; }
}

async function companyFacts(domain: string): Promise<Any | null> {
  if (!moltsetsOn() || !domain) return null;
  try {
    const c = rowsOf(await moltsets('search_companies', { domain, limit: 1 }))[0];
    return c ? { name: s(c.name, 200), industry: s(list(c.linkedin_industry)[0] || c.industry, 120), size: s(c.employee_range, 30), revenue: s(c.revenue_range, 30),
      location: [c.city, c.state, c.country].filter(Boolean).map((x: unknown) => s(x, 80)).join(', '), linkedin: s(c.linkedin_url, 300) } : null;
  } catch { return null; }
}


type AskOptions = { webSearches?: number; maxTokens?: number; deadline?: number };
type ClaudeReply = { text: string; truncated: boolean; searchedDomains: Set<string> };

// With web search on, Claude may pause a long turn ("pause_turn"); we send the
// paused turn back so it can finish, up to a few times.
async function askClaude(prompt: string, opts: AskOptions = {}): Promise<ClaudeReply> {
  const deadline = opts.deadline ?? Date.now() + 130_000;
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw Object.assign(new Error('ANTHROPIC_API_KEY is not set'), { code: 'not_configured' });
  const messages: Any[] = [{ role: 'user', content: prompt }];
  const searchedDomains = new Set<string>();
  let content: Any[] = [];
  let stop = '';
  for (let round = 0; round < 4; round++) {
    const res = await fetch(Deno.env.get('ANTHROPIC_API_URL') || 'https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(Math.max(3000, deadline - Date.now())),
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-5-5',
        max_tokens: opts.maxTokens ?? 3000,
        messages,
        ...(opts.webSearches ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: opts.webSearches }] } : {}),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('Claude API error', res.status, detail.slice(0, 500));
      throw Object.assign(new Error(`Claude API returned ${res.status}`), { code: res.status === 429 || res.status === 529 ? 'ai_busy' : 'ai_error' });
    }
    const body = await res.json();
    content = body.content ?? [];
    stop = body.stop_reason ?? '';
    for (const b of content) {
      if (b?.type === 'web_search_tool_result' && Array.isArray(b.content)) {
        for (const r of b.content) { const d = domainOf(r?.url); if (d) searchedDomains.add(d); }
      }
      if (b?.type === 'text' && Array.isArray(b.citations)) {
        for (const c of b.citations) { const d = domainOf(c?.url); if (d) searchedDomains.add(d); }
      }
    }
    if (stop !== 'pause_turn') break;
    messages.push({ role: 'assistant', content });
  }
  // Only the text after the last search is the answer.
  let lastTool = -1;
  content.forEach((b: Any, n: number) => { if (b?.type !== 'text') lastTool = n; });
  const text = content.slice(lastTool + 1).filter((b: Any) => b.type === 'text').map((b: Any) => b.text).join('').trim()
    || content.filter((b: Any) => b.type === 'text').map((b: Any) => b.text).join('').trim();
  return { text, truncated: stop === 'max_tokens', searchedDomains };
}

// ---------- weekly prospect search ----------

async function rest(path: string, init: RequestInit = {}): Promise<Any> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: serverHeaders(init.headers as Record<string, string> ?? {}) });
  if (!res.ok) throw new Error(`Database request failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.status === 204 ? null : res.json();
}

async function looksAlive(url: string): Promise<boolean> {
  const u = safeUrl(url);
  if (!u) return false;
  try {
    const res = await fetch(u.href, { redirect: 'follow', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ClientPipeline/1.0)' } });
    await res.body?.cancel();
    return res.status < 500;
  } catch { return false; }
}

async function findProspects(userId: string, workspaceId: string): Promise<Response> {
  const deadline = Date.now() + TIME_BUDGET;
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) return fail(400, 'bad_request', 'Choose a workspace first.');
  const wsRows = await rest(`workspaces?id=eq.${workspaceId}&user_id=eq.${userId}&select=id,intake,asset,targeting`);
  const w = wsRows?.[0];
  if (!w) return fail(404, 'no_workspace', 'That workspace was not found.');
  if (s(w.intake?.ideal).trim().length < 15) return fail(400, 'no_ideal', 'Describe your ideal client in Setup first, so the search knows who to look for.');

  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const recent: Any[] = await rest(`prospects?workspace_id=eq.${workspaceId}&source=eq.suggested&created_at=gte.${encodeURIComponent(since)}&select=created_at&order=created_at.asc`);
  const remaining = SUGGEST_WEEKLY - recent.length;
  if (remaining <= 0) {
    const next = new Date(Date.parse(recent[0].created_at) + 7 * 864e5);
    return fail(429, 'weekly_limit', `You've had this week's ${SUGGEST_WEEKLY} suggestions. More open up on ${next.toUTCString().slice(0, 16)}.`);
  }
  const all: Any[] = await rest(`prospects?workspace_id=eq.${workspaceId}&select=url,company&limit=2000`);
  const have = new Set(all.map((p) => domainOf(p.url)).filter(Boolean));
  const own = domainOf(w.intake?.website);
  if (own) have.add(own);

  if (!(await countCall(userId))) return fail(429, 'daily_limit', "You've reached today's writing limit. It resets at midnight UTC.");
  const count = Math.min(SUGGEST_BATCH, remaining);
  const done = (added: Any[], via: string) => reply(200, { result: { added, via, weekCount: recent.length + added.length, weekLimit: SUGGEST_WEEKLY } });
  if (moltsetsOn()) {
    try {
      const rows = await findPeople(w, have, count, deadline);
      return done(rows.length ? await addSuggestions(userId, workspaceId, rows) : [], 'people');
    } catch (e) {
      // Out of allowance or down: the web search below still finds companies.
      if ((e as { code?: string }).code !== 'moltsets') throw e;
    }
  }
  const built = buildPrompt('find', { intake: w.intake ?? {}, exclude: [...have], count })!;
  const { text, searchedDomains } = await askClaude(built.prompt, { webSearches: 6, maxTokens: 4000, deadline });
  const found = shape('find', parseJson(text));
  if (!found) return fail(502, 'bad_output', 'The search came back in the wrong shape. Try again.');

  // Keep real, new companies only: the address must be usable, not one we
  // already have, and either seen in the search results or answering online.
  const picked: Any[] = [];
  for (const x of found) {
    const d = domainOf(x.url);
    if (!d || have.has(d)) continue;
    have.add(d);
    picked.push({ ...x, domain: d });
  }
  const checks = await Promise.all(picked.map((x) => (searchedDomains.has(x.domain) ? true : looksAlive(x.url))));
  const keep = picked.filter((_, n) => checks[n]).sort((a, b) => b.fitScore - a.fitScore).slice(0, count);
  if (!keep.length) return done([], 'web');
  return done(await addSuggestions(userId, workspaceId, keep.map((x) => ({
    company: x.company.slice(0, 200), url: safeUrl(x.url)!.href.slice(0, 500), contact: x.contact, role: x.role, fit_score: x.fitScore,
    fit_reason: [x.why, x.location ? `Location: ${x.location}.` : ''].filter(Boolean).join(' ').slice(0, 1000),
    source_url: (safeUrl(x.sourceUrl)?.href ?? '').slice(0, 500),
  }))), 'web');
}

const addSuggestions = (userId: string, workspaceId: string, rows: Any[]): Promise<Any[]> =>
  rest('prospects', { method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify(rows.map((r) => ({ ...r, workspace_id: workspaceId, user_id: userId, source: 'suggested', status: 'Suggested' }))) });

const targetKey = (i: Any = {}): string => [i.ideal, i.focus, i.notFit, i.sells].map((x) => s(x, 1500).trim()).join('|').slice(0, 5000);

// The ideal client as search filters. Worked out once, then reused until the
// ideal client changes.
async function targetingFor(w: Any, deadline: number): Promise<Any> {
  const key = targetKey(w.intake);
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  if (w.targeting?.key === digest && list(w.targeting.titles).length) return w.targeting;
  const { text } = await askClaude(buildPrompt('target', { intake: w.intake })!.prompt, { maxTokens: 1200, deadline });
  const t = shape('target', parseJson(text));
  if (!t) throw new Error('Could not turn the ideal client into search filters.');
  const targeting = { ...t, key: digest };
  await rest(`workspaces?id=eq.${w.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ targeting }) }).catch((e) => console.warn('Filters not saved:', e.message));
  return targeting;
}

const GOOD_GRADES = ['A', 'B', 'C'];
const properName = (v: unknown): string => {
  const first = s(v, 200).split(/[\s,(]/)[0].trim();
  return first && first === first.toUpperCase() && first.length > 2 ? first[0] + first.slice(1).toLowerCase() : first;
};
// Only work emails that passed the checker. Moltsets also returns personal
// addresses; those are never used for business outreach.
function workEmail(p: Any): { email: string; grade: string } {
  const email = s(p.business_email, 320).trim(), grade = s(p.business_email_risk_score, 1).toUpperCase();
  const okay = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(email) && (!grade || GOOD_GRADES.includes(grade));
  return okay ? { email, grade: GOOD_GRADES.includes(grade) ? grade : '' } : { email: '', grade: '' };
}
const profileUrl = (v: unknown): string => {
  const u = safeUrl(v);
  return u && /(^|\.)linkedin\.com$/i.test(u.hostname) && u.pathname.startsWith('/in/') ? `https://www.linkedin.com${u.pathname}`.slice(0, 500) : '';
};
function personFields(p: Any): Any {
  const { email, grade } = workEmail(p);
  return {
    contact: properName(p.first_name || p.full_name), role: s(p.title, 200).trim(), email, email_grade: grade, linkedin: profileUrl(p.linkedin_url),
    person: { name: s(p.full_name, 200), headline: s(p.headline, 300), since: s(p.current_role_start_date, 12), location: [p.city, p.state, p.country].filter(Boolean).map((x: unknown) => s(x, 80)).join(', '),
      industry: s(list(p.company?.linkedin_industry)[0] || p.company?.industry, 120), size: s(p.company?.size, 20), emailChecked: email ? s(p.business_email_validated_at, 12) : '' },
  };
}

async function findPeople(w: Any, have: Set<string>, count: number, deadline: number): Promise<Any[]> {
  const t = await targetingFor(w, deadline);
  const skip = [...have].slice(0, 100);
  const base: Any = { title: t.titles, country: list(t.countries).length ? t.countries : ['United States'], limit: 25, ...(skip.length ? { exclude_company_domain: skip } : {}),
    ...(list(t.excludeIndustries).length ? { exclude_industry: t.excludeIndustries } : {}) };
  const size = list(t.sizes).length ? { employee_range: t.sizes } : {};
  const states = list(t.states).length ? { state: t.states } : {};
  const narrow = list(t.linkedinIndustries).length ? { linkedin_industry: t.linkedinIndustries } : null;
  const broad = list(t.industries).length ? { industry: t.industries } : {};
  // Narrowest first; loosen only when there aren't enough people.
  const tries: Any[] = [
    ...(narrow ? [{ ...base, ...size, ...states, ...narrow }] : []),
    { ...base, ...size, ...states, ...broad },
    ...(list(t.states).length ? [{ ...base, ...size, ...broad }] : []),
  ];

  // Results count against the Moltsets plan, so stop as soon as there are
  // enough good ones to choose from, and never ask more than four times.
  const people: Any[] = [], seen = new Set(have);
  const enough = () => people.filter((p) => workEmail(p).email).length >= Math.ceil(count * 1.5);
  let asked = 0;
  for (const q of tries) {
    for (let page = 0, offset = 0; page < 2 && asked < 4 && !enough(); page++) {
      asked++;
      const rows = rowsOf(await moltsets('search_people', offset ? { ...q, offset } : q));
      if (!rows.length) break;
      offset += rows.length; // smaller plans return fewer than we ask for
      for (const p of rows) {
        const d = domainOf(p?.company?.domain || p?.company?.website_url);
        if (!d || !p?.title || seen.has(d)) continue;
        // One person per company, and someone we can email beats someone we can't.
        const at = people.findIndex((x) => x.domain === d);
        if (at < 0) people.push({ ...p, domain: d });
        else if (!workEmail(people[at]).email && workEmail(p).email) people[at] = { ...p, domain: d };
      }
    }
  }
  if (!people.length) return [];
  const pool = people.sort((a, b) => Number(!!workEmail(b).email) - Number(!!workEmail(a).email)).slice(0, 30);
  const { text } = await askClaude(buildPrompt('score', { intake: w.intake ?? {}, asset: w.asset, people: pool, count })!.prompt, { maxTokens: 2000, deadline });
  const used = new Set<number>();
  return (shape('score', parseJson(text)) ?? []).filter((x: Any) => x.n >= 1 && x.n <= pool.length && x.fitScore >= 50 && !used.has(x.n) && used.add(x.n))
    .sort((a: Any, b: Any) => b.fitScore - a.fitScore).slice(0, count)
    .map((x: Any) => {
      const p = pool[x.n - 1];
      return { company: s(p.company?.name, 200).trim() || p.domain, url: `https://${p.domain}`, ...personFields(p), fit_score: x.fitScore, fit_reason: x.why.slice(0, 1000) };
    });
}

// Who to talk to at one company, most relevant first.
async function peopleAt(userId: string, workspaceId: string, url: unknown): Promise<Response> {
  if (!moltsetsOn()) return fail(503, 'no_people', 'Contact lookup is not connected yet.');
  const domain = domainOf(url);
  if (!domain) return fail(400, 'bad_url', 'Add their website first, so we know which company to look in.');
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) return fail(400, 'bad_request', 'Choose a workspace first.');
  const w = (await rest(`workspaces?id=eq.${workspaceId}&user_id=eq.${userId}&select=id,intake,targeting`))?.[0];
  if (!w) return fail(404, 'no_workspace', 'That workspace was not found.');
  if (!(await countCall(userId))) return fail(429, 'daily_limit', "You've reached today's writing limit. It resets at midnight UTC.");
  const titles = list(w.targeting?.titles).map((x) => s(x, 80).toLowerCase());
  try {
    let rows = titles.length ? rowsOf(await moltsets('search_people', { company_domain: domain, title: w.targeting.titles, limit: 10 })) : [];
    if (rows.length < 3) rows = [...rows, ...rowsOf(await moltsets('search_people', { company_domain: domain, seniority: ['Owner', 'C Suite', 'VP', 'Head', 'Director', 'Partner'], limit: 10 }))];
    const rank = (p: Any) => {
      const t = s(p.title, 200).toLowerCase();
      return (titles.some((x) => t.includes(x)) ? 4 : 0) + (workEmail(p).email ? 2 : 0) + (['Owner', 'C Suite', 'VP', 'Head'].includes(p.seniority) ? 1 : 0);
    };
    const seen = new Set<string>();
    const people = rows.filter((p) => { const k = s(p?.linkedin_url || p?.full_name); return p?.title && k && !seen.has(k) && seen.add(k); })
      .sort((a, b) => rank(b) - rank(a)).slice(0, 6).map(personFields);
    return reply(200, { result: { people } });
  } catch (e) {
    if ((e as { code?: string }).code !== 'moltsets') throw e;
    const reason = (e as { reason?: string }).reason ?? '';
    return fail(503, 'no_people', /limit|token/.test(reason) ? "We've hit the contact lookup limit for now. Try again in a few hours." : 'Contact lookup is not answering right now. Try again in a minute.');
  }
}

// True when the quoted words really are in the material (ignoring case,
// punctuation and spacing).
export function quoteFound(quote: unknown, material: unknown): boolean {
  const flat = (v: unknown) => s(v, 40000).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const q = flat(quote);
  return q.length >= 6 && flat(material).includes(q);
}

async function countCall(userId: string): Promise<boolean> {
  const limit = Number(Deno.env.get('AI_DAILY_LIMIT') || 150);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/bump_ai_usage`, {
    method: 'POST', headers: serverHeaders(), body: JSON.stringify({ p_user: userId, p_limit: limit }),
  });
  if (!res.ok) throw new Error(`Usage counter failed: ${res.status}`);
  return (await res.json()) === true;
}

// Reads everything we can about an agency before Claude writes the summary.
async function gatherBrief(data: Any, user: User): Promise<{ error?: Response; read: Material | null; warning: string }> {
  const none = { read: null, warning: '' };
  const notes = s(data.notes, 8000).trim(), hasUrl = !!s(data.url).trim();
  if (!hasUrl && notes.length < 20) return { ...none, error: fail(400, 'bad_url', 'Enter your website, or tell us a little about your agency.') };
  if (hasUrl && !safeUrl(data.url)) return { ...none, error: fail(400, 'bad_url', 'Enter your website address, like youragency.com.') };
  data.material = ''; data.domain = domainOf(data.url); data.email = user.email ?? '';
  const [page, facts] = await Promise.allSettled([hasUrl ? readMaterial(data.url, 5) : Promise.resolve(null), companyFacts(data.domain)]);
  data.facts = facts.status === 'fulfilled' ? facts.value : null;
  if (page.status === 'fulfilled') { data.material = page.value?.text ?? ''; return { read: page.value, warning: '' }; }
  const e = page.reason as Error & { code?: string };
  if (e.code !== 'site_unreadable') throw e;
  // The web search and any notes can still do the job; say what happened.
  return { read: null, warning: `We couldn't read your website directly (${e.message.replace(/\.$/, '').toLowerCase()}), so this comes from ${notes ? 'your notes and ' : ''}what we found elsewhere. Check it closely.` };
}
// Proof only counts if its source is a page we read or a search result.
function finishBrief(result: Any, data: Any, read: Material | null, searched: Set<string>, warning: string): Any {
  const known = (url: unknown) => { const d = domainOf(url); return !!d && (searched.has(d) || !!read?.pages.some((p) => domainOf(p.url) === d)); };
  return { ...result, warning, url: read?.url ?? (data.domain ? `https://${data.domain}` : ''),
    brief: { ...result.brief, proof: result.brief.proof.filter((x: Any) => known(x.source)), pages: read?.pages ?? [], facts: data.facts, researchedAt: new Date().toISOString() } };
}

// ---------- the one free idea ----------

async function claimFree(userId: string, step: 'brief' | 'idea'): Promise<Response | null> {
  const answer = await rest('rpc/claim_free_idea', { method: 'POST', body: JSON.stringify({ p_user: userId, p_step: step, p_daily: Number(Deno.env.get('FREE_IDEA_DAILY_LIMIT') || 40) }) });
  if (answer === 'ok') return null;
  if (answer === 'used') return fail(409, 'free_used', "You've had your free idea. It's saved for you here.");
  if (answer === 'busy') return fail(429, 'free_busy', "We've given away all of today's free ideas. Come back tomorrow and yours will be waiting.");
  return fail(429, 'free_tries', "We tried a few times and couldn't get this right. Tyler has your request and will be in touch.");
}

async function freeBrief(user: User, data: Any): Promise<Response> {
  const deadline = Date.now() + TIME_BUDGET;
  const row = (await rest(`free_ideas?user_id=eq.${user.id}&select=*`))?.[0];
  if (row?.done_at) return fail(409, 'free_used', "You've had your free idea. It's saved for you here.");
  const got = await gatherBrief(data, user);
  if (got.error) return got.error;
  const no = await claimFree(user.id, 'brief');
  if (no) return no;
  const { text, searchedDomains } = await askClaude(buildPrompt('brief', data)!.prompt, { deadline, maxTokens: 4500, ...(data.domain ? { webSearches: 2 } : {}) });
  const shaped = shape('brief', parseJson(text));
  if (!shaped) return fail(422, 'site_unreadable', "We couldn't learn enough from that. Add a few sentences about your agency and try again.");
  const r = finishBrief(shaped, data, got.read, searchedDomains, got.warning);
  const first = r.brief.customerTypes[0], answers: Any = { ...r.answers, ...(first?.ideal ? { ideal: first.ideal } : {}), proof: r.brief.proof.map((x: Any) => x.claim).join('\n') };
  const drafted = Object.fromEntries(Object.entries(answers).filter(([, v]) => v).map(([k]) => [k, true]));
  // Saved as a normal workspace, so everything is already there if they join.
  const fields = { name: (answers.agency || data.domain || 'My agency').slice(0, 120), brief: r.brief,
    intake: { ...answers, website: r.url, brainDump: s(data.notes, 8000), focus: first?.name ?? '', _drafted: drafted, _checked: false } };
  const kept = row?.workspace_id ? await rest(`workspaces?id=eq.${row.workspace_id}&user_id=eq.${user.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(fields) }) : null;
  const w = kept?.[0] ?? (await rest('workspaces', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify([{ ...fields, user_id: user.id }]) }))[0];
  await rest(`free_ideas?user_id=eq.${user.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ workspace_id: w.id }) });
  return reply(200, { result: { workspace: w, warning: r.warning } });
}

// How many people fit, and what a few of them do. Never who they are.
async function matchCount(w: Any, deadline: number): Promise<Any | null> {
  if (!moltsetsOn()) return null;
  try {
    const t = await targetingFor(w, deadline);
    const r = await moltsets('search_people', { title: t.titles, country: list(t.countries).length ? t.countries : ['United States'], limit: 3,
      ...(list(t.sizes).length ? { employee_range: t.sizes } : {}), ...(list(t.states).length ? { state: t.states } : {}), ...(list(t.industries).length ? { industry: t.industries } : {}) });
    const total = Math.max(0, Math.round(Number(r?.total) || 0));
    const sample = rowsOf(r).filter((p) => p?.title).slice(0, 3).map((p) => ({ role: s(p.title, 80), industry: s(list(p.company?.linkedin_industry)[0] || p.company?.industry, 80), place: s(p.state || p.country, 60) }));
    return total ? { total, sample, summary: t.summary } : null;
  } catch (e) { console.warn('No match count:', (e as Error).message); return null; }
}

async function freeIdea(user: User): Promise<Response> {
  const deadline = Date.now() + TIME_BUDGET;
  const row = (await rest(`free_ideas?user_id=eq.${user.id}&select=*`))?.[0];
  if (row?.done_at) return fail(409, 'free_used', "You've had your free idea. It's saved for you here.");
  const w = row?.workspace_id ? (await rest(`workspaces?id=eq.${row.workspace_id}&user_id=eq.${user.id}&select=id,intake,brief,targeting`))?.[0] : null;
  if (!w) return fail(400, 'no_workspace', 'Start with your website first.');
  const no = await claimFree(user.id, 'idea');
  if (no) return no;
  const [idea, matches] = await Promise.all([
    askClaude(buildPrompt('plays', { intake: w.intake, brief: w.brief, count: 1 })!.prompt, { deadline, maxTokens: 2500 }),
    matchCount(w, deadline),
  ]);
  const plays = shape('plays', parseJson(idea.text))?.slice(0, 1);
  if (!plays?.length) return fail(502, 'bad_output', 'The answer came back in the wrong shape. Try again.');
  await rest(`workspaces?id=eq.${w.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ plays }) });
  await rest(`free_ideas?user_id=eq.${user.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ matches, done_at: new Date().toISOString() }) });
  return reply(200, { result: { idea: plays[0], matches } });
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors() });
  if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
  try {
    const user = await signedInUser(req);
    if (!user) return fail(401, 'not_signed_in', 'Sign in again, then retry.');
    const profile = await loadProfile(user.id);
    let body: Any;
    try { body = await req.json(); } catch { body = null; }
    if (body && ['free_brief', 'free_idea'].includes(body.task)) {
      if (!profile || profile.status === 'rejected') return fail(403, 'not_approved', "We can't open an account for you right now.");
      if (hasAccess(profile)) return fail(400, 'has_access', 'You already have the full app. Open Setup to start.');
      if (JSON.stringify(body).length > 20_000) return fail(413, 'too_large', 'That is too much text. Shorten your notes.');
      return body.task === 'free_brief' ? await freeBrief(user, body.data ?? {}) : await freeIdea(user);
    }
    if (!profile || profile.status !== 'approved') return fail(403, 'not_approved', 'Choose a plan to use the full app.');
    if (!hasAccess(profile)) return fail(402, 'no_plan', 'Choose a plan to use the writing features.');
    if (!body) return fail(400, 'bad_request', 'The request was not valid JSON.');
    if (JSON.stringify(body ?? {}).length > 100_000) return fail(413, 'too_large', 'That is too much text. Shorten the pasted material.');
    const task = String(body?.task ?? '');
    const data: Any = body?.data ?? {};
    if (task === 'status') return reply(200, { result: { people: moltsetsOn() } });
    if ((task === 'find' || task === 'people') && !hasLeads(profile)) return fail(402, 'needs_leads', 'New people come with the Fill your list plan. You can switch any time from Billing.');
    if (task === 'find') return await findProspects(user.id, s(data.workspaceId, 64));
    if (task === 'people') return await peopleAt(user.id, s(data.workspaceId, 64), data.url);
    if (!['brief', 'plays', 'polish', 'research', 'asset', 'recap', 'rewrite'].includes(task)) return fail(400, 'unknown_task', 'Unknown task.');
    if (task === 'polish' && !QUESTIONS[String(data.field)]) return fail(400, 'bad_request', 'That question cannot be improved here.');
    if (task === 'plays' && s(data.intake?.ideal).trim().length < 15 && !s(data.intake?.focus).trim()) return fail(400, 'no_ideal', 'Tell us who your ideal client is first. The ideas are built around them.');

    const started = Date.now();
    let read: Material | null = null;
    let warning = '';
    const opts: AskOptions = { deadline: started + TIME_BUDGET };
    if (task === 'brief') {
      const got = await gatherBrief(data, user);
      if (got.error) return got.error;
      read = got.read; warning = got.warning;
      if (data.domain) opts.webSearches = 3;
      opts.maxTokens = 5000;
    }
    if (task === 'plays') opts.maxTokens = 4000;
    if (task === 'research') {
      if (!s(data.prospect?.material).trim()) {
        if (!safeUrl(data.prospect?.url)) return fail(400, 'no_material', "Add their website or paste the prospect's material first.");
        read = await readMaterial(data.prospect.url, 2);
        data.prospect = { ...data.prospect, material: read.text };
      }
      opts.webSearches = 2; opts.maxTokens = 5000;
    }
    const built = buildPrompt(task, data)!;

    if (!(await countCall(user.id))) return fail(429, 'daily_limit', "You've reached today's writing limit. It resets at midnight UTC.");

    const { text, truncated, searchedDomains } = await askClaude(built.prompt, opts);
    if (!text) return fail(502, 'empty', 'Claude returned nothing. Try again with less material.');
    if (!built.json) return reply(200, { result: { text }, truncated });
    let result = shape(task, parseJson(text), data);
    if (!result) {
      if (task === 'brief') return fail(422, 'site_unreadable', "We couldn't learn enough from that. Add a few sentences about your agency and try again.");
      if (task === 'polish') return fail(502, 'bad_output', "We couldn't improve that one. Try adding a few more words.");
      return fail(502, 'bad_output', 'The answer came back in the wrong shape. Try again.');
    }
    // A claim only counts if its source is a page we read or a search result.
    const known = (url: unknown) => { const d = domainOf(url); return !!d && (searchedDomains.has(d) || !!read?.pages.some((p) => domainOf(p.url) === d)); };
    if (task === 'brief') {
      result = finishBrief(result, data, read, searchedDomains, warning);
    }
    if (task === 'plays') result = { plays: result };
    if (task === 'rewrite' && data.channel !== 'email') result.subject = '';
    if (task === 'research') {
      if (result.enough && result.finding.signal && !known(result.finding.signal.url)) result.finding.signal = null;
      if (result.enough) result.finding.checked = quoteFound(result.finding.evidence, data.prospect.material);
      // Hand back what we read, so the app can save it with the prospect.
      if (read) result = { ...result, material: read.text, siteTitle: read.title };
    }
    return reply(200, { result, truncated });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'bad_url') return fail(400, 'bad_url', (e as Error).message);
    if (code === 'site_unreadable') return fail(422, 'site_unreadable', `We couldn't read that site: ${(e as Error).message} Paste the page text instead.`);
    if ((e as Error).name === 'TimeoutError') return fail(504, 'ai_busy', 'That took too long, so we stopped it. Try again.');
    if (code === 'not_configured') return fail(503, 'not_configured', 'The writing service is not set up yet.');
    if (code === 'ai_busy') return fail(503, 'ai_busy', 'Claude is busy right now. Wait a minute, then try again.');
    console.error(e);
    return fail(500, 'server_error', 'Something went wrong. Try again.');
  }
}

Deno.serve(handler);
