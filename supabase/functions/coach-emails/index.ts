// Pipeline Reps: the weekday "who's due" reminder and the Friday coach note.
//
//   { run: "<id>" }   called every hour by the scheduler in the database, which writes the
//                     run down first. Anything else is refused. Each person gets the
//                     reminder at 7 in the morning and the note at 3 on Friday, their time.
//   { token, kind, on } turns an email off or on from the link inside it. No sign-in needed.
//   ?t=<token>&k=<kind>  the same thing, when someone presses Unsubscribe in their mail app.
//
// Goes only to people with access to the app, and only when there is something to say.
//
// Secrets this function reads: RESEND_API_KEY, NOTIFY_FROM, ADMIN_EMAIL and ALLOWED_ORIGIN,
// the same ones the notify function uses.
//
// Deploy with JWT verification turned OFF.

import { type Any, type Item, type Goal, type Week, advice, dayNum, goalStats, hourIn, idleDays, isoDate, monthName, paceText, safeZone, todayList, WEEK_GOAL, weekday, weekReview } from './counting.ts';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const origin = Deno.env.get('ALLOWED_ORIGIN') || '';
const APP = (/^https:\/\//.test(origin) ? origin.replace(/\/$/, '') : 'https://pipelinereps.com') + '/app/';
const EXAMPLE = 'Sample agency (example data)'; // practice workspaces don't count
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function secretKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (raw) {
    try { const keys = JSON.parse(raw), value = keys.default ?? Object.values(keys)[0]; if (typeof value === 'string' && value) return value; } catch { /* use the legacy key */ }
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  throw new Error('No Supabase secret key is available to this function.');
}
async function db(path: string, method = 'GET', body?: unknown): Promise<Any[]> {
  const key = secretKey(), headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation' };
  if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error(`Database ${method} ${path.split('?')[0]} failed: ${res.status}`);
  return await res.json();
}
async function every(path: string): Promise<Any[]> {
  const out: Any[] = [];
  for (let at = 0; ; at += 500) { const page = await db(`${path}&limit=500&offset=${at}`); out.push(...page); if (page.length < 500) return out; }
}
const cors = { 'Access-Control-Allow-Origin': origin || '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const hasAccess = (p: Any) => p.status === 'approved' && (p.is_admin || p.comped || ['active', 'trialing'].includes(p.subscription_status || ''));

// ---------- the emails ----------
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const oneLine = (v: string) => v.replace(/\s+/g, ' ').trim();
const people = (n: number) => n + (n === 1 ? ' person' : ' people');
const FONT = "font-family:'Public Sans',Arial,Helvetica,sans-serif;";
type Mail = { subject: string; title: string; parts: { text: string; html: string }[]; button: string; kind: 'daily' | 'friday' };
const para = (t: string) => ({ text: t, html: `<p style="margin:0 0 18px;font-size:17px;line-height:1.55">${esc(t)}</p>` });
const headed = (h: string, t: string) => ({ text: h + '\n' + t, html: `<p style="margin:0 0 18px;font-size:17px;line-height:1.55"><b>${esc(h)}</b><br>${esc(t)}</p>` });

function goalPart(g: Goal) {
  const cells = Math.min(60, g.met ? Math.max(g.goal * 2, g.reached) : g.goal), rows: string[] = [];
  for (let r = 0; r < cells; r += 10) rows.push('<tr>' + Array.from({ length: 10 }, (_, c) => `<td width="10%" style="padding:0 4px 4px 0"><div style="height:12px;line-height:12px;font-size:1px;border-radius:3px;background:${r + c >= cells ? 'transparent' : r + c < g.reached ? '#EBCF86' : '#3A5D4F'}">&nbsp;</div></td>`).join('') + '</tr>');
  const line = `${g.reached} of ${people(g.goal)} in ${monthName(g.today)}. ${paceText(g)}`, six = `The reps you put in this month are for ${monthName(g.today, 6)}.`;
  return { text: line + '\n' + six, html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#123A2B;border-radius:10px;margin:6px 0 24px"><tr><td style="padding:20px 20px 16px;color:#ffffff;${FONT}">
<p style="margin:0 0 12px;font-size:17px;line-height:1.4"><b style="color:#EBCF86;font-size:26px">${g.reached}</b> of ${people(g.goal)} in ${monthName(g.today)}. ${esc(paceText(g))}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join('')}</table>
<p style="margin:8px 0 0;font-size:15px;line-height:1.4;color:#D5E2DA">${six}</p></td></tr></table>` };
}

export function dailyMail(list: Item[], g: Goal): Mail {
  const shown = list.slice(0, 8), more = list.length - shown.length;
  const names = shown.slice(0, 3).map((x) => oneLine(x.name).split(' ')[0]), n = list.length;
  const who = names.length < 2 ? names.join('') : n > names.length ? names.join(', ') + ' and ' + (n - names.length) + ' more' : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
  const when = (x: Item) => x.isNew ? 'New. ' + x.what : x.what + (x.late > 1 ? ', due ' + x.late + ' days ago' : x.late === 1 ? ', due yesterday' : ', due today');
  const items = {
    text: shown.map((x) => `${oneLine(x.name)}${x.company ? ', ' + oneLine(x.company) : ''}\n${when(x)}`).join('\n\n') + (more ? `\n\nAnd ${more} more.` : ''),
    html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px">' + shown.map((x) => `<tr><td style="padding:14px 0;border-top:1px solid #DAE1DB;${FONT}color:#10261D"><b style="font-size:18px">${esc(oneLine(x.name))}</b>${x.company ? `<span style="font-size:16px;color:#55675E">, ${esc(oneLine(x.company))}</span>` : ''}<br><span style="font-size:15px;color:#55675E">${esc(when(x))}</span></td></tr>`).join('') + (more ? `<tr><td style="padding:14px 0;border-top:1px solid #DAE1DB;font-size:16px;${FONT}">And ${more} more.</td></tr>` : '') + '</table>',
  };
  return { kind: 'daily', subject: `${people(n)} to write to today: ${who}`, title: `${people(n)} to write to today`, button: "Open today's list", parts: [para('The messages are written. Read each one, make it yours and send it.'), items, goalPart(g)] };
}
export function fridayMail(w: Week): Mail {
  const g = w.g, hit = g.thisWeek >= WEEK_GOAL;
  const did = !w.sent ? 'No messages went out this week.'
    : `You reached ${g.thisWeek ? 'out to ' + g.thisWeek + ' new ' + (g.thisWeek === 1 ? 'person' : 'people') : 'nobody new'}` + (w.followUps ? ` and sent ${w.followUps} follow-up${w.followUps === 1 ? '' : 's'}.` : '.') + (hit ? (g.streak > 1 ? ` That's ${g.streak} weeks in a row at ${WEEK_GOAL} or more.` : ' That counts as a full week.') : '');
  const back = !w.contacted ? '' : w.replied ? `${w.replied} of the ${people(w.contacted)} you wrote to this month wrote back` + (w.booked ? `, and ${w.booked} booked a call.` : '.') : `No replies yet from the ${people(w.contacted)} you wrote to this month.`;
  return { kind: 'friday', subject: w.sent ? `Your week: ${g.thisWeek} of ${WEEK_GOAL} new people` : 'Your week, and one small thing for Monday', title: hit ? 'You put in the work this week' : w.sent ? `${g.thisWeek} of ${WEEK_GOAL} new people this week` : 'Monday is a fresh start', button: 'See your results',
    parts: [headed('What you did', did), ...(back ? [headed('What came back', back)] : []), headed('One thing for next week', advice(w)), goalPart(g)] };
}
export function render(m: Mail, token: string) {
  const link = APP + (m.kind === 'daily' ? '#today' : '#tracker'), off = `${APP}emails.html?t=${token}&k=${m.kind}`;
  const label = m.kind === 'daily' ? 'weekday reminder' : 'Friday note', foot = `You're getting this ${label} because you use Pipeline Reps. Reply to this email and it goes straight to Tyler.`;
  const text = [m.title, ...m.parts.map((p) => p.text), `${m.button}:\n${link}`, `${foot}\nTurn off the ${label}: ${off}`].join('\n\n');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.subject)}</title></head><body style="margin:0;background:#F3F5F0;color:#10261D;${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F5F0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px"><tr><td style="padding:30px 28px 26px;${FONT}color:#10261D">
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td><img src="${APP.replace(/app\/$/, '')}img/apple-touch-icon.png" width="34" height="34" alt="" style="display:block;border-radius:8px"></td><td style="padding-left:10px;font-weight:700;font-size:16px;${FONT}">Pipeline Reps</td></tr></table>
<h1 style="margin:0 0 16px;font-family:Archivo,Arial,Helvetica,sans-serif;font-size:30px;line-height:1.1;letter-spacing:-.02em">${esc(m.title)}</h1>
${m.parts.map((p) => p.html).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#0E6A48;border-radius:8px"><a href="${link}" style="display:inline-block;padding:14px 24px;color:#ffffff;font-weight:700;font-size:17px;text-decoration:none;${FONT}">${esc(m.button)}</a></td></tr></table>
</td></tr></table>
<p style="max-width:520px;margin:18px auto 0;font-size:14px;line-height:1.5;color:#55675E;${FONT}">${esc(foot)}<br><a href="${esc(off)}" style="color:#0E6A48">Turn off the ${label}</a></p>
</td></tr></table></body></html>`;
  return { text, html };
}
async function send(to: string, m: Mail, token: string, prefix = ''): Promise<void> {
  const key = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('NOTIFY_FROM');
  if (!key || !from) throw new Error('Email is not set up');
  const address = from.match(/<([^>]+)>/)?.[1] ?? from, { text, html } = render(m, token);
  const res = await fetch(Deno.env.get('RESEND_API_URL') || 'https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `Pipeline Reps <${address}>`, to: [to], reply_to: Deno.env.get('ADMIN_EMAIL') || 'me@tylerpigott.com', subject: prefix + m.subject, text, html,
      headers: { 'List-Unsubscribe': `<${SUPABASE_URL}/functions/v1/coach-emails?t=${token}&k=${m.kind}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

// ---------- who gets what, right now ----------
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The company they worked in last, which is the one the app opens on.
async function currentProspects(userId: string): Promise<Any[]> {
  const ws = (await db(`workspaces?user_id=eq.${userId}&select=id,name`)).filter((w) => w.name !== EXAMPLE);
  if (!ws.length) return [];
  const all = await every(`prospects?user_id=eq.${userId}&workspace_id=in.(${ws.map((w) => w.id).join(',')})&or=(sequence.not.is.null,emails.not.is.null)&select=id,workspace_id,company,contact,person,status,knows,fit_score,email,linkedin,sequence,emails,created_at,updated_at&order=id`);
  const latest = all.reduce((a: Any, p) => (!a || p.updated_at > a.updated_at ? p : a), null);
  return latest ? all.filter((p) => p.workspace_id === latest.workspace_id) : [];
}
async function hourly(now: Date) {
  const start = Date.now(), tally = { daily: 0, friday: 0, quiet: 0, failed: 0 };
  const settings = new Map((await every('email_settings?or=(daily.is.true,friday.is.true)&select=*&order=user_id')).map((x) => [x.user_id, x]));
  for (const p of (await every('profiles?status=eq.approved&select=id,email,status,is_admin,comped,subscription_status&order=id')).filter(hasAccess)) {
    const set = settings.get(p.id); if (!set || !p.email) continue;
    const tz = safeZone(set.timezone), today = dayNum(now, tz), dow = weekday(today), hour = hourIn(now, tz), date = isoDate(today);
    const jobs: ('daily' | 'friday')[] = [];
    if (set.daily && dow % 6 && hour >= 7 && hour < 11 && (set.last_daily ?? '') < date) jobs.push('daily');
    if (set.friday && dow === 5 && hour >= 15 && hour < 19 && (set.last_friday ?? '') < date) jobs.push('friday');
    for (const kind of jobs) {
      if (Date.now() - start > 120_000) return { ...tally, stopped: true }; // the next hour picks up whoever is left
      const col = 'last_' + kind, was = set[col] ?? null;
      // Claim today first, so two runs can't both send.
      const won = await db(`email_settings?user_id=eq.${p.id}&${kind}=is.true&or=(${col}.is.null,${col}.lt.${date})`, 'PATCH', { [col]: date });
      if (!won.length) continue;
      try {
        const list = await currentProspects(p.id), idle = idleDays(list, now, tz);
        let mail: Mail | null = null;
        if (kind === 'daily') {
          // Two quiet weeks and it drops to Mondays only.
          const items = idle > 14 && dow !== 1 ? [] : todayList(list, now, tz);
          if (items.length) mail = dailyMail(items, goalStats(list, now, tz));
        } else if (idle <= 28) mail = fridayMail(weekReview(list, now, tz));
        if (!mail) { tally.quiet++; continue; }
        await send(p.email, mail, set.unsubscribe_token); tally[kind]++;
        await pause(600); // Resend takes two a second
      } catch (e) {
        console.error('coach email failed', kind, p.id, (e as Error).message); tally.failed++;
        await db(`email_settings?user_id=eq.${p.id}`, 'PATCH', { [col]: was }).catch(() => {});
      }
    }
  }
  return tally;
}
// Both emails with made-up people, to the admin, so they can be seen without waiting for Monday.
async function sample(now: Date) {
  const to = Deno.env.get('ADMIN_EMAIL') || 'me@tylerpigott.com', tz = 'America/Los_Angeles', token = crypto.randomUUID();
  const ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
  const seq = (...sent: number[]) => [['email', 0], ['linkedin_note', 0], ['linkedin_dm', 3], ['email', 6], ['call', 8]].map(([channel, day], i) => ({ channel, day, ...(i in sent ? { sentAt: ago(sent[i]) } : {}) }));
  const who = (id: number, contact: string, name: string, company: string, sequence: Any[], status = 'Sent') => ({ id: 's' + id, contact, person: { name }, company, sequence, status, knows: id % 2 ? 'past_client' : '', fit_score: 80, created_at: ago(9) });
  const list = [who(1, 'Dana', 'Dana Example', 'Northlock (example)', seq(4, 4)), who(2, 'Owen', 'Owen Example', 'Keystone (example)', seq(3, 3)), who(3, 'Fay', 'Fay Example', 'Harbor Lock (example)', seq(), 'Drafted'),
    who(4, 'Eli', 'Eli Example', 'Palisade (example)', seq(), 'Drafted'), who(5, 'Lena', 'Lena Example', 'Sentry (example)', seq(2, 2), 'Replied'), who(6, 'Cal', 'Cal Example', 'Ridge (example)', seq(1, 1))];
  await send(to, dailyMail(todayList(list, now, tz), goalStats(list, now, tz)), token, '[Sample] ');
  await pause(600);
  await send(to, fridayMail(weekReview(list, now, tz)), token, '[Sample] ');
  return { sample: 2 };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  try {
    const q = new URL(req.url).searchParams;
    let body: Any = {};
    if (q.get('t')) body = { token: q.get('t'), kind: q.get('k'), on: false };
    else try { body = await req.json(); } catch { /* refused below */ }

    if (body?.token) {
      if (!UUID.test(String(body.token)) || !['daily', 'friday'].includes(body.kind)) return reply(400, { error: 'bad_link' });
      const rows = await db(`email_settings?unsubscribe_token=eq.${body.token}`, 'PATCH', { [body.kind]: body.on === true });
      return rows.length ? reply(200, { kind: body.kind, on: body.on === true }) : reply(404, { error: 'bad_link' });
    }
    if (UUID.test(String(body?.run ?? ''))) {
      const fresh = new Date(Date.now() - 10 * 60_000).toISOString();
      const [run] = await db(`email_runs?id=eq.${body.run}&claimed_at=is.null&created_at=gt.${fresh}`, 'PATCH', { claimed_at: new Date().toISOString() });
      if (run) {
        const result = run.kind === 'sample' ? await sample(new Date()) : await hourly(new Date());
        await db(`email_runs?id=eq.${run.id}`, 'PATCH', { result });
        return reply(200, result);
      }
    }
    return reply(401, { error: 'not_allowed' });
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'server_error' });
  }
}

Deno.serve(handler);
