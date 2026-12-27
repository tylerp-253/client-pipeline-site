// Works out who is due and how the month is going. These are the same rules the app
// uses on the Today screen (app/app.js), done in the person's own time zone.

// deno-lint-ignore no-explicit-any
export type Any = any;
export const MONTH_GOAL = 30, STRETCH = 2, WEEK_GOAL = 7;
const FINISHED = ['Replied', 'Call booked', 'Not a fit'];
const DAY = 864e5;
const s = (v: unknown) => (typeof v === 'string' ? v : '');

const NAMES: Record<string, string[]> = {
  email: ['First email', 'Follow-up email', 'Closing email'], linkedin_note: ['LinkedIn connection note'],
  linkedin_dm: ['LinkedIn message', 'Second LinkedIn message'], call: ['Call opener'],
};

export function safeZone(tz: unknown): string {
  try { new Intl.DateTimeFormat('en-US', { timeZone: s(tz) }); return s(tz) || 'America/Los_Angeles'; } catch { return 'America/Los_Angeles'; }
}
// A date where the person is, as a plain count of days. Makes "3 days later" simple subtraction.
const zones = new Map<string, Intl.DateTimeFormat>();
export function dayNum(t: number | string | Date, tz: string): number {
  if (!zones.has(tz)) zones.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }));
  const p = Object.fromEntries(zones.get(tz)!.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day) / DAY;
}
export const hourIn = (t: Date, tz: string) => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(t));
export const weekday = (n: number) => new Date(n * DAY).getUTCDay();
export const isoDate = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const monthStart = (n: number, add = 0) => { const d = new Date(n * DAY); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + add, 1) / DAY; };
export const monthName = (n: number, add = 0) => new Date(monthStart(n, add) * DAY).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
function workdays(from: number, to: number) { let n = 0; for (let d = from; d < to; d++) if (weekday(d) % 6) n++; return n; }

export const sequenceOf = (p: Any): Any[] => (p.sequence?.length ? p.sequence : (p.emails || []).map((_: Any, n: number) => ({ channel: 'email', day: [0, 3, 10][n] ?? 10 })));
const touchName = (seq: Any[], n: number) => { const names = NAMES[seq[n].channel] || NAMES.email, nth = seq.slice(0, n).filter((x) => x.channel === seq[n].channel).length; return names[nth] || names[names.length - 1]; };
const sentTimes = (p: Any): number[] => sequenceOf(p).filter((t) => t.sentAt).map((t) => Date.parse(t.sentAt)).filter(Number.isFinite);
export function fullName(p: Any): string {
  if (!s(p.contact)) return s(p.company);
  const rest = s(p.person?.name).trim().split(/\s+/).slice(1).map((x: string) => (x === x.toUpperCase() && x ? x[0] + x.slice(1).toLowerCase() : x)).join(' ');
  return p.contact + (rest ? ' ' + rest : '');
}

export function goalStats(prospects: Any[], now: Date, tz: string) {
  const first = new Map<string, number>();
  for (const p of prospects) {
    const at = Math.min(...sentTimes(p)); if (!Number.isFinite(at)) continue;
    const key = s(p.email).trim().toLowerCase() || s(p.linkedin).trim().toLowerCase() || p.id;
    first.set(key, Math.min(at, first.get(key) ?? Infinity));
  }
  const all = [...first.values()].sort((a, b) => a - b).map((t) => dayNum(t, tz));
  const today = dayNum(now, tz), month = monthStart(today), next = monthStart(today, 1), from = Math.max(all.length ? all[0] : today, month);
  const full = workdays(month, next), days = workdays(from, next), goal = days >= full ? MONTH_GOAL : Math.max(2, Math.round(MONTH_GOAL * days / full));
  const mine = all.filter((d) => d >= month), reached = mine.length, before = mine.filter((d) => d < today).length;
  const pace = (to: number) => (days ? goal * Math.min(1, workdays(from, to) / days) : 0);
  const aim = before >= goal ? goal * STRETCH : goal, perDay = Math.min(3, Math.max(2, Math.ceil((aim - before) / Math.max(1, workdays(today, next)))));
  const monday = today - ((weekday(today) + 6) % 7), week = (m: number) => all.filter((d) => d >= m && d < m + 7).length;
  const thisWeek = week(monday); let streak = thisWeek >= WEEK_GOAL ? 1 : 0;
  if (all.length) for (let m = monday - 7; week(m) >= WEEK_GOAL; m -= 7) streak++;
  return { started: all.length > 0, reached, goal, met: reached >= goal, behind: Math.max(0, Math.floor(pace(today) + 1e-9) - reached), ahead: Math.max(0, reached - Math.ceil(pace(today + 1) - 1e-9)), perDay, thisWeek, streak, today, monday, month };
}
export type Goal = ReturnType<typeof goalStats>;
export const paceText = (g: Goal) => !g.started ? 'Your first message starts the count.'
  : g.met ? (g.reached >= g.goal * STRETCH ? "Double the goal. That's a lot of doors open." : 'You hit your goal. Anything from here is a head start.')
  : g.behind ? g.behind + ' behind pace.' : g.ahead ? g.ahead + ' ahead of pace.' : 'On pace.';

export type Item = { name: string; company: string; what: string; late: number; isNew: boolean };
// One line per person for today: follow-ups that are due, then a few new people.
export function todayList(prospects: Any[], now: Date, tz: string): Item[] {
  const g = goalStats(prospects, now, tz), due: (Item & { at: number })[] = [], fresh: { p: Any; item: Item }[] = [];
  let started = 0;
  for (const p of prospects) {
    const seq = sequenceOf(p); if (!seq.length) continue;
    if (seq[0].sentAt && dayNum(seq[0].sentAt, tz) === g.today) started++;
    if (FINISHED.includes(p.status) || p.status === 'Suggested') continue;
    const n = seq.findIndex((t) => !t.sentAt); if (n < 0) continue;
    const what = [...new Set(seq.map((t, i) => (!t.sentAt && t.day === seq[n].day ? touchName(seq, i) : '')).filter(Boolean))].join(' and ');
    const base = { name: fullName(p), company: p.contact ? s(p.company) : '', what };
    const last = seq.filter((t) => t.sentAt).sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))[0];
    if (!last) { fresh.push({ p, item: { ...base, late: 0, isNew: true } }); continue; }
    const at = Date.parse(last.sentAt) + Math.max(0, seq[n].day - last.day) * DAY, d = dayNum(at, tz);
    if (d <= g.today) due.push({ ...base, at, late: g.today - d, isNew: false });
  }
  due.sort((a, b) => a.at - b.at);
  fresh.sort((a, b) => Number(!!b.p.knows) - Number(!!a.p.knows) || (b.p.fit_score ?? 0) - (a.p.fit_score ?? 0));
  return [...due.map(({ at: _at, ...x }) => x), ...fresh.slice(0, Math.max(0, g.perDay - started)).map((x) => x.item)];
}

// Days since they last sent something or added someone. Used to go quiet on people who've gone quiet.
export function idleDays(prospects: Any[], now: Date, tz: string): number {
  const last = Math.max(0, ...prospects.filter((p) => sequenceOf(p).length).flatMap((p) => [...sentTimes(p), Date.parse(p.created_at) || 0]));
  return last ? dayNum(now, tz) - dayNum(last, tz) : Infinity;
}

export function weekReview(prospects: Any[], now: Date, tz: string) {
  const g = goalStats(prospects, now, tz), list = todayList(prospects, now, tz);
  let sent = 0, followUps = 0;
  const month: Any[] = [];
  for (const p of prospects) {
    const days = sentTimes(p).map((t) => dayNum(t, tz)); if (!days.length) continue;
    const first = Math.min(...days), week = days.filter((d) => d >= g.monday && d < g.monday + 7);
    sent += week.length; followUps += week.filter((d) => d !== first).length;
    if (days.some((d) => d >= g.month)) month.push(p);
  }
  const lined = prospects.filter((p) => !FINISHED.includes(p.status) && p.status !== 'Suggested' && sequenceOf(p).some((t) => !t.sentAt));
  return { g, sent, followUps, contacted: month.length, replied: month.filter((p) => ['Replied', 'Call booked'].includes(p.status)).length, booked: month.filter((p) => p.status === 'Call booked').length,
    waiting: list.filter((x) => !x.isNew).length, fresh: lined.filter((p) => !sentTimes(p).length).length, warm: prospects.filter((p) => p.knows && sequenceOf(p).length).length };
}
export type Week = ReturnType<typeof weekReview>;
// The one thing to change, picked by what the week looked like. First match wins.
export function advice(w: Week): string {
  if (!w.sent) return "Nothing went out this week. It happens. On Monday, send one message before you open your inbox. One is enough to get going again.";
  if (w.waiting >= 3) return `You have ${w.waiting} follow-ups waiting. Send those before you write to anyone new. They already know your name.`;
  if (w.contacted >= 15 && !w.replied) return "You're putting in the reps, so look at the message next. Open Monday's first one, press \"Say it differently\", and make the first line about them instead of you.";
  if (w.fresh < 5) return `You have ${w.fresh ? 'only ' + w.fresh : 'no'} new ${w.fresh === 1 ? 'person' : 'people'} lined up. Add 10 on Monday, and the rest of your week takes care of itself.`;
  if (w.g.thisWeek < WEEK_GOAL) return `You reached ${w.g.thisWeek} new ${w.g.thisWeek === 1 ? 'person' : 'people'}, and ${WEEK_GOAL} makes a full week. Pick a time each morning and send two before anything else.`;
  if (!w.warm) return 'Everyone on your list is new to you. Add five people who already know you: past clients, old proposals, anyone who went quiet.';
  return "Don't change a thing. Do the same again next week.";
}
