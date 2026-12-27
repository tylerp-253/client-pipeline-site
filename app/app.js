// Pipeline Reps app. Plain JavaScript, no build step.
// Talks to Supabase for sign-in, data and the server functions.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm';

const CFG = window.CP_CONFIG || {};

// The original fixed menu. New workspaces lead with an idea made for them
// (asset.id "play"); these stay so earlier workspaces keep working.
const ASSETS = [
  { id: 'messaging', name: 'Messaging clarity audit', fits: 'Messaging, brand and copywriting agencies',
    deliverable: 'One page: what a first-time visitor understands in five seconds, the single biggest gap, and what clearer would look like.',
    paste: 'Paste the text of their homepage: headline, subhead, main sections and buttons.' },
  { id: 'seo', name: 'Search gap snapshot', fits: 'SEO and content agencies',
    deliverable: 'One page: three search topics they should own but do not show up for, with the evidence.',
    paste: 'Paste their homepage text plus what your SEO tool shows: searches competitors rank for and they do not. Without that data the app will not guess rankings.' },
  { id: 'ads', name: 'Ad teardown', fits: 'Paid media agencies',
    deliverable: 'One page: their current ads next to two competitors, what is working, and the biggest miss.',
    paste: 'Paste the copy of 2 or 3 of their live ads and 2 competitor ads from the public ad libraries, plus their landing page text.' },
  { id: 'web', name: 'Homepage before-and-after brief', fits: 'Web design and development agencies',
    deliverable: 'One page: what the top of their homepage does now, and a written sketch of a stronger version.',
    paste: 'Paste their homepage text and a few notes on layout: what sits at the top, the main button, anything broken on a phone.' },
  { id: 'email', name: 'Welcome email rewrite', fits: 'Email and lifecycle agencies',
    deliverable: 'One page: their welcome email, what it misses, and the opening lines of a stronger one.',
    paste: 'Join their list and paste the welcome email you receive, plus the text of their signup page.' },
];
const STATUSES = ['New', 'Drafted', 'Approved', 'Sent', 'Replied', 'Call booked', 'Not a fit'];
const FIELDS = [
  { k: 'agency', label: 'Agency name', line: true },
  { k: 'sender', label: 'Your first name, for email sign-offs', line: true },
  { k: 'sells', label: 'What do you sell, and what does it cost?', ph: 'One core offer and its real price. For example: website messaging projects, $12,000 each.',
    coach: 'Push for one core offer and a real price. If they list five services, ask which one they would sell all day.' },
  { k: 'ideal', label: 'Who is your ideal client?', ph: 'Industry, size, location, and the role you sell to.',
    coach: 'Ask for their three best clients by name, then find what those three have in common.' },
  { k: 'notFit', label: 'Who do you not want?', ph: 'The clients that cost more than they pay.',
    coach: 'Ask about the last client they regretted taking.' },
  { k: 'notice', label: 'When you look at a prospect, what is the first thing you notice that is wrong?', ph: 'The thing you spot in the first minute.',
    coach: 'Have them pull up a real prospect and talk out loud for 60 seconds. Write down their exact words.' },
  { k: 'giveaway', label: 'What would you happily give away on a first call?', ph: 'The quick insight you already share for free.',
    coach: 'Listen for the thing they already do for free in sales calls. That is usually the asset.' },
  { k: 'proof', label: 'Proof you can point to (optional)', ph: 'Only real results. Leave blank if you have none yet.',
    coach: 'Only write down results they can back up. The app never invents proof.' },
  { k: 'voice', label: 'Paste 2 or 3 emails you have written', ph: 'Real sent emails work best. Drafts will match this voice.', big: true,
    coach: 'Ask them to forward real sent emails, not polished marketing copy.' },
];
const FIELD = Object.fromEntries(FIELDS.map((f) => [f.k, f]));
// The guided setup: one question per screen. "need" answers must be filled in;
// the rest can be skipped and added later.
const STEPS = [
  { keys: ['agency', 'sender'], need: ['agency', 'sender'], title: "Who's sending these emails?",
    why: 'Your first name signs every email, so it reads like it came from a person, because it did.' },
  { keys: ['sells'], need: ['sells'], title: 'What do you sell, and what does it cost?',
    why: 'Every finding points at a problem this offer fixes. A real price helps the weekly search find companies that can afford you.',
    example: 'Website messaging and copy for B2B software companies. Projects start at $12,000.' },
  { keys: ['ideal'], need: ['ideal'], title: 'Who is your ideal client?',
    why: 'This decides which companies show up in your best fits each week.',
    example: 'B2B software companies in the US with 20 to 200 staff. I sell to the head of marketing or the founder.' },
  { keys: ['notFit'], need: [], title: "Who don't you want?",
    why: "Keeps your weekly suggestions off companies you'd turn down anyway.",
    example: 'Pre-launch startups with no customers yet, and anyone who wants it done in a week.' },
  { keys: ['notice'], need: ['notice'], title: "When you look at a prospect, what's the first thing you notice that's wrong?",
    why: 'It shapes your idea and how the first email opens, so use the words you would say out loud.',
    example: 'The homepage talks about features and never says who it is for or what problem it solves.' },
  { keys: ['giveaway'], need: [], title: 'What would you happily give away on a first call?',
    why: 'It shapes the idea you lead with: something useful they get before you ask for anything.',
    example: 'A five-minute read of their homepage and the one line I would change first.' },
  { keys: ['proof', 'voice'], need: [], title: 'Make the emails sound like you',
    why: 'Both are optional. Real results make the emails stronger, and 2 or 3 emails you have sent make the drafts match your voice.' },
];
const SUGGEST_WEEKLY = 25;
const CHECKLIST = ['Kickoff call held', 'Targeting agreed and written down', 'Voice samples collected', 'Test batch of 5 reviewed together', 'Weekly review time booked'];
const PLANS = [
  { id: 'app', name: 'Work your list', cta: 'Start with my list', main: true, tag: 'Start here', price: '$300', blurb: 'For agencies with contacts they never get around to.',
    items: ['Your list in one place: past clients, old proposals, people who went quiet', 'An idea made for your type of customer', 'Emails, LinkedIn messages and a call opener written for each person', 'A finished one-pager to send when they say yes', 'A daily list of who to write to next, and a goal of 30 people a month'] },
  { id: 'leads', name: 'Fill your list', cta: 'Start with new people', price: '$500', blurb: 'For agencies that need new people to talk to, too.',
    items: ['Everything in Work your list', 'Up to 25 new people a week who fit, and why they fit', "Their LinkedIn, and a checked work email when there's a good one", 'The right person to write to at companies you already know'] },
  { id: 'coaching', name: 'Work it with me', cta: 'Join a group', price: '$1,500', blurb: 'For agencies that want Tyler and a small group in their corner.',
    items: ['Everything in Fill your list', 'A 1:1 kickoff call to set your targeting and your voice', 'A weekly group call, with 10 agencies at most', 'Your real messages reviewed on the call', 'Help with the replies you get'] },
];
// How you already know someone. It changes how we write to them.
const KNOWS = [['', "We haven't met"], ['past_client', 'Past client'], ['proposal', 'We sent them a proposal'], ['talked', 'We talked, then it went quiet'], ['met', 'We met at an event or online'], ['partner', 'Friend or referral partner'], ['client', 'Current client']];
const knowsLabel = (k) => (k ? KNOWS.find(([v]) => v === k)?.[1] || '' : '');
// The habit: 30 different people a month, which is about 7 a week. 60 is the stretch.
const MONTH_GOAL = 30, STRETCH = 2, WEEK_GOAL = 7;

let sb = null;
const state = {
  phase: 'loading', user: null, profile: null, workspaces: [], wsId: null, prospects: [],
  open: null, view: '', toasts: [], menu: null, sheet: null, filter: 'all', q: '', touch: null, loadingWs: false, focusDrawer: false, busy: false, confirm: null, sentTo: '', adminRows: null, confirming: false,
  setup: null, autoPlays: null, addMode: null, csv: null, people: null, picks: null, free: null, todayKey: null, mail: null,
};
const queues = {};

// ---------- small helpers ----------
const $ = (id) => document.getElementById(id);
function add(el, kid) {
  if (kid == null || kid === false) return;
  if (Array.isArray(kid)) { kid.forEach((k) => add(el, k)); return; }
  el.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
}
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (['checked', 'disabled', 'selected', 'open'].includes(k)) el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  kids.forEach((k) => add(el, k));
  return el;
}
const str = (v) => (v == null ? '' : String(v));
const esc = (s) => str(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const assetById = (id) => ASSETS.find((a) => a.id === id) || null;
// What this workspace leads with: its own idea, or one from the old menu.
const assetOf = (w) => {
  const a = w?.asset;
  if (!a) return null;
  if (a.id === 'play') return a.name ? { ...a, paste: 'Paste the text of their homepage and anything else public that helps: a product page, a recent post, a job ad.' } : null;
  const m = assetById(a.id);
  return m ? { ...a, ...m } : null;
};
const ws = () => state.workspaces.find((w) => w.id === state.wsId) || null;
// New people come with the plans that include them.
const hasLeads = () => { const p = state.profile; return !!p && (p.is_admin || p.comped || ['leads', 'coaching'].includes(p.plan)); };
const hasAccess = (p) => !!p && p.status === 'approved' && (p.is_admin || p.comped || ['active', 'trialing'].includes(p.subscription_status || ''));
function field(id, label, control, hint) {
  return h('div', { class: 'col' }, h('label', { for: id, text: label }), control, hint ? h('p', { class: 'muted', text: hint }) : null);
}
// What the working card shows for each AI task. The steps advance on a timer
// paced to how long the task usually takes; the last one stays until it's done.
const WORK = {
  brief: { secs: 50, hint: 'Good research takes a minute or so.', steps: ['Reading your website, page by page', 'Looking up your company', 'Checking what the web says about you', 'Working out who you serve best', 'Writing it all up'] },
  plays: { secs: 30, hint: 'This usually takes under a minute.', steps: ['Thinking like your customer', 'Finding what they would actually want', 'Checking you can make each one from public information', 'Putting the strongest one first'] },
  people: { secs: 5, hint: 'Just a few seconds.', steps: ['Looking up who works there', 'Putting the best contact first'] },
  polish: { secs: 6, hint: 'Just a few seconds.', steps: ['Reading your notes', 'Tightening the wording', "Making sure nothing's made up"] },
  research: { secs: 45, hint: 'This usually takes about a minute.', steps: ['Reading their site', 'Looking for the one clear gap', 'Checking for recent news', 'Writing the emails, LinkedIn messages and call opener'] },
  find: { secs: 60, hint: 'This usually takes about a minute.', steps: ['Searching the web for companies like your best clients', 'Checking each one against your ideal client', 'Scoring the best fits', 'Making sure every company is real'] },
  findPeople: { secs: 30, hint: 'This usually takes under a minute.', steps: ['Turning your ideal client into a search', 'Finding real people who match', 'Checking for a good work email', 'Scoring the best fits'] },
  free_brief: { secs: 50, hint: 'Good research takes a minute or so.', steps: ['Reading your website, page by page', 'Checking what the web says about you', 'Working out who you serve best'] },
  free_idea: { secs: 25, hint: 'Nearly there.', steps: ['Thinking like your customer', 'Finding something they would actually want', 'Counting the people who fit'] },
  rewrite: { secs: 7, hint: 'Just a few seconds.', steps: ['Finding another way in', 'Keeping the facts the same'] },
  asset: { secs: 20, hint: 'This usually takes about 20 seconds.', steps: ['Laying out the page', 'Writing each section', 'Adding a simple next step'] },
  recap: { secs: 10, hint: 'This usually takes about 10 seconds.', steps: ['Reading your coach notes', 'Writing the recap'] },
};
const KICKERS = ['On it.', 'Working on it.', 'Give me a moment.', 'Rolling up my sleeves.'];
let busyTick = null, busyReveal = null, busyFocus = null;
function busy(on, label, work) {
  state.busy = on;
  const box = $('busy'), page = $('app');
  clearInterval(busyTick); clearTimeout(busyReveal);
  if (!on) {
    box.classList.remove('on'); box.hidden = true;
    if (page) page.inert = false;
    if (busyFocus && document.contains(busyFocus)) busyFocus.focus({ preventScroll: true });
    busyFocus = null;
    return;
  }
  busyFocus = document.activeElement;
  $('busyText').textContent = label || 'Working...';
  $('busyKicker').textContent = work ? KICKERS[Math.floor(Math.random() * KICKERS.length)] : 'One moment.';
  const steps = work?.steps || [], list = $('busySteps');
  list.replaceChildren(...steps.map((t) => h('li', { text: t })));
  box.classList.toggle('small', !steps.length);
  const start = Date.now();
  const tick = () => {
    const t = (Date.now() - start) / 1000;
    if (steps.length) {
      const now = Math.min(steps.length - 1, Math.floor(t / (work.secs / steps.length)));
      [...list.children].forEach((li, n) => { li.className = n < now ? 'done' : n === now ? 'now' : 'next'; });
    }
    $('busyTime').textContent = work ? (t >= 6 ? Math.round(t) + ' seconds so far. ' : '') + work.hint : '';
  };
  tick();
  busyTick = setInterval(tick, 500);
  box.hidden = false;
  if (page) page.inert = true;
  // Quick saves finish before the card would even show, so it waits a beat; AI work shows at once.
  busyReveal = setTimeout(() => box.classList.add('on'), work ? 10 : 300);
}
function queued(key, fn) {
  const p = (queues[key] || Promise.resolve()).then(fn, fn);
  queues[key] = p.catch(() => {});
  return p;
}

// ---------- data ----------
async function loadProfile() {
  const { data, error } = await sb.from('profiles').select('*').eq('id', state.user.id).maybeSingle();
  if (error) throw error;
  return data;
}
// Which emails they get. Their time zone comes from the browser, so the reminder lands in their morning.
async function loadMail() {
  const { data } = await sb.from('email_settings').select('user_id, daily, friday, timezone').eq('user_id', state.user.id).maybeSingle();
  if (!data) return;
  state.mail = data;
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* keep the saved one */ }
  if (tz && tz !== data.timezone) saveMail({ timezone: tz });
  if (state.view === 'billing') render();
}
async function saveMail(fields) {
  const was = { ...state.mail }; Object.assign(state.mail, fields);
  const { error } = await sb.from('email_settings').update(fields).eq('user_id', state.user.id);
  if (!error) return true;
  state.mail = was; return false;
}
async function loadWorkspaces() {
  const { data, error } = await sb.from('workspaces').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  state.workspaces = data || [];
  const last = (() => { try { return localStorage.getItem('cp:last-ws') || ''; } catch { return ''; } })();
  state.wsId = state.workspaces.some((w) => w.id === last) ? last : (state.workspaces[0]?.id || null);
  await loadProspects();
}
async function loadProspects() {
  state.prospects = [];
  if (!state.wsId) return;
  const wid = state.wsId;
  const { data, error } = await sb.from('prospects').select('*').eq('workspace_id', wid).order('created_at', { ascending: false });
  if (error) { setNotice('Your prospects could not be loaded. Check your connection and reopen the workspace.'); return; }
  if (state.wsId === wid) state.prospects = data || [];
}
function rememberWs(id) { try { localStorage.setItem('cp:last-ws', id || ''); } catch { /* private mode */ } }
function saveFailed(error) {
  console.error(error);
  setNotice('That change could not be saved. Check your connection, then make the change again.', 'error');
}
function saveWs(w, fields) {
  Object.assign(w, fields);
  return queued('w:' + w.id, async () => {
    const { error } = await sb.from('workspaces').update(fields).eq('id', w.id);
    if (error) saveFailed(error);
  });
}
function saveProspect(p, fields) {
  Object.assign(p, fields);
  return queued('p:' + p.id, async () => {
    const { error } = await sb.from('prospects').update(fields).eq('id', p.id);
    if (error) saveFailed(error);
  });
}
async function createWs(name, example) {
  const row = { name: name || 'Untitled workspace', mode: 'self', intake: {} };
  if (example) {
    row.name = 'Sample agency (example data)';
    row.intake = { agency: 'Sample agency', sender: 'Alex',
      sells: 'Website messaging and copy projects for B2B software companies, $12,000 a project.',
      ideal: 'B2B software companies with 20 to 200 staff. We sell to the head of marketing or the founder.',
      notFit: 'Pre-launch startups with no customers yet.',
      notice: 'The homepage talks about features and never says who it is for or what problem it solves.',
      giveaway: 'A five-minute read of their homepage and the one thing I would change.', proof: '', voice: '', _done: true };
    row.asset = { id: 'play', name: "Your homepage through a buyer's eyes",
      deliverable: 'One page showing what a first-time buyer understands in five seconds, where they get lost, and the question they leave with.',
      problem: 'Buyers leave without understanding what the product does, so demo requests stay flat.',
      why: 'A head of marketing is too close to the page to see it fresh. This gives them something to forward to the founder.',
      lookFor: ['A headline that could belong to any competitor', 'No mention of who it is for', 'More than one main button at the top'],
      openingAngle: 'Quote their headline, then say what a buyer would take from it.', sample: '', conversation: 'It opens a conversation about their message, which is what the $12,000 project fixes.',
      question: 'Want me to send the page over?', outline: ['What a buyer sees first', 'Where they get lost', 'The question they leave with'] };
  }
  busy(true, 'Creating your workspace...');
  try {
    const { data, error } = await sb.from('workspaces').insert(row).select().single();
    if (error) throw error;
    state.workspaces.push(data);
    state.wsId = data.id; state.prospects = []; state.open = null; state.setup = null;
    rememberWs(data.id);
    if (example) {
      const { data: p, error: pe } = await sb.from('prospects').insert({
        workspace_id: data.id, company: 'Sample Co (example)', contact: 'Jordan', role: 'Head of Marketing',
        material: 'Headline: The all-in-one platform for modern operations.\nSubhead: Powerful, flexible, and built to scale with your business.\nButtons: Learn more, Get started, Watch video.\nSection 1: Seamless integrations.\nSection 2: Enterprise-grade security.\nSection 3: Trusted by teams everywhere.\nFooter: Contact sales.',
      }).select().single();
      if (!pe) state.prospects = [p];
    }
    go('setup');
    return data;
  } catch (e) { saveFailed(e); return null; } finally { busy(false); }
}
async function deleteWs(w) {
  busy(true, 'Deleting...');
  const { error } = await sb.from('workspaces').delete().eq('id', w.id);
  busy(false);
  if (error) { saveFailed(error); return; }
  state.workspaces = state.workspaces.filter((x) => x.id !== w.id);
  state.wsId = state.workspaces[0]?.id || null; state.confirm = null;
  rememberWs(state.wsId);
  await loadProspects();
  render();
}
async function switchWs(id) {
  state.wsId = id; state.open = null; state.sheet = null; state.filter = 'all'; state.q = ''; rememberWs(id);
  state.loadingWs = true; render();
  await loadProspects();
  state.loadingWs = false; render();
}

// ---------- server functions ----------
async function invoke(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body: body || {} });
  if (!error) return data;
  let info = null;
  try { if (error.context && typeof error.context.json === 'function') info = await error.context.json(); } catch { /* not JSON */ }
  throw { code: info?.error || 'network', message: info?.message || 'Could not reach the server. Check your connection and try again.' };
}
async function ask(label, task, data, opts = {}) {
  if (state.busy) return null;
  setNotice(''); // old messages are about the last thing, not this one
  busy(true, label, WORK[opts.work || task]);
  try {
    const out = await invoke('ai', { task, data });
    return out?.result ?? null;
  } catch (e) {
    if (e.code === 'not_approved' || e.code === 'no_plan' || e.code === 'not_signed_in') { await loadAccount(); }
    setNotice(opts.fix ? opts.fix(e) : e.message, 'error');
    return null;
  } finally { busy(false); }
}
const promptData = (w, extra) => ({ intake: w.intake || {}, asset: w.asset || null, brief: w.brief || null, ...extra });
const prospectData = (p) => ({ company: p.company, contact: p.contact, role: p.role, url: p.url, notes: p.notes, material: p.material, person: p.person || null, knows: p.knows || '', history: p.history || '' });
// "Acme Ops | Home" -> "Acme Ops"
const nameFromTitle = (t) => str(t).split(/\s[|\u2013\u2014:-]\s|\s\|/)[0].trim().slice(0, 200);
const domainOf = (u) => {
  let t = str(u).trim(); if (!t) return '';
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  try { const d = new URL(t).hostname.toLowerCase().replace(/^www\./, ''); return d.includes('.') ? d : ''; } catch { return ''; }
};
// A person's LinkedIn page, tidied, or '' if it isn't one.
const profileUrl = (v) => {
  let t = str(v).trim(); if (!t) return '';
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  try { const u = new URL(t); return /(^|\.)linkedin\.com$/i.test(u.hostname) && /^\/in\/[^/]/.test(u.pathname) ? ('https://www.linkedin.com' + u.pathname).slice(0, 500) : ''; } catch { return ''; }
};
const isEmail = (e) => /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(str(e).trim());

// Asks once whether people search is connected, so the screens can say what to expect.
async function loadFeatures() {
  try { const out = await invoke('ai', { task: 'status' }); state.people = !!out?.result?.people; render(); } catch { /* the app works either way */ }
}
const proofText = (rows) => (rows || []).map((x) => x.claim).join('\n');
async function researchCompany(w, url, notes) {
  const label = url ? 'Learning everything we can about ' + domainOf(url) + '.' : 'Learning about your agency from your notes.';
  const r = await ask(label, 'brief', { url, notes });
  if (!r) return false;
  const old = w.intake || {}, intake = { ...old, website: r.url || url || str(old.website), brainDump: str(notes).slice(0, 8000) };
  const drafted = { ...(intake._drafted || {}) };
  // Fill what's empty or still our own draft. Never overwrite what they wrote.
  for (const [k, v] of Object.entries(r.answers || {})) {
    if (v && (!str(intake[k]).trim() || drafted[k])) { intake[k] = v; drafted[k] = true; }
  }
  // Proof only counts with a source, so the answer mirrors the sourced list.
  if (drafted.proof || !str(intake.proof).trim()) { intake.proof = proofText(r.brief?.proof); if (intake.proof) drafted.proof = true; else delete drafted.proof; }
  intake._drafted = drafted; intake._checked = false;
  const first = r.brief?.customerTypes?.[0];
  intake.focus = first ? first.name : '';
  if (first?.ideal && drafted.ideal) intake.ideal = first.ideal;
  const fields = { intake, brief: r.brief };
  if (intake.agency && (w.name === domainOf(url) || w.name === 'New workspace')) fields.name = intake.agency.slice(0, 120);
  await saveWs(w, fields);
  return r.warning || true; // a warning to show once the next screen is up
}
const playsOf = (w) => (Array.isArray(w.plays) ? w.plays : []);
async function inventPlays(w, steer) {
  const seen = playsOf(w);
  const r = await ask(seen.length ? 'Coming up with three more.' : 'Coming up with ideas your customers would want.', 'plays', promptData(w, { asset: null, steer: str(steer).slice(0, 1500), seen: seen.map((x) => x.name) }));
  if (!r?.plays?.length) return false;
  await saveWs(w, { plays: [...r.plays, ...seen].slice(0, 9) });
  render(); window.scrollTo(0, 0);
  return true;
}
async function researchProspect(p) {
  const w = ws(); if (!w) return;
  if (!str(p.material).trim() && !domainOf(p.url)) { setNotice('Add their website or paste their material first. The outreach has to come from something real.'); return; }
  const who = str(p.contact).trim() ? p.contact + ' at ' + p.company : p.company;
  const r = await ask('Writing custom outreach for ' + who + '.', 'research', promptData(w, { prospect: prospectData(p) }));
  if (!r) return;
  const extra = {};
  if (r.material) extra.material = r.material;
  if (r.siteTitle && (!str(p.company).trim() || p.company === domainOf(p.url))) extra.company = nameFromTitle(r.siteTitle) || p.company;
  if (!r.enough) await saveProspect(p, { ...extra, missing: r.missing, finding: null, emails: null, sequence: null });
  else {
    await saveProspect(p, { ...extra, missing: '', finding: r.finding, emails: null, sequence: r.sequence, asset: null, status: ['New', 'Suggested'].includes(p.status) ? 'Drafted' : p.status });
    state.touch = null;
  }
  render();
}
async function findBestFits() {
  const w = ws(); if (!w) return false;
  const r = await ask(state.people ? 'Finding people you should talk to.' : 'Finding your best-fit companies.', 'find', { workspaceId: w.id }, { work: state.people ? 'findPeople' : 'find' });
  if (!r) return false;
  const fresh = (r.added || []).filter((x) => x.workspace_id === w.id && !state.prospects.some((p) => p.id === x.id));
  state.prospects = [...fresh, ...state.prospects];
  const n = fresh.length, people = r.via === 'people';
  setNotice(n ? 'Found ' + n + ' new ' + (people ? (n === 1 ? 'person' : 'people') : (n === 1 ? 'company' : 'companies')) + ' who fit. Pick one and we write their outreach.'
    : 'No new strong matches this time. Try making your ideal client in Setup a little broader.', n ? 'success' : 'info');
  render();
  return true;
}
// Looks up who to talk to at a company we already have.
async function findPerson(p) {
  const w = ws(); if (!w) return;
  const r = await ask('Finding the right person at ' + p.company + '.', 'people', { workspaceId: w.id, url: p.url });
  if (!r) return;
  state.picks = { id: p.id, rows: r.people || [] };
  if (!state.picks.rows.length) setNotice("We couldn't find anyone there. Add a contact yourself if you know one.", 'info');
  render();
}
async function buildAsset(p) {
  const w = ws(); if (!w || !p.finding) return;
  const r = await ask('Making the finished piece.', 'asset', promptData(w, { prospect: prospectData(p), finding: p.finding }));
  if (!r) return;
  await saveProspect(p, { asset: r });
  render();
}
async function writeRecap() {
  const w = ws(); if (!w) return;
  const done = CHECKLIST.filter((c, i) => w.checklist && w.checklist[i]);
  const r = await ask('Writing the kickoff recap.', 'recap', promptData(w, { coachNotes: w.coach_notes, done }));
  if (!r) return;
  await saveWs(w, { recap: r.text });
  render();
}
async function startCheckout(plan) {
  if (state.busy) return;
  busy(true, 'Opening secure checkout...');
  try {
    const out = await invoke('create-checkout', { plan });
    if (out?.url && /^https:\/\//.test(out.url)) { location.href = out.url; return; }
    setNotice('Checkout did not open. Try again.');
  } catch (e) { setNotice(e.message); } finally { busy(false); }
}
// Opens Stripe on the page for changing plans.
const switchPlan = () => openPortal('switch');
async function openPortal(flow) {
  if (state.busy) return;
  busy(true, 'Opening billing...');
  try {
    const out = await invoke('billing-portal', flow === 'switch' ? { flow } : undefined);
    if (out?.url && /^https:\/\//.test(out.url)) { location.href = out.url; return; }
    setNotice('Billing did not open. Try again.');
  } catch (e) { setNotice(e.message); } finally { busy(false); }
}

// ---------- copy and download ----------
function copyText(text, btn) {
  const done = (msg) => { const old = [...btn.childNodes]; btn.textContent = msg; setTimeout(() => { btn.replaceChildren(...old); }, 1600); };
  if (!navigator.clipboard) { done('Select the text and copy it'); return; }
  navigator.clipboard.writeText(text).then(() => done('Copied'), () => done('Select the text and copy it'));
}
function assetAsText(p) {
  const a = p.asset, out = [a.title, '', a.intro, ''];
  a.sections.forEach((s) => out.push(s.heading, s.body, ''));
  out.push(a.nextStep);
  return out.join('\n');
}
function downloadAsset(p) {
  const a = p.asset, w = ws(), who = esc(w.intake?.agency || w.name);
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(a.title) +
    '</title><style>body{font-family:Georgia,serif;max-width:680px;margin:48px auto;padding:0 24px;color:#10261D;line-height:1.55}h1{font-family:Arial,sans-serif;font-size:28px;line-height:1.2}h2{font-family:Arial,sans-serif;font-size:17px;margin-top:28px}.by{font-family:Arial,sans-serif;font-size:13px;color:#4A5C53}.next{border-top:2px solid #0E6A48;margin-top:32px;padding-top:16px}</style></head><body>' +
    '<p class="by">Prepared for ' + esc(p.company) + ' by ' + who + '</p><h1>' + esc(a.title) + '</h1><p>' + esc(a.intro) + '</p>' +
    a.sections.map((s) => '<h2>' + esc(s.heading) + '</h2><p>' + esc(s.body) + '</p>').join('') +
    '<p class="next">' + esc(a.nextStep) + '</p></body></html>';
  const name = (str(p.company).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'prospect') + '-value-asset.html';
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const link = h('a', { href: url, download: name });
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- the free first idea (one per person, before payment) ----------
const savedSite = () => { try { return localStorage.getItem('cp:site') || ''; } catch { return ''; } };
const keepSite = (v) => { try { if (v) localStorage.setItem('cp:site', v); else localStorage.removeItem('cp:site'); } catch { /* private mode */ } };
async function loadFree() {
  const [f, w] = await Promise.all([sb.from('free_ideas').select('*').maybeSingle(), sb.from('workspaces').select('*').order('created_at', { ascending: true })]);
  if (f.error || w.error) { console.error(f.error || w.error); return; }
  state.free = f.data || null; state.workspaces = w.data || [];
}
const freeWs = () => state.workspaces.find((w) => w.id === state.free?.workspace_id) || null;
const freeIdea = () => (state.free?.done_at ? freeWs()?.plays?.[0] || null : null);
async function runFree(url, notes) {
  if (!freeWs()?.brief || url || notes) {
    const r = await ask(url ? 'Learning everything we can about ' + domainOf(url) + '.' : 'Learning about your agency from your notes.', 'free_brief', { url, notes });
    if (!r) { render(); return; }
    state.workspaces = [...state.workspaces.filter((x) => x.id !== r.workspace.id), r.workspace];
    state.free = { ...state.free, workspace_id: r.workspace.id };
  }
  const got = await ask('Coming up with something your customers would want.', 'free_idea', {});
  if (!got) { render(); return; }
  const w = freeWs(); if (w) w.plays = [got.idea];
  state.free = { ...state.free, matches: got.matches, done_at: new Date().toISOString() };
  keepSite('');
  render(); window.scrollTo(0, 0);
}

// ---------- account flow ----------
let sessionUid; // the user the screen was last loaded for; token refreshes don't reload
async function onSession(session) {
  const uid = session?.user?.id || null;
  if (uid === sessionUid) return;
  sessionUid = uid;
  state.user = session?.user || null;
  if (!state.user) { state.phase = 'signedout'; state.profile = null; render(); return; }
  await loadAccount();
}
async function loadAccount() {
  try {
    let profile = await loadProfile();
    for (let i = 0; !profile && i < 3; i++) { await new Promise((r) => setTimeout(r, 800)); profile = await loadProfile(); }
    state.profile = profile;
  } catch (e) {
    console.error(e);
    state.phase = 'error'; render(); return;
  }
  const p = state.profile;
  const params = new URLSearchParams(location.search);
  if (params.get('checkout') === 'success' && !hasAccess(p)) {
    state.phase = 'plans'; state.confirming = true; render();
    for (let i = 0; i < 15 && !hasAccess(state.profile); i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try { state.profile = await loadProfile(); } catch { /* keep trying */ }
    }
    state.confirming = false;
    if (!hasAccess(state.profile)) setNotice('Your payment went through, but your plan has not shown up yet. Refresh this page in a minute.');
  }
  if (params.has('checkout')) {
    if (params.get('checkout') === 'cancel') setNotice('Checkout was cancelled. Nothing was charged.');
    history.replaceState(null, '', location.pathname + location.hash);
  }
  const q = state.profile;
  // Lets the admin know someone new signed up. The server sends this at most once per person.
  if (q?.status === 'pending') {
    invoke('notify', { event: 'signup' }).catch((e) => console.warn('Sign-up notification not sent:', e.message));
  }
  if (!q) state.phase = 'error';
  else if (q.status === 'rejected') state.phase = 'rejected';
  else if (!hasAccess(q)) state.phase = 'plans';
  else {
    state.phase = 'app';
    if (state.people === null) loadFeatures();
    loadMail();
    try { await loadWorkspaces(); } catch (e) { console.error(e); setNotice('Your workspaces could not be loaded. Refresh the page to try again.'); }
  }
  // Not in yet: they can still see their one free idea.
  if (state.phase === 'plans') {
    await loadFree();
    try { if (localStorage.getItem('cp:plans')) { state.showPlans = true; localStorage.removeItem('cp:plans'); } } catch { /* private mode */ }
  }
  render();
  if (state.phase === 'plans' && savedSite() && !state.free?.done_at) {
    const site = savedSite(); keepSite(''); // once, so a failed run doesn't repeat by itself
    if (domainOf(site)) runFree(site, '');
  }
}
async function signOut() {
  await sb.auth.signOut();
  sessionUid = null;
  Object.assign(state, { user: null, profile: null, workspaces: [], wsId: null, prospects: [], adminRows: null, phase: 'signedout', sentTo: '', free: null, mail: null, showPlans: false, view: '' });
  render();
}

// ---------- rendering ----------
// Small line icons, drawn to match the clerk: round caps, 1.8 stroke.
const ICONS = {
  today: '<rect x="4" y="5" width="16" height="15.5" rx="2"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4M9 15l2.2 2.2L15.5 13"/>',
  setup: '<path d="M9 4h6M8 3h8a1 1 0 0 1 1 1v1H7V4a1 1 0 0 1 1-1z"/><path d="M7 5H5.5A1.5 1.5 0 0 0 4 6.5v13A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 18.5 5H17"/><path d="M8 11l1.5 1.5L12 10M8 16.5l1.5 1.5 2.5-2.5M14 11.5h3M14 17h3"/>',
  prospects: '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M8 13h8M8 16h5"/>',
  tracker: '<path d="M4 20h16"/><path d="M6.5 16v-4M11 16V8M15.5 16v-6M20 16V5" transform="translate(-.5 0)"/>',
  billing: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
  admin: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M8 10l4 4 4-4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  linkedin: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8 11v5.5M8 7.6v.1M12 16.5V11M12 13.5c0-1.6 1-2.6 2.3-2.6s2.2 1 2.2 2.6v3"/>',
  phone: '<path d="M6 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a1.6 1.6 0 0 1-1.7 1.6A15 15 0 0 1 4.4 5.2 1.6 1.6 0 0 1 6 3.5z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  logout: '<path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15M10 16l4-4-4-4M14 12H4"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
};
function svgFrom(markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; }
const icon = (name) => svgFrom('<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>');
// The brand mark: a pipe that runs in one side, through three reps, and out the other.
const markSvg = () => svgFrom('<svg class="mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M-6 16H44a8 8 0 0 1 0 16H20a8 8 0 0 0 0 16H70" fill="none" stroke="currentColor" stroke-width="8"/></svg>');
// A still copy of the clerk from the working card, for empty states.
const clerk = (still) => {
  const el = document.querySelector('#busy .bot').cloneNode(true);
  if (still) el.classList.add('still');
  return el;
};
const brand = (href) => h('a', { class: 'brand', href: href || '../', 'aria-label': 'Pipeline Reps home' }, markSvg(), h('span', { text: 'Pipeline Reps' }));
const pageHead = (title, sub, ...actions) => h('div', { class: 'page-head' },
  h('div', { class: 'col' }, h('h1', { text: title }), sub ? (typeof sub === 'string' ? h('p', { text: sub }) : sub) : null),
  actions.filter(Boolean).length ? h('div', { class: 'row' }, actions) : null);
const initial = (email) => (str(email).trim()[0] || '?').toUpperCase();

let toastSeq = 0;
function dismissToast(id) { state.toasts = state.toasts.filter((t) => t.id !== id); renderNotice(); }
const ERRORISH = /(could not|couldn't|did not|didn't|does not look|not right|failed|wrong|limit|expired|isn't|not found|too big|first\b|Enter |Add their|Add your|Choose|Describe|Paste|We couldn't|Only)/i;
function setNotice(msg, kind) {
  if (!msg) { state.toasts = []; renderNotice(); return; }
  const t = { id: ++toastSeq, msg, kind: kind || (ERRORISH.test(msg) ? 'error' : 'info') };
  state.toasts = [...state.toasts.filter((x) => x.msg !== msg), t].slice(-3);
  renderNotice();
  setTimeout(() => dismissToast(t.id), t.kind === 'error' ? 14000 : 7000);
}
function renderNotice() {
  const box = $('notice'); box.replaceChildren();
  state.toasts.forEach((t) => box.appendChild(h('div', { class: 'toast ' + t.kind, role: t.kind === 'error' ? 'alert' : 'status' },
    h('span', { text: t.msg }),
    h('button', { type: 'button', onclick: () => dismissToast(t.id) }, 'Dismiss'))));
}
function go(view) {
  state.view = view; state.menu = null; state.open = null; state.sheet = null;
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  render(); window.scrollTo(0, 0);
}
function render() {
  renderNotice();
  const root = $('app'), y = window.scrollY;
  let view;
  if (state.phase === 'app') view = viewShell();
  else if (state.phase === 'unconfigured') view = authFrame(viewUnconfigured());
  else if (state.phase === 'loading') view = authFrame(h('div', { class: 'auth-card' }, h('div', { class: 'skeleton', style: 'height:28px;width:60%' }), h('div', { class: 'skeleton', style: 'height:14px' }), h('div', { class: 'skeleton', style: 'height:14px;width:80%' })));
  else if (state.phase === 'error') view = authFrame(viewError());
  else if (state.phase === 'signedout') view = authFrame(viewSignIn(), true);
  else if (state.phase === 'rejected') view = authFrame(viewRejected());
  else view = authFrame(state.confirming ? viewPlans(true) : viewFree());
  root.replaceChildren(view);
  document.body.classList.toggle('locked', state.phase === 'app' && !!(state.sheet || (state.open && state.view === 'prospects')));
  window.scrollTo(0, y);
  if (state.focusDrawer) { state.focusDrawer = false; const c = document.querySelector('.drawer [data-close], .dialog [data-close]'); if (c) c.focus(); }
}
function authFrame(content) {
  return h('div', { class: 'auth' + (state.phase === 'signedout' ? ' cover' : '') },
    h('header', { class: 'auth-top' }, brand(),
      state.user ? h('div', { class: 'row' }, h('span', { class: 'muted', text: state.user.email || '' }), h('button', { type: 'button', class: 'quiet small', onclick: signOut }, 'Sign out')) : h('span', { class: 'pill', text: 'Early access' })),
    h('main', { class: 'auth-body', id: 'main' }, content));
}

function viewUnconfigured() {
  return h('div', { class: 'auth-card' }, h('h1', { text: 'Almost there' }),
    h('p', { text: 'This app is not connected to Supabase yet. Add your Project URL and publishable key to app/config.js, as the setup guide describes.' }));
}
function viewError() {
  return h('div', { class: 'auth-card' }, h('h1', { text: 'Your account did not load' }),
    h('p', { text: 'Check your connection and try again.' }),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => loadAccount() }, 'Try again'),
      h('button', { type: 'button', class: 'quiet', onclick: signOut }, 'Sign out')));
}
function signInPitch() {
  const site = domainOf(savedSite());
  return h('div', { class: 'auth-pitch' },
    h('h2', { text: site ? 'Your free idea is one step away.' : 'A little outreach, every day.' }),
    h('p', { text: site ? "We'll read " + site + ', work out who you serve best, and come up with something useful to send them.'
      : 'Pipeline Reps finds people worth talking to, makes something useful for each one, and lines up who to write to next.' }));
}
function viewSignIn() {
  const email = h('input', { type: 'email', id: 'email', autocomplete: 'email', placeholder: 'you@youragency.com', value: state.sentTo });
  const send = async (e) => {
    e.preventDefault();
    const addr = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) { setNotice('Enter a valid email address.', 'error'); email.focus(); return; }
    busy(true, 'Sending your sign-in email...');
    const { error } = await sb.auth.signInWithOtp({ email: addr, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    busy(false);
    if (error) { setNotice(/rate|seconds/i.test(error.message) ? 'Please wait a minute before asking for another email.' : 'The email could not be sent. Check the address and try again.', 'error'); return; }
    state.sentTo = addr; setNotice(''); render();
  };
  let card;
  if (!state.sentTo) {
    card = h('form', { class: 'auth-card', onsubmit: send, novalidate: true },
      h('h1', { text: savedSite() ? 'Where should we send it?' : 'Sign in or get started' }),
      h('p', { class: 'muted', style: 'font-size:15px', text: "Enter your work email. We'll send a sign-in link and a 6-digit code" + (savedSite() ? ', and your idea stays saved for you.' : '. No password to remember.') }),
      field('email', 'Work email', email),
      h('button', { type: 'submit', class: 'primary' }, 'Email me a sign-in link'),
      h('p', { class: 'faint', text: 'New here? You get one free idea right away. Pick a plan when you want the rest.' }));
  } else {
    const code = h('input', { type: 'text', id: 'code', class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '10', placeholder: '000000' });
    const verify = async (e) => {
      e.preventDefault();
      const token = code.value.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) { setNotice('Enter the code from the email.', 'error'); code.focus(); return; }
      busy(true, 'Signing you in...');
      const { error } = await sb.auth.verifyOtp({ email: state.sentTo, token, type: 'email' });
      busy(false);
      if (error) { setNotice('That code did not work. It may have expired: ask for a new email.', 'error'); return; }
      setNotice('');
    };
    card = h('form', { class: 'auth-card', onsubmit: verify, novalidate: true },
      h('h1', { text: 'Check your email' }),
      h('p', { class: 'muted', style: 'font-size:15px' }, 'We sent a sign-in link and a code to ', h('b', { text: state.sentTo }), '. Click the link, or type the code here.'),
      field('code', 'Code from the email', code),
      h('button', { type: 'submit', class: 'primary' }, 'Sign in'),
      h('div', { class: 'row between' },
        h('button', { type: 'button', class: 'quiet small', onclick: () => { state.sentTo = ''; render(); } }, 'Use a different email')),
      h('p', { class: 'faint', text: 'Nothing yet? Check your spam folder. Links work best opened in this same browser; the code works anywhere.' }));
  }
  return h('div', { class: 'auth-split' }, signInPitch(), card);
}
function freeStart() {
  const w = freeWs(), url = h('input', { type: 'url', id: 'free-url', value: savedSite() || str(w?.intake?.website) || workDomain(), placeholder: 'youragency.com', autocomplete: 'url' });
  const notes = h('textarea', { id: 'free-notes', value: str(w?.intake?.brainDump), placeholder: "Who you serve, what you charge, results you're proud of. Messy is fine." });
  const go = (e) => {
    e.preventDefault();
    const v = url.value.trim(), n = notes.value.trim();
    if (v && !domainOf(v)) { url.focus(); setNotice('That website address does not look right. Try something like youragency.com.', 'error'); return; }
    if (!v && n.length < 20) { url.focus(); setNotice('Add your website, or a few sentences about your agency.', 'error'); return; }
    runFree(v, n);
  };
  if (w?.brief) return h('div', { class: 'auth-card' }, h('h1', { text: 'We know your agency. Ready for your idea?' }), h('p', { text: str(w.brief.summary) }),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary big', onclick: () => runFree('', '') }, 'Show me my idea')));
  return h('form', { class: 'auth-card', onsubmit: go, novalidate: true },
    h('h1', { text: 'See your first idea free' }),
    h('p', { text: 'We read your website, work out who you serve best, and come up with something useful to send them. Everyone gets one.' }),
    field('free-url', 'Your website', url),
    h('details', { open: !!notes.value }, h('summary', { text: "Tell us something your website doesn't say" }), h('label', { for: 'free-notes', class: 'sr', text: 'Anything your website does not say' }), notes),
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'primary big' }, 'Show me what to send')));
}
// Everyone who hasn't paid lands here: their free idea first, then the plans.
function viewFree() {
  const idea = freeIdea(), past = !!state.profile?.subscription_status;
  if (idea && !state.showPlans && !past) return viewFirstIdea(idea);
  // Past customers, and anyone whose free idea is used up, go straight to the plans.
  if (state.showPlans || past || state.free?.done_at) return viewPlans(true);
  return h('div', { class: 'stack', style: 'width:100%;max-width:440px' }, freeStart(),
    h('p', { class: 'muted', style: 'text-align:center' }, 'Already sure? ', h('button', { type: 'button', class: 'linkish', onclick: () => { state.showPlans = true; render(); window.scrollTo(0, 0); } }, 'See the plans')));
}
const countText = (n) => (n >= 10000 ? '10,000+' : n.toLocaleString('en-US'));
function viewFirstIdea(x) {
  const w = freeWs(), m = state.free.matches, focus = str(w?.intake?.focus);
  const say = str(x.sample).trim();
  return h('div', { class: 'first' },
    h('div', { class: 'first-head' }, h('h1', { text: "Here's what we'd send your next client." }),
      h('p', {}, focus ? ['You look strongest with ', h('b', { text: focus.toLowerCase() === focus ? focus : focus[0].toLowerCase() + focus.slice(1) }), ". So here's something they'd want before you ask for anything."] : "It's something they'd want before you ask for anything.")),
    h('div', { class: 'first-grid' },
      h('section', { class: 'idea-card', 'aria-label': 'Your free idea' }, h('p', { class: 'hand', text: 'Made for ' + (w?.intake?.agency || 'you') + '.' }),
        h('h2', { text: x.name }), h('p', { class: 'what', text: x.deliverable }),
        say ? [h('p', { class: 'lab', text: 'How the first email could open' }), h('div', { class: 'opens', text: say })] : null,
        x.why ? h('p', {}, h('b', { text: "Why they'd want it. " }), x.why) : null,
        x.conversation ? h('p', {}, h('b', { text: 'The conversation it starts. ' }), x.conversation) : null),
      h('div', { class: 'stack', style: 'gap:28px' },
        h('section', { class: 'match' },
          h('h2', { text: m?.total ? countText(m.total) + (m.total === 1 ? ' person fits' : ' people fit') + ' this right now.' : "Next, we find the people who'd want this." }),
          m?.sample?.length ? h('ul', {}, m.sample.map((t) => h('li', { text: [t.role, t.industry, t.place].filter(Boolean).join(', ') }))) : null,
          h('p', { text: 'Start with people you already know. Add new ones when your list runs low.' }),
          h('button', { type: 'button', class: 'gold', onclick: () => startCheckout('app') }, 'Write to people I already know, $300 a month'),
          h('button', { type: 'button', class: 'ghost', onclick: () => startCheckout('leads') }, 'Meet new people too, $500 a month'),
          h('button', { type: 'button', class: 'ghost', onclick: () => startCheckout('coaching') }, 'Do it with a group and a coach, $1,500 a month'),
          h('p', { class: 'fine', text: 'Renews every month until you cancel, which you can do any time in Billing. Plan to keep at it, because a little every day is what works.' })),
        w?.brief?.summary ? h('section', { class: 'learned' }, h('h2', { text: 'What we learned about you' }), h('p', { text: w.brief.summary })) : null,
        h('p', { class: 'faint', text: 'This is your one free idea. Your research is saved, so nothing starts over when you join.' }))));
}
function viewRejected() {
  return h('div', { class: 'auth-card' }, h('h1', { text: "We're not a fit right now" }),
    h('p', { text: "Thanks for your interest in Pipeline Reps. Early access is limited, and we can't open an account for you at the moment. If you think this is a mistake, reply to any email from us." }));
}
function planCard(pl, current) {
  return h('div', { class: 'plan' + (pl.main ? ' main' : '') },
    pl.main ? h('span', { class: 'pill plan-tag', text: pl.tag }) : null,
    h('h2', { text: pl.name }), h('p', { class: 'price' }, pl.price, ' ', h('small', { text: 'a month' })),
    h('p', { class: 'muted', text: pl.blurb }),
    h('ul', { class: 'ticks' }, pl.items.map((t) => h('li', { text: t }))),
    current ? h('p', { class: 'label', text: 'Your plan' })
      : h('button', { type: 'button', class: pl.main ? 'primary' : '', onclick: () => startCheckout(pl.id) }, pl.cta));
}
function viewPlans(standalone) {
  if (state.confirming) {
    return h('div', { class: 'auth-card' }, clerk(false), h('h1', { text: 'Confirming your payment' }),
      h('p', { text: 'Stripe has your payment. Your plan switches on here in a few seconds.' }));
  }
  return h('div', { class: 'stack', style: 'width:100%;max-width:1180px' },
    h('div', { class: 'col', style: 'gap:6px' },
      standalone ? h('p', { class: 'hand', text: 'Ready when you are.' }) : null,
      h('h1', { text: 'Choose your plan' }),
      h('p', { class: 'muted', style: 'font-size:15px', text: 'Plans renew every month until you cancel, which you can do any time in Billing. Plan to keep at it, because a little every day is what works. Payment is handled by Stripe.' })),
    h('div', { class: 'plans' }, PLANS.map((pl) => planCard(pl, false))));
}

// ---------- the app frame: sidebar on desktop, top bar and tab bar on phones ----------
function navItems() {
  const items = [['today', 'Today', 'today'], ['prospects', 'Prospects', 'prospects'], ['tracker', 'Results', 'tracker'], ['setup', 'Setup', 'setup'], ['billing', 'Billing', 'billing']];
  if (state.profile?.is_admin) items.push(['admin', 'Admin', 'admin']);
  return items;
}
const waitingCount = () => state.prospects.filter((p) => p.status === 'Suggested').length;
function navLink([v, label, ic]) {
  const n = v === 'prospects' ? waitingCount() : v === 'today' ? todayQueue().filter((x) => !x.done).length : 0;
  return h('a', { href: '#' + v, 'aria-current': state.view === v ? 'page' : null, onclick: (e) => { e.preventDefault(); go(v); } },
    icon(ic), h('span', { text: label }), n ? h('span', { class: 'count', 'aria-label': v === 'today' ? n + ' to send today' : n + ' waiting for a look', text: String(n) }) : null);
}
function wsMenu() {
  const w = ws();
  const btn = h('button', { type: 'button', class: 'ws-btn', 'aria-haspopup': 'menu', 'aria-expanded': String(state.menu === 'ws'),
    onclick: (e) => { e.stopPropagation(); state.menu = state.menu === 'ws' ? null : 'ws'; render(); } },
    h('span', { class: 'ws-ico', text: initial(w ? w.name : '+') }),
    h('span', { class: 'ws-name', text: w ? w.name : 'No workspace yet' }), icon('chevron'));
  const box = h('div', { class: 'anchor grow' }, btn);
  if (state.menu === 'ws') {
    box.appendChild(h('div', { class: 'menu', role: 'menu', style: 'top:calc(100% + 6px);left:0;right:0' },
      h('p', { class: 'menu-head', text: 'Workspaces' }),
      state.workspaces.map((x) => h('button', { type: 'button', role: 'menuitemradio', 'aria-current': String(x.id === state.wsId),
        onclick: () => { state.menu = null; if (x.id !== state.wsId) switchWs(x.id); else render(); } }, x.name)),
      h('hr'),
      h('button', { type: 'button', role: 'menuitem', onclick: () => { state.menu = null; state.wsId = null; state.prospects = []; state.setup = null; go('setup'); } }, icon('plus'), 'New workspace')));
  }
  return box;
}
function userMenu(where) {
  const email = state.user?.email || '', p = state.profile || {};
  const plan = PLANS.find((x) => x.id === p.plan);
  const role = p.is_admin ? 'Admin' : plan && ['active', 'trialing', 'past_due'].includes(p.subscription_status || '') ? plan.name : p.comped ? 'Complimentary access' : '';
  const open = state.menu === 'user-' + where;
  const toggle = (e) => { e.stopPropagation(); state.menu = open ? null : 'user-' + where; render(); };
  const btn = where === 'side'
    ? h('button', { type: 'button', class: 'me', 'aria-haspopup': 'menu', 'aria-expanded': String(open), onclick: toggle },
      h('span', { class: 'avatar', text: initial(email) }), h('span', { class: 'col' }, h('b', { text: email }), role ? h('span', { class: 'faint', text: role }) : null))
    : h('button', { type: 'button', class: 'avatar-btn', 'aria-label': 'Account', 'aria-haspopup': 'menu', 'aria-expanded': String(open), onclick: toggle }, h('span', { class: 'avatar', text: initial(email) }));
  const box = h('div', { class: 'anchor' }, btn);
  if (open) {
    box.appendChild(h('div', { class: 'menu', role: 'menu', style: where === 'side' ? 'bottom:calc(100% + 6px);left:0;right:0' : 'top:calc(100% + 8px);right:0' },
      h('p', { class: 'menu-head', text: email }),
      h('button', { type: 'button', role: 'menuitem', onclick: () => go('billing') }, icon('billing'), 'Billing'),
      state.mail ? h('button', { type: 'button', role: 'menuitem', onclick: () => { go('billing'); $('mail')?.scrollIntoView({ block: 'center' }); } }, icon('mail'), 'Email reminders') : null,
      h('hr'),
      h('button', { type: 'button', role: 'menuitem', onclick: () => { state.menu = null; signOut(); } }, icon('logout'), 'Sign out')));
  }
  return box;
}
function viewShell() {
  const items = navItems();
  if (!items.some(([v]) => v === state.view)) state.view = homeView();
  const side = h('aside', { class: 'side', 'aria-label': 'Main' },
    brand(),
    wsMenu(),
    h('nav', { class: 'nav', 'aria-label': 'Sections' },
      items.filter(([v]) => !['billing', 'admin'].includes(v)).map(navLink),
      h('p', { class: 'nav-label', text: 'Account' }),
      items.filter(([v]) => ['billing', 'admin'].includes(v)).map(navLink)),
    h('div', { class: 'side-foot' }, userMenu('side')));
  const top = h('header', { class: 'topbar' }, brand(), wsMenu(), userMenu('top'));
  const tabs = h('nav', { class: 'tabbar nav', 'aria-label': 'Sections' }, items.filter(([v]) => v !== 'billing').map(navLink));
  const main = h('main', { class: 'content' + (state.view === 'today' && ws() && !state.loadingWs ? ' full' : ''), id: 'main' }, viewPage());
  return h('div', { class: 'shell' }, side, h('div', { class: 'frame' }, top, main), tabs, overlays());
}
function viewPage() {
  const w = ws();
  if (state.loadingWs) return h('div', { class: 'stack' }, h('div', { class: 'skeleton', style: 'height:32px;width:40%' }), h('div', { class: 'skeleton', style: 'height:180px' }));
  if (state.view === 'billing') return viewBilling();
  if (state.view === 'admin') return viewAdmin();
  if (!w) return viewWelcome();
  if (state.view === 'today') return viewToday(w);
  if (state.view === 'prospects') return viewProspects(w);
  if (state.view === 'tracker') return viewTracker();
  return viewSetup(w);
}
function overlays() {
  const box = h('div', {});
  const w = ws();
  if (state.view === 'prospects' && w) {
    const p = state.open && state.prospects.find((x) => x.id === state.open);
    if (p) box.append(h('div', { class: 'scrim', onclick: closeOverlay }), prospectDrawer(p, assetOf(w) || ASSETS[0]));
    if (state.sheet === 'add') box.append(h('div', { class: 'scrim', onclick: closeOverlay }), addDialog(w));
  }
  return box;
}
function closeOverlay() { state.open = null; state.sheet = null; state.confirm = null; state.picks = null; render(); }
document.addEventListener('click', (e) => { if (state.menu && !e.target.closest('.anchor')) { state.menu = null; render(); } });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || state.busy) return;
  if (state.menu) { state.menu = null; render(); return; }
  if (state.sheet || state.open) closeOverlay();
});

function viewWelcome() {
  const first = !state.workspaces.length;
  return h('div', { class: 'wizard-wrap' }, stageTabs(null, 'start'), viewSetupStart(null),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'quiet', onclick: () => createWs('', true) }, 'Look around with example data'),
      first ? null : h('button', { type: 'button', class: 'quiet', onclick: () => switchWs(state.workspaces[0].id) }, 'Cancel')));
}

// ---------- setup: your company, your idea, your prospects, then a summary ----------
const NEEDED = ['agency', 'sender', 'sells', 'ideal'];
const FREE_MAIL = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|pm|gmx|zoho|fastmail|hey)\./i;
const workDomain = () => { const d = str(state.user?.email).split('@')[1] || ''; return d && !FREE_MAIL.test(d) ? d : ''; };
function firstSetupStep(w) {
  const i = w.intake || {};
  if (i._done) return null;
  if (assetOf(w)) return 'people';
  if (w.brief && !i._checked) return 'brief';
  if (NEEDED.every((k) => str(i[k]).trim())) return 'ideas';
  if (w.brief) return 'brief';
  if (!FIELDS.some((f) => str(i[f.k]).trim())) return 'start';
  return STEPS.findIndex((st) => st.need.some((k) => !str(i[k]).trim()));
}
function goStep(step, extra) {
  state.setup = { ...state.setup, step, nudge: null, suggest: null, focus: true, ...(extra || {}) };
  state.toasts = [];
  render();
  window.scrollTo(0, 0);
}
// Instant coaching on the answers that matter most. Shown once per answer:
// pressing Next again with the same answer moves on.
function nudgeFor(k, v) {
  const t = str(v).trim();
  if (!t) return null;
  if (k === 'sells') {
    if (t.length < 25) return 'Add a little more: the one offer you lead with, and what it costs.';
    if ((t.match(/,|;|\band\b/g) || []).length >= 4) return "That's a few offers. Which one would you sell all day? Lead with that one.";
    if (!/[$\u20ac\u00a3\u00a5]|\b\d[\d,.]*\s*(k|usd|dollars?|eur|euros?|gbp|pounds?)\b|\b(per|a|each)\s+(month|project|year|hour|engagement)\b|retainer|\/\s?(mo|month|hr|hour|yr)\b/i.test(t)) return "What does it cost? A real price, even a starting price, helps the weekly search find companies that can afford you.";
  }
  if (k === 'ideal') {
    if (t.length < 30) return 'Be a bit more specific: industry, company size, location, and the role you sell to.';
    if (!/\d|small|mid|large|enterprise|staff|employees|people|revenue|founder|owner|head|director|vp|chief|c[emt]o\b/i.test(t)) return 'Roughly how big are they, and who do you sell to? Size and role make the weekly search much sharper.';
  }
  if (k === 'notice' && t.length < 25) return 'What exactly do you spot? Use the words you would say out loud on a call.';
  return null;
}
function modeSwitch(w) {
  const guided = w.mode === 'guided';
  return h('div', { class: 'row' },
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Mode' },
      h('button', { type: 'button', 'aria-pressed': String(!guided), onclick: () => { saveWs(w, { mode: 'self' }); render(); } }, 'On my own'),
      h('button', { type: 'button', 'aria-pressed': String(guided), onclick: () => { saveWs(w, { mode: 'guided' }); render(); } }, 'With a coach')),
    h('span', { class: 'muted', text: guided ? 'Coach prompts show under each question.' : 'Running this on a call? Switch to coach prompts.' }));
}
// The three stages, drawn as file tabs. Finished ones can be reopened.
function stageTabs(w, step) {
  const at = step === 'ideas' ? 1 : step === 'people' ? 2 : 0;
  const i = w?.intake || {}, ready = NEEDED.every((k) => str(i[k]).trim());
  const open = [w ? (w.brief || ready ? 'brief' : null) : null, ready ? 'ideas' : null, assetOf(w) ? 'people' : null];
  const done = [ready && at > 0, !!assetOf(w) && at > 1, false];
  return h('ol', { class: 'stages', 'aria-label': 'Setup stages' }, [['Your company', 'Company'], ['Your idea', 'Idea'], ['Your prospects', 'Prospects']].map(([label, short], n) => {
    const inner = [h('span', { class: 'n', 'aria-hidden': 'true', text: done[n] ? '' : String(n + 1) }), h('span', { class: 'long', text: label }), h('span', { class: 'short', 'aria-hidden': 'true', text: short })];
    return h('li', { class: (n === at ? 'now' : '') + (done[n] ? ' done' : ''), 'aria-current': n === at ? 'step' : null },
      n !== at && open[n] ? h('button', { type: 'button', 'aria-label': label, onclick: () => goStep(open[n], { returnTo: null }) }, inner) : h('span', { class: 'tab' }, inner));
  }));
}
function viewSetup(w) {
  if (!w.intake) w.intake = {};
  if (!state.setup || state.setup.ws !== w.id) state.setup = { ws: w.id, step: firstSetupStep(w), nudge: null, nudged: {}, focus: true };
  const st = state.setup;
  if (st.step === null) return viewSetupSummary(w);
  const editing = st.returnTo === 'summary';
  const frame = h('div', { class: 'wizard-wrap' });
  if (w.intake._done) frame.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet small', onclick: () => goStep(null, { returnTo: null }) }, 'Back to your setup')));
  const body = st.step === 'start' ? viewSetupStart(w) : st.step === 'brief' ? viewSetupBrief(w) : st.step === 'ideas' ? viewSetupIdeas(w)
    : st.step === 'people' ? viewSetupPeople(w) : viewSetupQuestion(w, st.step);
  if (!editing) frame.appendChild(stageTabs(w, st.step));
  frame.appendChild(body);
  if (st.step === 'brief' || typeof st.step === 'number') frame.appendChild(modeSwitch(w));
  if (st.focus) {
    st.focus = false;
    // Only where typing is the next thing to do, so phones don't pop the keyboard over a page to read.
    if (st.step === 'start' || typeof st.step === 'number') setTimeout(() => { const el = document.querySelector('#main .wizard input, #main .wizard textarea'); if (el) el.focus(); }, 0);
  }
  return frame;
}
function viewSetupStart(w) {
  const i = w?.intake || {}, again = !!w?.brief || !!w?.intake?._done;
  const url = h('input', { type: 'url', id: 'site-url', value: str(i.website) || (state.workspaces.length > (w ? 1 : 0) ? '' : workDomain()), placeholder: 'youragency.com', autocomplete: 'url' });
  const notes = h('textarea', { id: 'brain-dump', class: 'big', value: str(i.brainDump),
    placeholder: "Your best clients, what you charge, results you're proud of, who you'd rather not work with. Messy is fine." });
  const start = async () => {
    const v = url.value.trim(), n = notes.value.trim();
    if (v && !domainOf(v)) { url.focus(); setNotice('That website address does not look right. Try something like youragency.com.', 'error'); return; }
    if (!v && n.length < 20) { url.focus(); setNotice('Add your website, or a few sentences about your agency.', 'error'); return; }
    const target = w || await createWs(domainOf(v) || 'New workspace');
    if (!target) return;
    if (!w) await saveWs(target, { intake: { ...target.intake, website: v, brainDump: n.slice(0, 8000) } });
    const done = await researchCompany(target, v, n);
    if (!done) { if (!w) render(); return; }
    goStep('brief', { returnTo: null });
    if (typeof done === 'string') setNotice(done, 'info');
  };
  const typeIt = async () => {
    const v = url.value.trim(), n = notes.value.trim(), target = w || await createWs(domainOf(v) || 'New workspace');
    if (!target) return;
    if (v || n) saveWs(target, { intake: { ...target.intake, ...(domainOf(v) ? { website: v } : {}), ...(n ? { brainDump: n.slice(0, 8000) } : {}) } });
    goStep(0, { ws: target.id, nudged: {} });
  };
  url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); start(); } });
  return h('div', { class: 'sheet wizard' },
    h('h1', { class: 'wiz', text: again ? 'Research your company again' : "What's your website?" }),
    h('p', { text: again ? 'We read your site again and update anything you have not edited yourself.'
      : "That's all we need to start. We read your site, look you up, and come back with what you sell, who you're best for and what you can prove." }),
    field('site-url', 'Your website', url),
    h('details', { open: !!str(i.brainDump).trim() }, h('summary', { text: 'Tell us something your website doesn\'t say' }),
      h('label', { for: 'brain-dump', class: 'sr', text: 'Anything your website does not say' }), notes,
      h('p', { class: 'muted', style: 'margin-top:6px', text: 'Tap the microphone on your phone keyboard and talk if that is easier.' })),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary', onclick: start }, 'Research my company'),
      again ? h('button', { type: 'button', onclick: () => goStep(w.intake._done ? null : 'brief', { returnTo: null }) }, 'Cancel')
        : h('button', { type: 'button', class: 'quiet', onclick: typeIt }, "I'll type it in myself")));
}
const hostList = (urls) => [...new Set(urls.map(domainOf).filter(Boolean))];
// One editable answer: label, "drafted" badge, Improve with AI, and any question we have about it.
function answerField(w, k, opts = {}) {
  const f = FIELD[k], i = w.intake, st = state.setup, id = 'f-' + k, drafted = !!i._drafted?.[k];
  const c = f.line ? h('input', { type: 'text', id, value: str(i[k]), placeholder: f.ph || '' })
    : h('textarea', { id, class: f.big ? 'big' : '', value: str(i[k]), placeholder: f.ph || '' });
  c.addEventListener('input', () => {
    i[k] = c.value;
    if (i._drafted?.[k]) { i._drafted = { ...i._drafted }; delete i._drafted[k]; $('drafted-' + k)?.remove(); }
    const ai = $('ai-' + k); if (ai) ai.textContent = c.value.trim() ? 'Improve with AI' : 'Suggest an answer';
  });
  c.addEventListener('change', () => saveWs(w, { intake: { ...i } }));
  const gap = drafted || !str(i[k]).trim() ? (w.brief?.gaps || []).find((g) => g.field === k) : null;
  const sg = st.suggest && st.suggest.k === k ? st.suggest : null;
  return h('div', { class: 'col answer-field' },
    h('div', { class: 'row between' }, h('label', { for: id, text: opts.label || f.label }),
      POLISH.includes(k) ? h('button', { type: 'button', class: 'ai small', id: 'ai-' + k, onclick: () => improveAnswer(w, k) }, str(i[k]).trim() ? 'Improve with AI' : 'Suggest an answer')
        : drafted ? h('span', { class: 'badge', id: 'drafted-' + k, text: 'We found this' }) : null),
    gap ? h('p', { class: 'ask', text: gap.question }) : null,
    c,
    sg ? suggestionCard(w, k, sg) : null,
    st.nudge?.k === k ? h('div', { class: 'nudge', role: 'status' }, h('b', { text: 'Quick thought: ' }), st.nudge.msg) : null,
    w.mode === 'guided' && f.coach ? h('div', { class: 'coach' }, h('b', { text: 'Coach: ' }), f.coach) : null);
}
function viewSetupBrief(w) {
  const i = w.intake, b = w.brief || {}, st = state.setup;
  const types = b.customerTypes || [], proof = b.proof || [], pages = b.pages || [], facts = b.facts || {};
  const main = ['agency', 'sender', 'sells', 'ideal'];
  (b.gaps || []).forEach((g) => { if (FIELD[g.field] && !main.includes(g.field)) main.push(g.field); });
  const more = ['notFit', 'notice', 'giveaway', 'proof', 'voice'].filter((k) => !main.includes(k));
  const outside = hostList(proof.map((x) => x.source)).filter((d) => d !== domainOf(i.website));
  const from = [pages.length ? 'Read ' + pages.length + (pages.length === 1 ? ' page' : ' pages') + ' of your site' : '', outside.length ? 'found you on ' + outside.slice(0, 3).join(', ') : ''].filter(Boolean).join(' and ');
  const pickType = (t) => {
    const ours = i._drafted?.ideal || types.some((x) => x.ideal === i.ideal) || !str(i.ideal).trim();
    i.focus = t.name;
    if (t.ideal && ours) i.ideal = t.ideal;
    saveWs(w, { intake: { ...i } }); render();
  };
  const next = () => {
    const empty = main.find((k) => NEEDED.includes(k) && !str(i[k]).trim());
    if (empty) { st.nudge = { k: empty, msg: k2msg(empty) }; render(); $('f-' + empty)?.focus(); return; }
    for (const k of ['sells', 'ideal']) {
      const msg = nudgeFor(k, i[k]);
      if (msg && st.nudged[k] !== str(i[k]).trim()) { st.nudged[k] = str(i[k]).trim(); st.nudge = { k, msg }; render(); $('f-' + k)?.focus(); return; }
    }
    saveWs(w, { intake: { ...i, _drafted: {}, _checked: true } });
    goStep('ideas');
  };
  const k2msg = (k) => (k === 'sender' ? 'Who signs these emails? A first name is enough.' : 'Add a line here, even a rough one.');
  const box = h('div', { class: 'sheet wizard' },
    h('h1', { class: 'wiz', text: w.brief ? "Here's what we learned" : 'Your company' }),
    b.summary ? h('p', { class: 'lead', text: b.summary }) : null,
    from || facts.size || facts.location ? h('p', { class: 'muted', text: [from ? from + '.' : '', [facts.location, facts.size ? facts.size + ' people' : ''].filter(Boolean).join(', ').replace(/.$/, '$&.')].filter(Boolean).join(' ') }) : null);
  if (types.length > 1) {
    box.appendChild(h('div', { class: 'col' }, h('h2', { id: 'types-h', text: 'Who do you want more of?' }),
      h('div', { class: 'types', role: 'radiogroup', 'aria-labelledby': 'types-h' }, types.map((t) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(i.focus === t.name), onclick: () => pickType(t) },
        h('b', { text: t.name }), t.problem ? h('span', { text: t.problem }) : null)))));
  }
  box.appendChild(h('div', { class: 'grid2' }, answerField(w, 'agency'), answerField(w, 'sender', { label: 'Your first name' })));
  const picked = types.find((t) => t.name === i.focus);
  main.slice(2).forEach((k) => {
    const row = answerField(w, k);
    // Their own words stay put, but a sharper version is one press away.
    if (k === 'ideal' && picked?.ideal && picked.ideal !== str(i.ideal).trim()) row.appendChild(h('div', { class: 'swap' }, h('p', {}, h('b', { text: 'We would say: ' }), picked.ideal),
      h('button', { type: 'button', class: 'small', onclick: () => { i.ideal = picked.ideal; st.nudge = null; saveWs(w, { intake: { ...i } }); render(); } }, 'Use this')));
    box.appendChild(row);
  });
  if (proof.length) box.appendChild(h('div', { class: 'col' }, h('h2', { text: 'Proof we found' }),
    h('p', { class: 'muted', text: 'Remove anything out of date. We only use what you keep.' }),
    h('ul', { class: 'proofs' }, proof.map((x, n) => h('li', {}, h('span', {}, x.claim + ' ', h('a', { href: x.source, target: '_blank', rel: 'noopener noreferrer', text: domainOf(x.source) })),
      h('button', { type: 'button', class: 'quiet icon-only', 'aria-label': 'Remove: ' + x.claim, onclick: () => {
        const left = proof.filter((_, m) => m !== n);
        if (str(i.proof) === proofText(proof)) i.proof = proofText(left);
        saveWs(w, { brief: { ...b, proof: left }, intake: { ...i } }); render();
      } }, icon('close')))))));
  box.appendChild(h('details', { class: 'more', open: more.includes(st.suggest?.k) || more.includes(st.nudge?.k) || st.moreOpen, ontoggle: (e) => { st.moreOpen = e.target.open; } },
    h('summary', { text: 'Sharpen it further (optional)' }), h('div', { class: 'stack' }, more.map((k) => answerField(w, k)))));
  box.appendChild(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'primary', onclick: next }, playsOf(w).length ? 'Save and see my ideas' : 'Looks right, show me ideas'),
    h('button', { type: 'button', class: 'quiet', onclick: () => goStep('start', { returnTo: null }) }, w.brief ? 'Research again' : 'Research my website')));
  return box;
}
function playCard(w, x, best) {
  const lead = w.asset?.id === 'play' && w.asset.name === x.name;
  const choose = async () => {
    await saveWs(w, { asset: { id: 'play', ...x } });
    if (w.intake._done) { goStep(null, { returnTo: null }); setNotice('You now lead with "' + x.name + '". New outreach uses it from here.', 'success'); } else goStep('people');
  };
  return h('article', { class: 'play' + (best ? ' best' : '') },
    best ? h('p', { class: 'hand', text: "We'd start with this one." }) : null,
    h('h2', { text: x.name }), h('p', { text: x.deliverable }),
    h('dl', {}, x.why ? [h('dt', { text: "Why they'd want it" }), h('dd', { text: x.why })] : null,
      x.conversation ? [h('dt', { text: 'The conversation it starts' }), h('dd', { text: x.conversation })] : null),
    h('details', {}, h('summary', { text: 'See how it works' }), h('div', { class: 'col', style: 'gap:10px' },
      x.lookFor?.length ? h('div', { class: 'col' }, h('b', { text: 'What we look for in each prospect' }), h('ul', { class: 'plain' }, x.lookFor.map((t) => h('li', { text: t })))) : null,
      x.sample ? h('div', { class: 'col' }, h('b', { text: 'How the first email could open' }), h('p', { class: 'sample', text: x.sample })) : null,
      x.question ? h('p', {}, h('b', { text: 'It ends by asking: ' }), x.question) : null)),
    h('div', { class: 'row' }, h('button', { type: 'button', class: best ? 'primary' : '', onclick: choose }, lead ? 'Keep leading with this' : 'Lead with this')));
}
function viewSetupIdeas(w) {
  const all = playsOf(w), i = w.intake;
  if (!all.length && state.autoPlays !== w.id) { state.autoPlays = w.id; setTimeout(() => inventPlays(w), 0); }
  const steer = h('textarea', { id: 'steer', placeholder: 'For example: make it about their hiring, or I want to send a teardown of their pricing page.' });
  const box = h('div', { class: 'sheet wizard' },
    h('h1', { class: 'wiz', text: all.length ? 'What will you send them first?' : 'Your idea' }),
    h('p', { text: 'Pick something useful to make for each prospect, before you ask for anything. We make a custom version for every one of them.' }),
    i.focus ? h('p', { class: 'muted' }, 'Built for ', h('b', { text: i.focus }), '. ', h('button', { type: 'button', class: 'linkish', onclick: () => goStep('brief') }, 'Change')) : null);
  if (!all.length) { box.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => inventPlays(w) }, 'Come up with ideas'), h('button', { type: 'button', onclick: () => goStep('brief') }, 'Back'))); return box; }
  box.appendChild(h('div', { class: 'plays' }, all.slice(0, 3).map((x, n) => playCard(w, x, n === 0))));
  if (all.length > 3) box.appendChild(h('details', {}, h('summary', { text: 'Earlier ideas (' + (all.length - 3) + ')' }), h('div', { class: 'plays' }, all.slice(3).map((x) => playCard(w, x, false)))));
  box.appendChild(h('div', { class: 'block soft' }, field('steer', 'Not quite? Point us in a direction, or describe your own idea', steer),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'ai', onclick: () => inventPlays(w, steer.value.trim()) }, 'Give me three more'))));
  return box;
}
function viewSetupPeople(w) {
  const i = w.intake, a = assetOf(w), leads = hasLeads();
  const done = () => { saveWs(w, { intake: { ...w.intake, _done: true, _checked: true } }); state.setup = { ...state.setup, step: null, returnTo: null }; };
  const own = (mode) => { done(); go('prospects'); openAdd(mode); };
  return h('div', { class: 'sheet wizard' },
    h('h1', { class: 'wiz', text: leads ? "Now let's find the right people" : 'Now bring the people you know' }),
    h('p', { text: !leads ? 'Past clients, old proposals, people who went quiet, people you met once and liked. Start there. They already know your name, and we write to each one that way.'
      : state.people ? 'We search for real decision makers who match, look for a checked work email and their LinkedIn, and rank them by fit. You choose who to write to.'
      : 'We search for companies who match and rank them by fit. You choose who to write to.' }),
    h('dl', { class: 'plan-lines' },
      h('dt', { text: leads ? 'Looking for' : 'Your best fit' }), h('dd', {}, h('span', { text: str(i.ideal) }), h('button', { type: 'button', class: 'linkish', onclick: () => goStep('brief') }, 'Change')),
      h('dt', { text: 'Leading with' }), h('dd', {}, h('b', { text: a?.name || '' }), h('button', { type: 'button', class: 'linkish', onclick: () => goStep('ideas') }, 'Change'))),
    h('div', { class: 'row' },
      leads ? [h('button', { type: 'button', class: 'primary', onclick: async () => { done(); go('prospects'); await findBestFits(); } }, 'Find my first prospects'),
        h('button', { type: 'button', onclick: () => own('csv') }, 'Bring people I know')]
        : [h('button', { type: 'button', class: 'primary', onclick: () => own('csv') }, 'Bring my list'),
          h('button', { type: 'button', onclick: () => own('one') }, 'Add one person')]));
}
const POLISH = ['sells', 'ideal', 'notFit', 'notice', 'giveaway', 'proof'];
async function improveAnswer(w, k) {
  const i = w.intake, st = state.setup;
  saveWs(w, { intake: { ...i } });
  const { voice, _drafted, ...context } = i; // keep the request small
  const r = await ask(str(i[k]).trim() ? 'Improving your answer.' : 'Suggesting an answer.', 'polish', { field: k, draft: str(i[k]), intake: context });
  if (!r) return;
  st.suggest = { k, ...r }; st.nudge = null;
  render();
}
function suggestionCard(w, k, sg) {
  const i = w.intake, st = state.setup;
  const use = () => {
    i[k] = sg.answer;
    if (i._drafted?.[k]) { i._drafted = { ...i._drafted }; delete i._drafted[k]; }
    st.suggest = null;
    st.nudged[k] = str(sg.answer).trim(); // no second nudge on an answer we just wrote together
    st.nudge = sg.missing ? { k, msg: sg.missing + ' Add it above if you can.' } : null;
    saveWs(w, { intake: { ...i } });
    render();
  };
  return h('div', { class: 'suggest', role: 'status', 'aria-live': 'polite' },
    sg.answer ? h('p', { class: 'label', text: 'Suggested answer' }) : null,
    sg.answer ? h('p', { class: 'suggest-text', text: sg.answer }) : null,
    sg.answer && sg.note ? h('p', { class: 'muted', text: sg.note }) : null,
    sg.missing ? h('div', { class: 'nudge' }, h('b', { text: 'One question: ' }), sg.missing,
      sg.answer ? '' : ' Answer it in your own words above, then press the button again.') : null,
    h('div', { class: 'row' },
      sg.answer ? h('button', { type: 'button', class: 'primary', onclick: use }, 'Use this') : null,
      h('button', { type: 'button', class: 'quiet', onclick: () => { st.suggest = null; render(); } }, sg.answer ? 'Keep mine' : 'Close')));
}
function viewSetupQuestion(w, n) {
  const step = STEPS[n], i = w.intake, st = state.setup, guided = w.mode === 'guided';
  const drafted = i._drafted || {};
  const improve = (k) => improveAnswer(w, k);
  const box = h('div', { class: 'sheet wizard' },
    st.returnTo ? null : h('p', { class: 'label', text: 'Question ' + (n + 1) + ' of ' + STEPS.length }),
    h('h1', { class: 'wiz', text: step.title }),
    h('p', { class: 'muted', text: step.why }));
  const next = () => {
    // Moving on counts as checking a drafted answer.
    if (i._drafted && step.keys.some((k) => i._drafted[k])) { i._drafted = { ...i._drafted }; step.keys.forEach((k) => delete i._drafted[k]); }
    saveWs(w, { intake: { ...i } });
    for (const k of step.keys) {
      const msg = nudgeFor(k, i[k]);
      if (msg && st.nudged[k] !== str(i[k]).trim()) {
        st.nudged[k] = str(i[k]).trim(); st.nudge = { k, msg }; render(); return;
      }
    }
    const empty = step.need.find((k) => !str(i[k]).trim());
    if (empty) { st.nudge = { k: empty, msg: 'Add an answer, even a rough one. You can change it any time.' }; render(); return; }
    if (st.returnTo) goStep(null, { returnTo: null });
    else { if (n + 1 >= STEPS.length) saveWs(w, { intake: { ...i, _checked: true } }); goStep(n + 1 < STEPS.length ? n + 1 : 'ideas'); }
  };
  step.keys.forEach((k) => {
    const f = FIELD[k], id = 'f-' + k;
    const c = f.line ? h('input', { type: 'text', id, value: str(i[k]), placeholder: f.ph || '' })
      : h('textarea', { id, class: f.big ? 'big' : '', value: str(i[k]), placeholder: POLISH.includes(k) ? 'Rough notes are fine. Type or talk, then press Improve with AI.' : (f.ph || '') });
    c.addEventListener('input', () => {
      i[k] = c.value;
      const ai = $('ai-' + k); if (ai) ai.textContent = c.value.trim() ? 'Improve with AI' : 'Suggest an answer';
      if (drafted[k]) { delete drafted[k]; i._drafted = { ...drafted }; const b = $('drafted-' + k); if (b) b.remove(); }
    });
    c.addEventListener('change', () => saveWs(w, { intake: { ...i } }));
    if (f.line) c.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i[k] = c.value; next(); } });
    const label = step.keys.length > 1 ? f.label : (step.need.includes(k) ? 'Your answer' : 'Your answer (optional)');
    box.appendChild(h('div', { class: 'col' },
      h('label', { for: id, text: label }),
      drafted[k] ? h('p', { class: 'badge', id: 'drafted-' + k, text: 'Drafted for you. Make it yours.' }) : null,
      c));
    if (POLISH.includes(k)) {
      const has = !!str(i[k]).trim(), sg = st.suggest && st.suggest.k === k ? st.suggest : null;
      box.appendChild(h('div', { class: 'row' },
        h('button', { type: 'button', class: 'ai', id: 'ai-' + k, onclick: () => improve(k) }, has ? 'Improve with AI' : 'Suggest an answer'),
        h('span', { class: 'muted', text: has ? 'Rough notes are fine. It tidies them up and keeps your facts.' : "Drafts one from what you've told us so far." })));
      if (sg) box.appendChild(suggestionCard(w, k, sg));
    }
    if (st.nudge && st.nudge.k === k) box.appendChild(h('div', { class: 'nudge', role: 'status' }, h('b', { text: 'Quick thought: ' }), st.nudge.msg));
    if (guided && f.coach) box.appendChild(h('div', { class: 'coach' }, h('b', { text: 'Coach: ' }), f.coach));
  });
  if (step.example) box.appendChild(h('p', { class: 'muted' }, h('b', { text: 'Example: ' }), step.example));
  const last = n === STEPS.length - 1, editing = !!st.returnTo;
  box.appendChild(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'primary', onclick: next }, editing ? 'Save' : last ? 'Show me ideas' : 'Next'),
    editing ? h('button', { type: 'button', onclick: () => goStep(null, { returnTo: null }) }, 'Cancel')
      : h('button', { type: 'button', onclick: () => goStep(n === 0 ? 'start' : n - 1) }, 'Back'),
    !editing && !step.need.length ? h('button', { type: 'button', class: 'quiet', onclick: () => goStep(last ? 'ideas' : n + 1) }, 'Skip for now') : null));
  return box;
}
const stepOf = (k) => STEPS.findIndex((s) => s.keys.includes(k));
function viewSetupSummary(w) {
  const i = w.intake, guided = w.mode === 'guided';
  const out = h('div', { class: 'stack' });
  out.appendChild(pageHead('Setup', 'What we know about you, and what you lead with. Everything we write comes from here.'));
  out.appendChild(modeSwitch(w));

  if (!w.brief) out.appendChild(h('div', { class: 'sheet start-here' }, h('p', { class: 'hand', text: 'New. Start here.' }),
    h('h2', { text: 'Let us research your company' }),
    h('p', { text: 'We read your site, look you up, and come up with ideas made for your best type of customer. It takes a minute or so, and nothing you wrote gets changed.' }),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => goStep('start', { returnTo: null }) }, 'Research my company'))));
  const rows = h('div', { class: 'answers' });
  const line = (label, value, onEdit) => rows.appendChild(h('div', { class: 'answer' },
    h('div', { class: 'col', style: 'gap:2px' }, h('b', { text: label }), value ? h('span', { text: value }) : h('span', { class: 'muted', text: 'Not answered yet' })),
    h('button', { type: 'button', class: 'small', onclick: onEdit, 'aria-label': 'Edit ' + label }, 'Edit')));
  FIELDS.forEach((f) => line(f.label, f.k === 'voice' && str(i.voice).trim() ? 'Added (' + str(i.voice).trim().split(/\s+/).length + ' words)' : str(i[f.k]).trim(),
    () => goStep(stepOf(f.k), { returnTo: 'summary' })));
  const a = assetOf(w);
  out.appendChild(h('div', { class: 'sheet' }, h('div', { class: 'row between' }, h('h2', { text: 'Your idea' }),
    h('button', { type: 'button', class: 'small', onclick: () => goStep('ideas', { returnTo: null }) }, a ? (playsOf(w).length ? 'See other ideas' : 'Get custom ideas') : 'Choose an idea')),
    a ? h('div', { class: 'col', style: 'gap:10px' }, h('h3', { style: 'font-size:17px', text: a.name }), h('p', { text: a.deliverable }),
      a.why ? h('p', { class: 'muted', text: a.why }) : null,
      a.lookFor?.length ? h('details', {}, h('summary', { text: 'What we look for in each prospect' }), h('ul', { class: 'plain' }, a.lookFor.map((t) => h('li', { text: t })))) : null)
      : h('p', { class: 'muted', text: 'You have not picked what to lead with yet. Every message is built around it.' })));
  out.appendChild(h('div', { class: 'sheet' }, h('div', { class: 'row between' }, h('h2', { text: 'Your company' }),
    h('div', { class: 'row', style: 'gap:8px' }, w.brief ? h('button', { type: 'button', class: 'small', onclick: () => goStep('brief', { returnTo: null }) }, 'Edit all at once') : null,
      h('button', { type: 'button', class: 'small', onclick: () => goStep('start', { returnTo: null }) }, w.brief ? 'Research again' : 'Research my website'))),
    w.brief?.summary ? h('p', { text: w.brief.summary }) : null,
    i.focus ? h('p', { class: 'muted' }, 'Going after ', h('b', { text: i.focus }), '.') : null, rows));

  if (guided) {
    const cl = w.checklist || {};
    const notes = h('textarea', { id: 'coach-notes', value: str(w.coach_notes), placeholder: 'What you heard on the call, in their words.' });
    notes.addEventListener('input', () => { w.coach_notes = notes.value; });
    notes.addEventListener('change', () => saveWs(w, { coach_notes: notes.value }));
    const onb = h('div', { class: 'sheet' }, h('h2', { text: 'Onboarding' }),
      h('div', { class: 'col' }, CHECKLIST.map((c, n) => h('label', { class: 'check' },
        h('input', { type: 'checkbox', id: 'chk-' + n, checked: !!cl[n], onchange: (e) => saveWs(w, { checklist: { ...cl, [n]: e.target.checked } }) }), c))),
      field('coach-notes', 'Coach notes', notes),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: writeRecap }, w.recap ? 'Rewrite the kickoff recap' : 'Write the kickoff recap')));
    if (w.recap) {
      const rc = h('textarea', { id: 'recap', class: 'big', value: w.recap, 'aria-label': 'Kickoff recap email' });
      rc.addEventListener('change', () => saveWs(w, { recap: rc.value }));
      onb.appendChild(rc);
      onb.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', onclick: (e) => copyText(rc.value, e.target) }, 'Copy recap')));
    }
    out.appendChild(onb);
  }

  const del = h('div', { class: 'sheet' }, h('h2', { text: 'Workspace settings' }));
  const nm = h('input', { type: 'text', id: 'ws-name', value: w.name, maxlength: '120' });
  nm.addEventListener('change', () => { if (nm.value.trim()) { saveWs(w, { name: nm.value.trim() }); render(); } });
  del.appendChild(field('ws-name', 'Workspace name', nm));
  if (state.confirm === 'ws') del.appendChild(h('div', { class: 'row' },
    h('span', { text: 'Delete this workspace and its ' + state.prospects.length + ' prospects? This cannot be undone.' }),
    h('button', { type: 'button', class: 'danger', onclick: () => deleteWs(w) }, 'Yes, delete'),
    h('button', { type: 'button', onclick: () => { state.confirm = null; render(); } }, 'Keep it')));
  else del.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet danger', onclick: () => { state.confirm = 'ws'; render(); } }, 'Delete workspace')));
  out.appendChild(del);
  return out;
}

const chip = (status, label) => h('span', { class: 'chip s-' + str(status).replace(/\s+/g, ''), text: label || status });
const addedThisWeek = () => { const cut = Date.now() - 7 * 864e5; return state.prospects.filter((p) => inPipeline(p) && Date.parse(p.created_at) >= cut).length; };
const suggestedThisWeek = () => { const cut = Date.now() - 7 * 864e5; return state.prospects.filter((p) => p.source === 'suggested' && Date.parse(p.created_at) >= cut).length; };
// ---------- the outreach sequence ----------
const TOUCH = {
  email: { icon: 'mail', names: ['First email', 'Follow-up email', 'Closing email'] },
  linkedin_note: { icon: 'linkedin', names: ['LinkedIn connection note'] },
  linkedin_dm: { icon: 'linkedin', names: ['LinkedIn message', 'Second LinkedIn message'] },
  call: { icon: 'phone', names: ['Call opener'] },
};
// Every touch in order. Prospects drafted before sequences existed have three emails.
const sequenceOf = (p) => (p.sequence?.length ? p.sequence : (p.emails || []).map((e, n) => ({ channel: 'email', day: [0, 3, 10][n] ?? 10, subject: e.subject, body: e.body })));
const touchName = (seq, n) => { const t = TOUCH[seq[n].channel] || TOUCH.email; const nth = seq.slice(0, n).filter((x) => x.channel === seq[n].channel).length; return t.names[nth] || t.names[t.names.length - 1]; };
// Dates count from the first touch that was really sent.
// Spacing runs from the last message that actually went out, so a missed week pushes the rest back
// instead of stacking three messages on one day.
function dueDate(seq, n) {
  const last = seq.filter((t) => t.sentAt).sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))[0], next = seq.findIndex((t) => !t.sentAt);
  if (!last || next < 0) return null;
  const due = Date.parse(last.sentAt) + Math.max(0, seq[next].day - last.day) * 864e5;
  return new Date(n === next ? due : Math.max(due, Date.now()) + (seq[n].day - seq[next].day) * 864e5);
}
const FINISHED = ['Replied', 'Call booked', 'Not a fit'];
function nextTouch(p) {
  const seq = sequenceOf(p); if (!seq.length || FINISHED.includes(p.status)) return null;
  const n = seq.findIndex((t) => !t.sentAt), due = n >= 0 ? dueDate(seq, n) : null;
  if (!due) return null;
  const end = new Date(); end.setHours(23, 59, 59, 999);
  return { n, due, now: due <= end, name: touchName(seq, n) };
}
const dueNow = (p) => !!nextTouch(p)?.now;
const inPipeline = (p) => p.status !== 'Suggested' && !(p.source === 'suggested' && p.status === 'Not a fit' && !p.finding);
const gmailLink = (to, subject, body) => 'https://mail.google.com/mail/?view=cm&fs=1' +
  (isEmail(to) ? '&to=' + encodeURIComponent(str(to).trim()) : '') + '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

// ---------- CSV import ----------
function parseCsv(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : (firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',');
  const rows = []; let row = [], cell = '', quoted = false;
  for (let n = 0; n < text.length; n++) {
    const c = text[n];
    if (quoted) {
      if (c === '"') { if (text[n + 1] === '"') { cell += '"'; n++; } else quoted = false; } else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[n + 1] === '\n') n++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
// Reads a CRM's own words for how you know someone.
const readKnows = (v) => { const t = str(v).toLowerCase();
  return !t ? '' : /past|former|old client|previous|churn|lapsed/.test(t) ? 'past_client' : /propos|quote|estimate/.test(t) ? 'proposal' : /partner|referr|friend/.test(t) ? 'partner'
    : /\bmet\b|event|conference|network/.test(t) ? 'met' : /talked|spoke|went quiet|stalled/.test(t) ? 'talked' : /client|customer/.test(t) ? 'client' : ''; };
const CSV_COLUMNS = {
  knows: ['relationship', 'how we know them', 'how you know them', 'contact type', 'lead status', 'lifecycle stage', 'type'],
  history: ['history', 'notes', 'note', 'last conversation', 'what happened', 'comments'],

  company: ['company', 'company name', 'companyname', 'organization', 'organisation', 'account', 'account name', 'business', 'business name'],
  url: ['website', 'url', 'domain', 'company website', 'company url', 'company domain', 'site', 'web', 'homepage', 'website url'],
  first: ['first name', 'firstname', 'first', 'contact first name', 'given name'],
  name: ['contact', 'contact name', 'name', 'full name', 'person'],
  email: ['email', 'email address', 'e-mail', 'work email', 'contact email', 'business email'],
  role: ['title', 'job title', 'role', 'position', 'job role'],
  linkedin: ['linkedin', 'linkedin url', 'linkedin profile', 'person linkedin url', 'contact linkedin', 'linkedin profile url'],
};
// One line per person with no headings: "Dana Okafor, dana@northlock.com", in any order.
function loosePeople(rows) {
  return rows.map((r) => { const line = r.join(' , '), email = line.match(/[^\s<>,;"]+@[^\s<>,;"]+\.[a-z]{2,}/i)?.[0] || '';
    const rest = line.replace(email, '').split(/[,<>;]/).map((x) => x.trim()).filter(Boolean); return ['', '', '', rest[0] || '', email, '', '']; });
}
function csvProspects(text) {
  let rows = parseCsv(text.replace(/^\ufeff/, ''));
  if (!rows.length) return { error: 'There is nothing in there yet. Paste at least one person.' };
  if (rows[0].some((x) => /\S+@\S+\.\S+/.test(x))) rows = [['company', 'website', 'first name', 'name', 'email', 'title', 'linkedin'], ...loosePeople(rows)];
  if (rows.length < 2) return { error: 'We could not find anyone in that. Put one person on each line, with a name and an email.' };
  const head = rows[0].map((x) => x.toLowerCase().replace(/[_]+/g, ' ').trim());
  const at = Object.fromEntries(Object.keys(CSV_COLUMNS).map((k) => [k, head.findIndex((x) => CSV_COLUMNS[k].includes(x))]));
  if (at.company < 0 && at.url < 0 && at.email < 0) return { error: 'We could not find any emails or websites in that. Put one person on each line with their email, or name one of your columns "Email", "Website" or "Company".' };
  const have = new Set(state.prospects.map((p) => domainOf(p.url)).filter(Boolean)), mails = new Set(state.prospects.map((p) => str(p.email).toLowerCase()).filter(Boolean));
  const seen = new Set(), out = []; let dupes = 0, skipped = 0;
  for (const r of rows.slice(1)) {
    const get = (k) => (at[k] >= 0 ? str(r[at[k]]).trim() : '');
    const email = isEmail(get('email')) ? get('email') : '', host = email.split('@')[1] || '';
    // A work email tells us the company, so a name and an email are enough.
    const url = get('url') || (host && !FREE_MAIL.test(host) ? host : ''), d = domainOf(url);
    const contact = get('first') || get('name').split(/\s+/)[0] || '';
    const company = get('company') || d || get('name') || email;
    if (!company) { skipped++; continue; }
    // Two people at one company are two people. Without an email we can't tell, so we keep one.
    const key = email ? email.toLowerCase() : d || company.toLowerCase();
    if (seen.has(key) || (email ? mails.has(key) : d && have.has(d))) { dupes++; continue; }
    seen.add(key);
    out.push({ company: company.slice(0, 200), url: d ? (/^https?:\/\//i.test(url) ? url : 'https://' + url).slice(0, 500) : '', contact: contact.slice(0, 200), email: email.slice(0, 320), role: get('role').slice(0, 200),
      linkedin: profileUrl(get('linkedin')), knows: readKnows(get('knows')), history: get('history').slice(0, 1000), ...(get('name').includes(' ') ? { person: { name: get('name').slice(0, 200) } } : {}) });
  }
  return { rows: out.slice(0, 300), dupes, skipped, cut: Math.max(0, out.length - 300) };
}
async function importRows(w, rows) {
  busy(true, 'Adding ' + rows.length + (rows.length === 1 ? ' person...' : ' people...'));
  try {
    const added = [];
    for (let n = 0; n < rows.length; n += 100) {
      const { data, error } = await sb.from('prospects').insert(rows.slice(n, n + 100).map((r) => ({ person: null, ...r, workspace_id: w.id, source: 'import' }))).select();
      if (error) throw error;
      added.push(...data);
    }
    state.prospects = [...added.reverse(), ...state.prospects];
    state.csv = null;
    setNotice('Added ' + added.length + (added.length === 1 ? ' person' : ' people') + '. Open one and press "Write their outreach" to start.', 'success');
  } catch (e) { saveFailed(e); } finally { busy(false); render(); }
}

// ---------- prospects tab ----------
// ---------- today: who to write to, one at a time ----------
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const homeView = () => { const w = ws(); return w && (w.intake?._done || state.prospects.some((p) => sequenceOf(p).length)) ? 'today' : 'setup'; };
// People who already know you come first, then the closest fits.
const fitOrder = (a, b) => Number(!!b.knows) - Number(!!a.knows) || (b.fit_score ?? 0) - (a.fit_score ?? 0);
function todayQueue() {
  const now = new Date(), done = [], due = [], fresh = [], newToday = goalStats().perDay;
  let started = 0;
  for (const p of state.prospects) {
    const seq = sequenceOf(p); if (!seq.length) continue;
    const sent = seq.some((t) => t.sentAt);
    seq.forEach((t, n) => { if (t.sentAt && sameDay(t.sentAt, now)) done.push({ p, n, done: true, at: t.sentAt }); });
    if (seq[0].sentAt && sameDay(seq[0].sentAt, now)) started++;
    if (FINISHED.includes(p.status) || p.status === 'Suggested') continue;
    const next = nextTouch(p);
    // Touches planned for the same day go together.
    const together = (at) => seq.flatMap((t, n) => (!t.sentAt && t.day === seq[at].day ? [n] : []));
    if (next?.now) due.push(...together(next.n).map((n) => ({ p, n, due: next.due })));
    else if (!sent) fresh.push(together(0).map((n) => ({ p, n })));
  }
  done.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)); due.sort((a, b) => a.due - b.due); fresh.sort((a, b) => fitOrder(a[0].p, b[0].p));
  return [...done, ...due, ...fresh.slice(0, Math.max(0, newToday - started)).flat()].map((x) => ({ ...x, key: x.p.id + ':' + x.n }));
}
const allSent = () => state.prospects.flatMap((p) => sequenceOf(p).filter((t) => t.sentAt).map((t) => new Date(t.sentAt)));
const mondayOf = (d) => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
const midnight = (d) => { const m = new Date(d); m.setHours(0, 0, 0, 0); return m; };
const monthOf = (d, add = 0) => new Date(new Date(d).getFullYear(), new Date(d).getMonth() + add, 1);
const monthName = (d) => d.toLocaleDateString('en-US', { month: 'long' });
// Weekdays from one date up to, but not including, another.
function workdays(from, to) { let n = 0; for (const d = midnight(from); d < to; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) n++; return n; }
// When you first wrote to each person. Everyone counts once, even if they were added twice.
function firstReached() {
  const first = new Map();
  for (const p of state.prospects) {
    const at = Math.min(...sequenceOf(p).filter((t) => t.sentAt).map((t) => Date.parse(t.sentAt)));
    if (!Number.isFinite(at)) continue;
    const key = str(p.email).trim().toLowerCase() || str(p.linkedin).trim().toLowerCase() || p.id;
    first.set(key, Math.min(at, first.get(key) ?? Infinity));
  }
  return [...first.values()].sort((a, b) => a - b);
}
// The goal for one month. Whoever starts partway through gets a share of the 30.
function goalFor(month, began) {
  const next = monthOf(month, 1), from = began > month ? began : month, full = workdays(month, next), days = workdays(from, next);
  return { from, next, days, goal: days >= full ? MONTH_GOAL : Math.max(2, Math.round(MONTH_GOAL * days / full)) };
}
function goalStats() {
  const now = new Date(), today = midnight(now), month = monthOf(now), all = firstReached(), began = all.length ? midnight(all[0]) : today;
  const { from, next, days, goal } = goalFor(month, began);
  const mine = all.filter((t) => t >= month.getTime()), reached = mine.length, before = mine.filter((t) => t < today.getTime()).length;
  const pace = (to) => (days ? goal * Math.min(1, workdays(from, to) / days) : 0), tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  // How many new people to line up today. Set from where the day began, so it holds still while you work.
  const aim = before >= goal ? goal * STRETCH : goal, perDay = Math.min(3, Math.max(2, Math.ceil((aim - before) / Math.max(1, workdays(today, next)))));
  const week = (monday) => { const end = new Date(monday); end.setDate(end.getDate() + 7); return all.filter((t) => t >= monday.getTime() && t < end.getTime()).length; };
  const w = mondayOf(now), thisWeek = week(w); let streak = thisWeek >= WEEK_GOAL ? 1 : 0;
  if (all.length) for (w.setDate(w.getDate() - 7); week(w) >= WEEK_GOAL; w.setDate(w.getDate() - 7)) streak++;
  return { started: all.length > 0, reached, goal, short: goal < MONTH_GOAL, met: reached >= goal, behind: Math.max(0, Math.floor(pace(today) + 1e-9) - reached), ahead: Math.max(0, reached - Math.ceil(pace(tomorrow) - 1e-9)), perDay, thisWeek, streak, all, began };
}
const people = (n) => n + (n === 1 ? ' person' : ' people');
const paceText = (g) => !g.started ? 'Your first message starts the count.'
  : g.met ? (g.reached >= g.goal * STRETCH ? "Double the goal. That's a lot of doors open." : 'You hit your goal. Anything from here is a head start.')
  : g.behind ? g.behind + ' behind pace.' : g.ahead ? g.ahead + ' ahead of pace.' : 'On pace.';
// What to say when one more person tips a goal over the line.
function winText(was, now) {
  if (now.reached > was.reached && now.reached === now.goal) return "That's " + people(now.goal) + ' in ' + monthName(new Date()) + '. You hit your goal.';
  if (now.thisWeek > was.thisWeek && now.thisWeek === WEEK_GOAL) return "That's " + WEEK_GOAL + ' people this week.' + (now.streak > 1 ? ' ' + now.streak + ' weeks in a row.' : " You're keeping it steady.");
  return '';
}
function weekDays() {
  const sent = allSent(), monday = mondayOf(new Date());
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((label, n) => { const d = new Date(monday); d.setDate(d.getDate() + n); return { label, on: sent.some((t) => sameDay(t, d)), today: sameDay(d, new Date()) }; });
}
function monthStats() {
  const from = monthOf(new Date()), now = state.prospects.map((p) => ({ p, at: sequenceOf(p).filter((t) => t.sentAt).map((t) => new Date(t.sentAt)) })).filter((x) => x.at.some((t) => t >= from));
  const reps = now.reduce((n, x) => n + x.at.filter((t) => t >= from).length, 0);
  const follow = now.reduce((n, x) => { const first = new Date(Math.min(...x.at)); return n + x.at.filter((t) => t >= from && !sameDay(t, first)).length; }, 0);
  return { reps, follow, replied: now.filter((x) => ['Replied', 'Call booked'].includes(x.p.status)).length, booked: now.filter((x) => x.p.status === 'Call booked').length };
}
const fullName = (p) => {
  if (!p.contact) return p.company;
  const rest = str(p.person?.name).trim().split(/\s+/).slice(1).map((x) => (x === x.toUpperCase() ? x[0] + x.slice(1).toLowerCase() : x)).join(' ');
  return p.contact + (rest ? ' ' + rest : '');
};
// Marks one message as sent and says what comes next.
function markTouch(p, at) {
  const seq = sequenceOf(p), first = !seq.some((t) => t.sentAt), was = goalStats();
  saveProspect(p, { sequence: seq.map((t, i) => (i === at ? { ...t, sentAt: new Date().toISOString() } : t)) });
  if (['New', 'Drafted', 'Approved'].includes(p.status)) saveProspect(p, { status: 'Sent' });
  return { first, after: nextTouch(p), win: winText(was, goalStats()) };
}
async function sayDifferently(p, at) {
  const w = ws(), t = sequenceOf(p)[at];
  const r = await ask('Finding another way to say it.', 'rewrite', promptData(w, { channel: t.channel, subject: t.subject, body: t.body, prospect: prospectData(p), finding: p.finding }));
  if (!r) return;
  await saveProspect(p, { sequence: sequenceOf(p).map((x, i) => (i === at ? { ...x, before: { subject: x.subject, body: x.body }, subject: r.subject || x.subject, body: r.body } : x)) });
  render();
}
function viewToday(w) {
  const q = todayQueue(), left = q.filter((x) => !x.done), g = goalStats(), m = monthStats(), cells = g.met ? Math.max(g.goal * STRETCH, g.reached) : g.goal;
  const cur = q.find((x) => x.key === state.todayKey) || left[0] || null;
  const head = h('div', { class: 't-head' },
    h('h1', { text: left.length ? left.length + ' to send today' : q.length ? "That's everyone for today" : 'Your list starts here' }),
    q.length ? h('div', { class: 't-bars', 'aria-hidden': 'true' }, q.map((x) => h('span', { class: x.done ? 'on' : '' }))) : null,
    h('p', { class: 't-mini' }, h('b', { text: g.reached + ' of ' + g.goal }), ' this month. ' + paceText(g)));
  const goal = h('section', { class: 't-goal' }, h('h2', { text: monthName(new Date()) }),
    h('p', { class: 'big' }, h('b', { text: String(g.reached) }), ' of ' + g.goal + ' people'),
    h('div', { class: 'cells', style: '--n:' + Math.min(10, cells), role: 'img', 'aria-label': g.reached + ' of ' + g.goal + ' people reached this month' }, Array.from({ length: Math.min(cells, 60) }, (_, n) => h('span', { class: n < g.reached ? 'on' : '' }))),
    h('p', { text: paceText(g) + (g.short && g.started && !g.met ? ' The full goal is ' + MONTH_GOAL + ' a month. You started partway through.' : '') }),
    h('p', { text: 'The reps you put in this month are for ' + monthName(monthOf(new Date(), 6)) + '.' }));
  const list = q.length ? h('ol', { class: 't-list', 'aria-label': 'Today' }, q.map((x, n) => h('li', {}, h('button', { type: 'button', class: x.done ? 'done' : '', 'aria-current': cur && x.key === cur.key ? 'true' : null,
    onclick: () => { state.todayKey = x.key; render(); if (window.innerWidth < 960) window.scrollTo(0, 0); } },
    h('span', { class: 'n' }, x.done ? icon('check') : String(n + 1)), h('span', { class: 'w' }, h('b', { text: fullName(x.p) }), h('span', { text: touchName(sequenceOf(x.p), x.n) + (x.done ? ', sent' : '') })))))) : null;
  const rest = h('div', { class: 't-rest' }, goal, list,
    h('div', { class: 't-week' }, h('div', { class: 'row between' }, h('h2', { text: 'This week' }), g.streak > 1 ? h('span', { text: g.streak + ' weeks in a row' }) : null),
      h('ol', { 'aria-label': 'Days you reached out this week' }, weekDays().map((d) => h('li', { class: (d.on ? 'on' : '') + (d.today ? ' cur' : '') }, d.label, h('span', { class: 'sr', text: d.on ? ', done' : ', nothing sent' })))),
      h('p', { text: g.thisWeek + ' of ' + WEEK_GOAL + ' people this week. ' + (g.thisWeek >= WEEK_GOAL ? 'This week counts toward your streak.' : 'Reach ' + WEEK_GOAL + ' and it counts toward your streak.') })),
    m.reps ? h('div', { class: 't-month' }, h('h2', { text: 'Your reps this month' }),
      h('dl', {}, [[m.reps, m.reps === 1 ? 'rep' : 'reps'], [m.replied, 'wrote back'], [m.booked, 'calls booked']].map(([n, t]) => h('div', {}, h('dd', { text: String(n) }), h('dt', { text: t })))),
      h('p', { text: 'Every message or call is a rep. ' + (m.follow ? m.follow + (m.follow === 1 ? ' was a follow-up.' : ' were follow-ups.') : 'Follow-ups count too.') })) : null);
  return h('div', { class: 'today' }, head, h('div', { class: 't-detail' }, cur ? todayItem(cur) : q.length ? todayDone(w) : todayEmpty(w)), rest);
}
function todayEmpty(w) {
  const waiting = waitingCount(), unwritten = state.prospects.filter((p) => p.status === 'New').length, ready = !!assetOf(w);
  const [text, label, fn] = !ready ? ['Set up your company and pick an idea. Then this is where you find out who to write to each day.', 'Go to Setup', () => { state.setup = null; go('setup'); }]
    : waiting ? ['You have ' + waiting + (waiting === 1 ? ' person' : ' people') + ' worth a look. Pick one, and their messages land here.', 'See who we found', () => go('prospects')]
    : unwritten ? ['You have ' + unwritten + ' saved ' + (unwritten === 1 ? 'prospect' : 'prospects') + ' to write to. Open one, and we write the whole sequence.', 'Go to prospects', () => go('prospects')]
    : !hasLeads() ? ['Start with people who already know you: past clients, old proposals, anyone who went quiet. We write to each one, and this list tells you who is next every day.', 'Bring my list', () => { go('prospects'); openAdd('csv'); }]
    : ['Find a few people who fit. We write to each one, and this list tells you who is next every day.', 'Find my prospects', () => { go('prospects'); findBestFits(); }];
  return h('div', { class: 't-empty' }, clerk(true), h('h2', { text: "Let's fill your list" }), h('p', { text }), h('button', { type: 'button', class: 'primary big', onclick: fn }, label));
}
// How many people are lined up for tomorrow and after, so the list never runs dry unnoticed.
const linedUp = () => state.prospects.filter((p) => p.status !== 'Suggested' && !FINISHED.includes(p.status) && sequenceOf(p).some((t) => !t.sentAt)).length;
// For the plan without new people, once their own list is running low.
const upsell = () => h('div', { class: 'upsell' }, h('div', {}, h('b', { text: 'Running out of people you know?' }), h('p', { text: 'Fill your list adds up to 25 new people a week who fit, for $500 a month.' })),
  h('button', { type: 'button', onclick: switchPlan }, 'Switch to Fill your list'));
function todayDone(w) {
  const up = linedUp(), next = state.prospects.map(nextTouch).filter((x) => x && !x.now).sort((a, b) => a.due - b.due)[0];
  const low = up < 5;
  return h('div', { class: 't-empty' }, clerk(true), h('h2', { text: low ? 'Keep it steady' : 'Go do the work you love' }),
    h('p', { text: (next ? 'Your next message is due ' + fmtDate(next.due) + '. ' : '') + (low ? (up ? 'Only ' + up + (up === 1 ? ' person is' : ' people are') + ' still lined up' : 'Nobody else is lined up') + ', so add a few more now and tomorrow takes care of itself.' : up + ' people are lined up, and we will have the next ones ready for you.') }),
    low ? h('button', { type: 'button', class: 'primary big', onclick: () => { go('prospects'); if (!hasLeads()) openAdd('csv'); else if (!waitingCount() && assetOf(w)) findBestFits(); } }, waitingCount() ? 'See who we found' : hasLeads() ? 'Find more prospects' : 'Add more people') : null,
    low && !hasLeads() ? upsell() : null);
}
function todayItem(x) {
  const { p, n } = x, seq = sequenceOf(p), t = seq[n], f = p.finding || {}, link = profileUrl(p.linkedin), name = p.contact || p.company;
  const sentOnes = seq.map((s1, i) => ({ s1, i })).filter((o) => o.s1.sentAt);
  const soFar = sentOnes.length ? sentOnes.slice(-3).map((o) => touchName(seq, o.i) + ', ' + fmtDate(o.s1.sentAt)).join('. ') + '.' : 'Nothing sent to ' + name + ' yet.';
  const mark = (at) => {
    const { win } = markTouch(p, at); state.todayKey = null;
    if (win) setNotice(win, 'success');
    render(); window.scrollTo(0, 0);
  };
  const saveSeq = (at, fields) => saveProspect(p, { sequence: sequenceOf(p).map((o, i) => (i === at ? { ...o, ...fields } : o)) });
  const nowAt = seq.findIndex((o) => !o.sentAt);
  return h('div', { class: 't-item' },
    h('header', { class: 't-who' }, h('div', {}, h('h2', { text: fullName(p) }), h('p', { text: ([p.role, p.contact ? p.company : ''].filter(Boolean).join(', ') || domainOf(p.url)) + (p.knows ? '. ' + knowsLabel(p.knows) + '.' : '') })),
      h('div', { class: 'row' }, link ? outLink(link, 'LinkedIn', 'linkedin') : null, /^https?:\/\//.test(str(p.url)) ? outLink(p.url, 'Website', 'external') : null,
        h('button', { type: 'button', class: 'small', onclick: () => { go('prospects'); openProspect(p.id); } }, 'Open their file'),
        sentOnes.length ? h('button', { type: 'button', class: 'small', onclick: () => { saveProspect(p, { status: 'Replied' }); state.todayKey = null; setNotice('Great news. The rest of ' + name + "'s messages are off your list.", 'success'); render(); } }, 'They replied') : null)),
    h('div', { class: 't-cols' },
      h('section', { class: 't-why' }, h('h3', { text: 'Why this will land' }),
        h('div', { class: 'clipping' }, f.evidence ? [h('p', { class: 'src', text: 'Their words, from their site' }), h('p', { class: 'q', text: '"' + str(f.evidence).replace(/^["\u201c]|["\u201d]$/g, '') + '"' })] : null, h('p', { text: f.headline || '' })),
        f.checked === false ? h('p', { class: 'nudge', text: "We couldn't match that quote word for word. Check it before you send." }) : null,
        f.gift ? [h('h3', { text: 'What you made for them' }), h('p', { text: f.gift })] : null,
        h('h3', { text: 'So far' }), h('p', { class: 'muted', style: 'font-size:16px', text: soFar })),
      h('section', { class: 't-write' }, h('h3', { text: touchName(seq, n) + (t.day ? ', day ' + t.day : '') }),
        touchEditor(p, t, n, { base: 't-' + p.id, saveSeq, mark, today: true }))),
    h('section', { class: 't-line' }, h('h3', { text: 'Everything lined up for ' + name }),
      h('ol', {}, seq.map((o, i) => { const due = dueDate(seq, i); return h('li', { class: o.sentAt ? 'sent' : i === nowAt ? 'now' : '' }, h('b', { text: o.sentAt ? 'Sent' : i === nowAt ? 'Now' : due ? fmtDate(due) : 'Day ' + o.day }), h('span', { text: touchName(seq, i) })); })),
      h('p', { class: 'muted', text: 'If they reply, the rest stops.' })));
}

const FILTERS = [['all', 'All'], ['due', 'Due today'], ['New', 'To write'], ['Drafted', 'Ready to send'], ['Approved', 'Approved'], ['Sent', 'Sent'], ['Replied', 'Replied'], ['Call booked', 'Calls booked'], ['Not a fit', 'Not a fit']];
const fmtDate = (d) => { try { return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch { return ''; } };
function openAdd(mode) { state.sheet = 'add'; state.addMode = mode || 'one'; state.csv = null; state.focusDrawer = true; render(); }
function openProspect(id) { state.toasts = []; state.open = id; state.confirm = null; state.touch = null; state.picks = null; state.focusDrawer = true; render(); }

function viewProspects(w) {
  const a = assetOf(w), out = h('div', { class: 'stack' }), leads = hasLeads();
  const hasIdeal = str(w.intake?.ideal).trim().length >= 15;
  const used = suggestedThisWeek(), left = Math.max(0, SUGGEST_WEEKLY - used);
  const list = state.prospects.filter(inPipeline);
  const sug = state.prospects.filter((p) => p.status === 'Suggested').sort((x, y) => (y.fit_score ?? 0) - (x.fit_score ?? 0));
  const findBtn = h('button', { type: 'button', class: 'primary', disabled: !hasIdeal || !left, onclick: findBestFits,
    title: !hasIdeal ? 'Describe your ideal client in Setup first' : !left ? "You've used this week's " + SUGGEST_WEEKLY : null }, used ? 'Find more prospects' : 'Find my prospects');
  out.appendChild(pageHead('Prospects',
    a ? h('p', {}, 'Leading with ', h('b', { text: a.name }), '. ' + addedThisWeek() + ' added this week, aim for ' + WEEK_GOAL + '.') : 'Finish setup first, so the outreach fits what you sell.',
    leads ? [h('button', { type: 'button', onclick: () => openAdd('one') }, icon('plus'), 'Add prospects'), findBtn]
      : [h('button', { type: 'button', onclick: () => openAdd('one') }, icon('plus'), 'Add one'), h('button', { type: 'button', class: 'primary', onclick: () => openAdd('csv') }, 'Bring my list')]));
  if (!a) out.appendChild(h('div', { class: 'nudge row between' }, h('span', { text: 'You have not picked what to lead with yet. Every message is built around it.' }),
    h('button', { type: 'button', class: 'small', onclick: () => { state.setup = null; go('setup'); } }, 'Go to Setup')));

  if (state.people === false && state.profile?.is_admin) out.appendChild(h('p', { class: 'nudge' }, h('b', { text: 'Only you can see this: ' }), 'people search is off, so we find companies but not names or emails. Add MOLTSETS_API_KEY to your Supabase secrets to turn it on.'));
  if (sug.length) out.appendChild(reviewPanel(sug, used));
  else if (used && leads) out.appendChild(h('p', { class: 'faint', text: used + ' of ' + SUGGEST_WEEKLY + ' suggestions used this week.' + (left ? '' : " More open up as this week's age out.") }));

  if (!list.length && !sug.length) {
    out.appendChild(h('div', { class: 'sheet' }, h('div', { class: 'empty' }, clerk(true),
      h('h2', { text: 'Your pipeline starts here' }),
      h('p', { class: 'muted', style: 'font-size:15px', text: !leads ? 'Start with people who already know you: past clients, old proposals, people who went quiet. Bring a list, or add them one at a time.' : hasIdeal ? "Let us find this week's best-fit prospects, add one by their website, or bring a list you already have."
        : 'Add a prospect by its website or import a list. Finish your ideal client in Setup and the app can find best fits for you too.' }),
      h('div', { class: 'row', style: 'justify-content:center' },
        hasIdeal && leads ? h('button', { type: 'button', class: 'primary', disabled: !left, onclick: findBestFits }, 'Find my prospects') : null,
        h('button', { type: 'button', class: leads ? '' : 'primary', onclick: () => openAdd('csv') }, icon('upload'), 'Bring my list'),
        h('button', { type: 'button', onclick: () => openAdd('one') }, 'Add one')))));
    return out;
  }
  if (!list.length) return out;

  const counts = Object.fromEntries(FILTERS.map(([k]) => [k, k === 'all' ? list.length : list.filter((p) => (k === 'due' ? dueNow(p) : p.status === k)).length]));
  if (state.filter !== 'all' && !counts[state.filter]) state.filter = 'all';
  const q = state.q.trim().toLowerCase();
  const shown = list.filter((p) => (state.filter === 'all' || (state.filter === 'due' ? dueNow(p) : p.status === state.filter)) &&
    (!q || [p.company, p.contact, p.email, p.url].some((x) => str(x).toLowerCase().includes(q))));
  const search = h('input', { type: 'search', id: 'p-search', placeholder: 'Search prospects', value: state.q, 'aria-label': 'Search prospects' });
  search.addEventListener('input', () => {
    state.q = search.value; const pos = search.selectionStart; render();
    const again = $('p-search'); if (again) { again.focus(); again.setSelectionRange(pos, pos); }
  });
  out.appendChild(h('div', { class: 'sheet flush' },
    h('div', { class: 'toolbar' },
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter by status' },
        FILTERS.filter(([k]) => k === 'all' || counts[k]).map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(state.filter === k),
          onclick: () => { state.filter = k; render(); } }, label, h('span', { text: String(counts[k]) })))),
      search),
    shown.length ? h('div', { class: 'plist' }, shown.map(prospectRow))
      : h('div', { class: 'empty' }, h('p', { class: 'muted', text: 'No prospects match. Try another filter or search.' }))));
  if (!leads && !list.some((p) => p.status === 'New')) out.appendChild(upsell());
  return out;
}
function prospectRow(p) {
  const next = nextTouch(p);
  return h('button', { type: 'button', class: 'prow phead', 'aria-current': String(state.open === p.id), onclick: () => openProspect(p.id) },
    h('span', { class: 'pname', text: p.company }),
    h('span', { class: 'psub', text: [[p.contact, p.role].filter(Boolean).join(', '), knowsLabel(p.knows), domainOf(p.url)].filter(Boolean).join('  |  ') || 'No contact yet' }),
    next ? h('span', { class: 'pdue' }, h('span', { class: 'due' + (next.now ? ' now' : ''), text: next.name + (next.now ? ' due' : ' ' + fmtDate(next.due)) })) : null,
    h('span', { class: 'pmeta' }, p.fit_score != null ? h('span', { class: 'score', title: 'Fit with your ideal client', text: 'Fit ' + p.fit_score }) : null, chip(p.status)),
    h('span', { class: 'pdate', text: fmtDate(p.created_at) }));
}
const outLink = (href, label, ic) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'out' }, ic ? icon(ic) : null, label);
const gradeText = (p) => (p.email_grade ? 'Work email checked' + (p.person?.emailChecked ? ' ' + new Date(p.person.emailChecked + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '') + ', grade ' + p.email_grade : '');
function reviewPanel(sug, used) {
  const people = sug.some((p) => p.contact);
  const panel = h('section', { class: 'review', 'aria-label': 'New prospects to review' },
    h('div', { class: 'row between' },
      h('div', { class: 'col', style: 'gap:2px' },
        h('h2', {}, sug.length + (people ? (sug.length === 1 ? ' person' : ' people') : (sug.length === 1 ? ' company' : ' companies')) + ' worth a look'),
        h('p', { class: 'muted', text: 'Best fit first. ' + used + ' of ' + SUGGEST_WEEKLY + ' used this week.' })),
      sug.length > 1 ? h('button', { type: 'button', class: 'small', onclick: async () => { for (const p of sug) await saveProspect(p, { status: 'New' }); setNotice('Saved ' + sug.length + ' prospects.', 'success'); render(); } }, 'Save all ' + sug.length) : null));
  sug.forEach((p) => {
    const name = p.person?.name && p.contact ? p.contact + ' ' + p.person.name.trim().split(/\s+/).slice(1).map((x) => (x === x.toUpperCase() ? x[0] + x.slice(1).toLowerCase() : x)).join(' ') : p.contact;
    panel.appendChild(h('div', { class: 'suggestion' },
      h('div', { class: 'row between', style: 'align-items:flex-start;flex-wrap:nowrap' },
        h('div', { class: 'col', style: 'gap:1px;min-width:0' }, h('span', { class: 'pname', text: name || p.company }),
          h('span', { class: 'muted', text: name ? [p.role, p.company].filter(Boolean).join(' at ') : domainOf(p.url) })),
        p.fit_score != null ? h('span', { class: 'score', title: 'How closely they match your ideal client', text: 'Fit ' + p.fit_score }) : null),
      p.fit_reason ? h('p', { style: 'font-size:15px', text: p.fit_reason }) : null,
      h('div', { class: 'row links' },
        p.email ? h('span', { class: 'have' }, icon('check'), 'Work email') : null,
        profileUrl(p.linkedin) ? outLink(profileUrl(p.linkedin), 'LinkedIn', 'linkedin') : null,
        /^https?:\/\//.test(str(p.url)) ? outLink(p.url, domainOf(p.url), 'external') : null,
        /^https:\/\//.test(str(p.source_url)) ? outLink(p.source_url, 'Where we found them') : null),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'primary small', onclick: async () => { await saveProspect(p, { status: 'New' }); openProspect(p.id); await researchProspect(p); } }, 'Write their outreach'),
        h('button', { type: 'button', class: 'small', onclick: async () => { await saveProspect(p, { status: 'New' }); render(); } }, 'Save for later'),
        h('button', { type: 'button', class: 'quiet small', onclick: async () => { await saveProspect(p, { status: 'Not a fit' }); render(); } }, 'Not a fit'))));
  });
  return panel;
}

// ---------- add prospects dialog ----------
function addDialog(w) {
  const a = assetOf(w);
  const mode = state.addMode === 'csv' ? 'csv' : 'one';
  const body = h('div', { class: 'dialog-body' },
    h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Ways to add prospects', style: 'align-self:flex-start' },
      [['one', 'Add one'], ['csv', 'Bring a list']].map(([m, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === m), 'aria-pressed': String(mode === m),
        onclick: () => { state.addMode = m; render(); } }, label))));
  if (mode === 'one') addOneForm(w, a, body); else importForm(w, body);
  return h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'add-title' },
    h('div', { class: 'dialog-head' }, h('h2', { id: 'add-title', text: 'Add people' }),
      h('button', { type: 'button', class: 'quiet icon-only', 'data-close': '', 'aria-label': 'Close', onclick: closeOverlay }, icon('close'))),
    body);
}
function addOneForm(w, a, box) {
  const d = { url: '', company: '', contact: '', email: '', role: '', linkedin: '', material: '', knows: '', history: '' };
  const mk = (k, type, ph, area) => {
    const el = area ? h('textarea', { id: 'np-' + k, class: 'big', placeholder: ph }) : h('input', { type, id: 'np-' + k, placeholder: ph, autocomplete: 'off' });
    el.addEventListener('input', () => { d[k] = el.value; });
    return el;
  };
  const save = async (draft) => {
    const host = isEmail(d.email) ? d.email.trim().split('@')[1] : '';
    if (!d.url.trim() && host && !FREE_MAIL.test(host)) d.url = host; // a work email tells us the company
    const dom = domainOf(d.url);
    if (!dom && !d.company.trim()) { $('np-url').focus(); setNotice('Add their website, or at least a company name.', 'error'); return; }
    if (d.email.trim() && !isEmail(d.email)) { $('np-email').focus(); setNotice('That email address does not look right.', 'error'); return; }
    if (d.linkedin.trim() && !profileUrl(d.linkedin)) { $('np-linkedin').focus(); setNotice('That LinkedIn link does not look right. It should be linkedin.com/in/ and their name.', 'error'); return; }
    const mail = d.email.trim().toLowerCase();
    const dup = state.prospects.find((p) => (mail && p.email ? str(p.email).toLowerCase() === mail : dom && domainOf(p.url) === dom));
    if (dup) { state.sheet = null; openProspect(dup.id); setNotice(dup.company + ' is already in your list, so we opened it.', 'info'); return; }
    busy(true, 'Saving...');
    const { data, error } = await sb.from('prospects').insert({
      workspace_id: w.id, company: (d.company.trim() || dom).slice(0, 200), contact: d.contact.trim(), role: d.role.trim(), email: d.email.trim(), linkedin: profileUrl(d.linkedin),
      url: dom ? (/^https?:\/\//i.test(d.url.trim()) ? d.url.trim() : 'https://' + d.url.trim()).slice(0, 500) : '', material: d.material.slice(0, 20000), knows: d.knows, history: d.knows ? d.history.trim().slice(0, 1000) : '', source: 'manual',
    }).select().single();
    busy(false);
    if (error) { saveFailed(error); return; }
    state.prospects.unshift(data); state.sheet = null; state.filter = 'all';
    openProspect(data.id);
    if (draft) await researchProspect(data);
  };
  box.appendChild(h('p', { class: 'muted', text: "Their website is enough. We read it, find something useful to show them, and write the whole sequence." }));
  box.appendChild(h('div', { class: 'grid2' },
    field('np-url', 'Their website', mk('url', 'url', 'theircompany.com')),
    field('np-company', 'Company (optional)', mk('company', 'text', 'We take it from their site')),
    field('np-contact', 'Contact first name', mk('contact', 'text', 'Who the email goes to')),
    field('np-email', 'Contact email', mk('email', 'email', 'name@theircompany.com')),
    field('np-role', 'Role (optional)', mk('role', 'text', 'Owner, head of marketing...')),
    field('np-linkedin', 'Their LinkedIn (optional)', mk('linkedin', 'url', 'linkedin.com/in/...'))));
  const past = field('np-history', 'What happened last time? (optional)', mk('history', '', 'We rebuilt their homepage in 2024. They were happy, then went quiet.', true), 'We only use what you write here. We never make up a shared memory.');
  past.hidden = true;
  box.appendChild(field('np-knows', 'How do you know them?', h('select', { id: 'np-knows', onchange: (e) => { d.knows = e.target.value; past.hidden = !d.knows; } }, KNOWS.map(([v, t]) => h('option', { value: v, text: t })))));
  box.appendChild(past);
  box.appendChild(h('details', {}, h('summary', { text: 'Paste their material instead' }),
    h('p', { class: 'muted', text: (a || ASSETS[0]).paste + ' Use this when their site blocks readers or you have better material.' }),
    mk('material', '', 'Paste it here', true)));
  box.appendChild(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'primary', onclick: () => save(true) }, 'Save and write outreach'),
    h('button', { type: 'button', onclick: () => save(false) }, 'Just save')));
}
function importForm(w, box) {
  const read = (text, name) => { const parsed = csvProspects(text); if (parsed.error) { setNotice(parsed.error, 'error'); state.csv = null; } else { setNotice(''); state.csv = { name, knows: '', ...parsed }; } render(); };
  const c0 = state.csv;
  if (!c0) {
    box.appendChild(h('p', { class: 'muted', text: 'Past clients, old proposals, people who went quiet. A name and a work email are enough. Up to 300 at a time, and we skip anyone you already have.' }));
    const paste = h('textarea', { id: 'csv-paste', class: 'big', placeholder: 'Dana Okafor, dana@northlock.com\nMarcus Hale, marcus@sentryridge.com' });
    box.appendChild(field('csv-paste', 'Paste names and emails, or rows from a spreadsheet', paste));
    box.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => read(paste.value, 'what you pasted') }, 'Check my list')));
    const input = h('input', { type: 'file', id: 'csv-file', accept: '.csv,text/csv,text/plain' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0]; if (!file) return;
      if (file.size > 3_000_000) { setNotice('That file is too big. Split it into files under 3 MB.', 'error'); return; }
      read(await file.text(), file.name);
    });
    box.appendChild(field('csv-file', 'Or upload a CSV from your CRM', input, 'We look for Company, Website, Name, Email, Title, LinkedIn, Relationship and Notes.'));
  }
  const c = state.csv;
  if (c) {
    const withSite = c.rows.filter((r) => r.url).length, withEmail = c.rows.filter((r) => r.email).length;
    box.appendChild(h('div', { class: 'block soft' },
      h('p', {}, h('b', { text: c.rows.length + (c.rows.length === 1 ? ' new person' : ' new people') }), ' in ' + c.name + '. ' + withSite + ' have a website and ' + withEmail + ' have an email.' +
        (c.dupes ? ' Skipping ' + c.dupes + ' you already have or that repeat.' : '') + (c.cut ? ' Only the first 300 will be imported.' : '')),
      withSite < c.rows.length ? h('p', { class: 'muted', text: 'Prospects without a website need material pasted in before we can write to them.' }) : null,
      c.rows.length ? h('div', { class: 'tablebox', style: 'background:var(--sheet);border-radius:var(--r-sm)' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Company', 'Website', 'Contact', 'Email'].map((t) => h('th', { text: t })))),
        h('tbody', {}, c.rows.slice(0, 5).map((r) => h('tr', {}, h('td', { text: r.company }), h('td', { text: domainOf(r.url) }), h('td', { text: r.contact }), h('td', { text: r.email })))))) : null,
      c.rows.length ? field('csv-knows', 'How do you know them?', h('select', { id: 'csv-knows', onchange: (e) => { c.knows = e.target.value; } }, KNOWS.map(([v, t]) => h('option', { value: v, selected: v === c.knows, text: t }))),
        (c.rows.some((r) => r.knows) ? 'We read this from your file for ' + c.rows.filter((r) => r.knows).length + '. This covers the rest. ' : '') + 'You can change it for each person later.') : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'primary', disabled: !c.rows.length, onclick: () => { state.sheet = null; importRows(w, c.rows.map((r) => ({ ...r, knows: r.knows || c.knows }))); } }, 'Add ' + c.rows.length + (c.rows.length === 1 ? ' person' : ' people')),
        h('button', { type: 'button', class: 'quiet', onclick: () => { state.csv = null; render(); } }, 'Clear'))));
  }
}

// ---------- prospect panel ----------
function prospectDrawer(p, a) {
  const contact = h('input', { type: 'text', id: 'pc-' + p.id, value: str(p.contact), placeholder: 'First name' });
  contact.addEventListener('change', () => { saveProspect(p, { contact: contact.value.trim().slice(0, 200) }); });
  const email = h('input', { type: 'email', id: 'pe-' + p.id, value: str(p.email), placeholder: 'name@theircompany.com' });
  email.addEventListener('change', () => {
    const v = email.value.trim();
    if (v && !isEmail(v)) { setNotice('That email address does not look right.', 'error'); return; }
    saveProspect(p, { email: v.slice(0, 320), email_grade: v === p.email ? p.email_grade || '' : '' }); render();
  });
  const role = h('input', { type: 'text', id: 'pr-' + p.id, value: str(p.role), placeholder: 'Owner, head of marketing...' });
  role.addEventListener('change', () => { saveProspect(p, { role: role.value.trim().slice(0, 200) }); });
  const li = h('input', { type: 'url', id: 'pl-' + p.id, value: str(p.linkedin), placeholder: 'linkedin.com/in/...' });
  li.addEventListener('change', () => {
    const v = li.value.trim(), ok = profileUrl(v);
    if (v && !ok) { setNotice('That LinkedIn link does not look right. It should be linkedin.com/in/ and their name.', 'error'); return; }
    saveProspect(p, { linkedin: ok }); render();
  });
  const status = h('select', { id: 'st-' + p.id, 'aria-label': 'Status', onchange: (e) => { saveProspect(p, { status: e.target.value }); render(); } },
    STATUSES.map((s) => h('option', { value: s, selected: s === p.status, text: s })));
  const dom = domainOf(p.url), who = p.person || {};

  const body = h('div', { class: 'drawer-body' });
  const facts = [who.industry, who.size ? who.size + ' people' : '', who.location].filter(Boolean).join(', ');
  const pick = async (x) => { state.picks = null; await saveProspect(p, { contact: x.contact, role: x.role, email: x.email, email_grade: x.email_grade, linkedin: x.linkedin, person: x.person }); render(); };
  const picks = state.picks?.id === p.id ? state.picks.rows : null;
  body.appendChild(h('section', { class: 'drawer-section' },
    h('div', { class: 'row between' }, h('h3', { text: 'Contact' }),
      state.people && dom && hasLeads() ? h('button', { type: 'button', class: 'small' + (p.contact ? ' quiet' : ''), onclick: () => findPerson(p) }, p.contact ? 'Find someone else' : 'Find the right person') : null),
    facts ? h('p', { class: 'muted', text: facts }) : null,
    picks?.length ? h('div', { class: 'picks' }, h('p', { class: 'label', text: 'Who do you want to write to?' }), picks.map((x) => h('button', { type: 'button', onclick: () => pick(x) },
      h('span', { class: 'col', style: 'gap:0' }, h('b', { text: x.person?.name || x.contact }), h('span', { class: 'muted', text: x.role })), x.email ? h('span', { class: 'have' }, icon('check'), 'Work email') : null))) : null,
    h('div', { class: 'grid2' }, field('pc-' + p.id, 'First name', contact), field('pr-' + p.id, 'Role', role),
      field('pe-' + p.id, 'Email', email, gradeText(p)), field('pl-' + p.id, 'LinkedIn', li))));

  // How they know each other
  const past = h('textarea', { id: 'ph-' + p.id, value: str(p.history), maxlength: '1000', placeholder: 'We rebuilt their homepage in 2024. They were happy, then went quiet.' });
  past.addEventListener('change', () => { saveProspect(p, { history: past.value.trim() }); });
  body.appendChild(h('section', { class: 'drawer-section' }, h('h3', { text: 'How you know them' }),
    h('select', { id: 'pk-' + p.id, 'aria-label': 'How you know them', onchange: (e) => { saveProspect(p, { knows: e.target.value }); render(); } }, KNOWS.map(([v, t]) => h('option', { value: v, selected: v === str(p.knows), text: t }))),
    p.knows ? field('ph-' + p.id, 'What happened last time?', past, 'We only use what you write here. We never make up a shared memory.') : null,
    p.knows && p.finding ? h('p', { class: 'faint', text: 'Changed something? Press "Start over with fresh research" below, and we rewrite their messages to match.' }) : null));

  // The finding
  const mat = h('textarea', { id: 'mat-' + p.id, class: 'big', value: str(p.material), placeholder: dom ? 'Leave empty and we read ' + dom + ' for you.' : 'Paste it here', maxlength: '20000' });
  mat.addEventListener('input', () => { p.material = mat.value; });
  mat.addEventListener('change', () => saveProspect(p, { material: mat.value }));
  const finding = h('section', { class: 'drawer-section' }, h('h3', { text: 'What we found' }));
  if (p.finding) {
    finding.appendChild(h('div', { class: 'block soft' }, h('p', { style: 'font-weight:600', text: p.finding.headline }),
      p.finding.evidence ? h('p', {}, h('span', { class: 'quote', text: p.finding.evidence })) : null,
      p.finding.whyItMatters ? h('p', { class: 'muted', text: p.finding.whyItMatters }) : null,
      p.finding.gift ? h('p', {}, h('b', { text: 'What you made for them: ' }), p.finding.gift) : null,
      p.finding.signal && /^https?:\/\//.test(str(p.finding.signal.url)) ? h('p', {}, h('b', { text: 'In the news: ' }), p.finding.signal.text + ' ', h('a', { href: p.finding.signal.url, target: '_blank', rel: 'noopener noreferrer', text: domainOf(p.finding.signal.url) })) : null,
      p.finding.checked === false ? h('p', { class: 'nudge', text: "We couldn't match that quote word for word on their site. Check it before you send anything." })
        : h('p', { class: 'hand', text: 'Give the quote a quick check on their live page before you send.' })));
  } else if (!p.missing) {
    finding.appendChild(h('p', { class: 'muted', text: dom ? 'We read ' + dom + ', find the one thing worth showing them, and write every message around it.' : 'Paste their material below, and we find something worth showing them and write every message around it.' }));
  }
  if (p.missing) finding.appendChild(h('div', { class: 'nudge' }, h('b', { text: 'More material needed: ' }), p.missing));
  finding.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', class: p.finding ? '' : 'primary', onclick: () => researchProspect(p) }, p.finding ? 'Start over with fresh research' : 'Write their outreach')));
  finding.appendChild(h('details', { open: !dom || !!p.missing }, h('summary', { text: str(p.material).trim() ? 'What this is based on' : 'Their material' }),
    field('mat-' + p.id, 'Their material', mat, a.paste)));
  body.appendChild(finding);

  // The outreach: every touch in order, one open at a time
  const seq = sequenceOf(p);
  if (seq.length) {
    const next = seq.findIndex((t) => !t.sentAt), n = state.touch ?? (next < 0 ? -1 : next), base = p.id;
    const saveSeq = (at, fields) => saveProspect(p, { sequence: seq.map((t, i) => (i === at ? { ...t, ...fields } : t)) });
    const mark = (at) => {
      const { first, after, win } = markTouch(p, at);
      state.touch = null;
      setNotice(after ? (first ? "You're off. " : 'Nice. ') + after.name + (after.now ? ' is next, whenever you are ready.' : ' is next, on ' + fmtDate(after.due) + '.') : "That's the whole sequence sent.", 'success');
      if (win) setNotice(win, 'success');
      render();
    };
    const listEl = h('ol', { class: 'touches' });
    seq.forEach((t, i) => {
      const due = dueDate(seq, i), kind = TOUCH[t.channel] || TOUCH.email, name = touchName(seq, i), open = i === n;
      const when = t.sentAt ? 'Done ' + fmtDate(t.sentAt) : due ? 'Due ' + fmtDate(due) : 'Day ' + t.day;
      const li = h('li', { class: (t.sentAt ? 'sent' : '') + (open ? ' open' : '') },
        h('button', { type: 'button', class: 'touch', 'aria-expanded': String(open), onclick: () => { state.touch = open ? -1 : i; render(); } },
          h('span', { class: 'tico' }, icon(t.sentAt ? 'check' : kind.icon)), h('span', { class: 'tname', text: name }), h('span', { class: 'twhen', text: when })));
      if (open) li.appendChild(touchEditor(p, t, i, { base, saveSeq, mark }));
      listEl.appendChild(li);
    });
    body.appendChild(h('section', { class: 'drawer-section' }, h('h3', { text: 'Their outreach' }),
      h('p', { class: 'muted', text: 'Send each one yourself, then press "I sent it." If they reply, change the status and the rest stops being due.' }), listEl,
      h('p', { class: 'faint', text: 'Cold email rules in most places ask for a postal address and a simple way to opt out. Add both to your Gmail signature.' + (p.person ? ' Contact details here are for your own outreach, not for sharing or resale.' : '') })));

    const ab = h('section', { class: 'drawer-section' }, h('h3', { text: a.name }),
      h('p', { class: 'muted', text: 'The finished piece you offer them. Make it now, so it is ready when they say yes.' }));
    if (p.asset) {
      ab.appendChild(h('div', { class: 'block' }, h('h2', { text: p.asset.title }), h('p', { text: p.asset.intro }),
        p.asset.sections.map((sec) => h('div', { class: 'col' }, h('b', { text: sec.heading }), h('p', { text: sec.body }))),
        h('p', { text: p.asset.nextStep })));
    }
    ab.appendChild(h('div', { class: 'row' },
      h('button', { type: 'button', class: p.asset ? '' : 'primary', onclick: () => buildAsset(p) }, p.asset ? 'Make it again' : 'Make their one-pager'),
      p.asset ? h('button', { type: 'button', onclick: (ev) => copyText(assetAsText(p), ev.currentTarget) }, icon('copy'), 'Copy text') : null,
      p.asset ? h('button', { type: 'button', onclick: () => downloadAsset(p) }, icon('download'), 'Download one-pager') : null));
    body.appendChild(ab);
  }

  body.appendChild(state.confirm === p.id
    ? h('div', { class: 'row' }, h('span', { text: 'Delete ' + p.company + '? This cannot be undone.' }),
      h('button', { type: 'button', class: 'danger small', onclick: async () => {
        const { error } = await sb.from('prospects').delete().eq('id', p.id);
        if (error) { saveFailed(error); return; }
        state.prospects = state.prospects.filter((x) => x.id !== p.id); state.confirm = null; state.open = null;
        setNotice('Deleted ' + p.company + '.', 'info'); render();
      } }, 'Yes, delete'),
      h('button', { type: 'button', class: 'small', onclick: () => { state.confirm = null; render(); } }, 'Keep'))
    : h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet danger small', onclick: () => { state.confirm = p.id; render(); } }, 'Delete prospect')));

  return h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'drawer-title' },
    h('div', { class: 'drawer-head' },
      h('div', { class: 'col' },
        h('h2', { id: 'drawer-title', text: p.company }),
        h('div', { class: 'row', style: 'gap:8px' }, chip(p.status),
          dom && /^https?:\/\//.test(str(p.url)) ? h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer', class: 'faint row', style: 'gap:4px' }, dom, icon('external')) : null)),
      status,
      h('button', { type: 'button', class: 'quiet icon-only', 'data-close': '', 'aria-label': 'Close', onclick: closeOverlay }, icon('close'))),
    body);
}

// The open message in the sequence, with the right way to send it.
function touchEditor(p, t, i, { base, saveSeq, mark, today }) {
  const mail = t.channel === 'email', call = t.channel === 'call', note = t.channel === 'linkedin_note';
  const sid = 'es-' + base + '-' + i, bid = 'eb-' + base + '-' + i;
  const sI = mail ? h('input', { type: 'text', id: sid, value: t.subject }) : null;
  const bI = h('textarea', { id: bid, value: t.body, style: 'min-height:' + (mail ? 230 : today ? 200 : 120) + 'px' });
  const left = note ? h('p', { class: 'faint', 'aria-live': 'polite' }) : null;
  const count = () => { if (left) { const n = [...bI.value].length; left.textContent = n + ' of 200 characters' + (n > 200 ? '. LinkedIn may cut this off on a free account.' : ''); left.classList.toggle('over', n > 200); } };
  count(); bI.addEventListener('input', count);
  const persist = () => { if (bI.value !== t.body || (sI && sI.value !== t.subject)) saveSeq(i, { subject: sI ? sI.value : '', body: bI.value }); };
  bI.addEventListener('change', persist); sI?.addEventListener('change', persist);
  const link = profileUrl(p.linkedin);
  const find = 'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent([p.person?.name || p.contact, p.company].filter(Boolean).join(' '));
  // Once the message is open somewhere, the next thing to do is say it went out.
  const markBtn = h('button', { type: 'button', class: call && today ? 'primary' : '', onclick: () => mark(i) }, icon('check'), call ? 'I called' : 'I sent it');
  const opened = (b) => { b.classList.remove('primary'); markBtn.classList.add('primary'); };
  return h('div', { class: 'tbody' },
    mail ? field(sid, 'Subject', sI) : null, field(bid, mail ? 'Body' : call ? 'What to say' : 'Message', bI), left,
    mail && !isEmail(p.email) ? h('p', { class: 'faint', text: 'Add their email under Contact and Gmail fills in the To line.' }) : null,
    h('div', { class: 'row' },
      mail ? h('button', { type: 'button', class: 'primary', title: 'Opens a new Gmail message. If you close it without sending, Gmail keeps it as a draft.', onclick: (ev) => { window.open(gmailLink(p.email, sI.value, bI.value), '_blank', 'noopener'); opened(ev.currentTarget); } }, icon('mail'), 'Open in Gmail') : null,
      !mail && !call ? h('button', { type: 'button', class: 'primary', onclick: (ev) => { copyText(bI.value, ev.currentTarget); window.open(link || find, '_blank', 'noopener'); opened(ev.currentTarget); } }, icon('linkedin'), link ? 'Copy and open their LinkedIn' : 'Copy and find them on LinkedIn') : null,
      mail || call ? h('button', { type: 'button', onclick: (ev) => copyText(mail ? 'Subject: ' + sI.value + '\n\n' + bI.value : bI.value, ev.currentTarget) }, icon('copy'), 'Copy') : null,
      t.sentAt ? h('button', { type: 'button', class: 'quiet', onclick: () => { saveSeq(i, { sentAt: null }); render(); } }, 'Undo done')
        : markBtn,
      t.sentAt ? null : h('button', { type: 'button', class: 'quiet', onclick: async () => { persist(); await sayDifferently(p, i); } }, 'Say it differently'),
      t.before && !t.sentAt ? h('button', { type: 'button', class: 'quiet', onclick: () => { saveSeq(i, { ...t.before, before: null }); render(); } }, 'Go back to the first version') : null));
}

// ---------- tracker ----------
function viewTracker() {
  const ps = state.prospects.filter(inPipeline), count = (list) => ps.filter((p) => list.includes(p.status)).length;
  const drafted = count(['Drafted', 'Approved', 'Sent', 'Replied', 'Call booked']);
  const sent = count(['Sent', 'Replied', 'Call booked']), replies = count(['Replied', 'Call booked']), calls = count(['Call booked']);
  const tile = (n, label) => h('div', { class: 'tile' }, h('b', { text: String(n) }), h('span', { text: label }));
  const out = h('div', { class: 'stack' },
    pageHead('Results', sent ? replies + ' of the ' + sent + ' people you contacted wrote back (' + Math.round(replies / sent * 100) + '%).' : 'Send your first message, and the numbers start here.'),
    h('div', { class: 'tiles' }, tile(ps.length, 'Prospects'), tile(sent, 'Sent'), tile(replies, 'Replied'), tile(calls, 'Calls booked')));
  if (!ps.length) {
    out.appendChild(h('div', { class: 'sheet' }, h('div', { class: 'empty' }, clerk(true), h('h2', { text: 'Nothing to track yet' }),
      h('p', { class: 'muted', text: 'Add prospects and send your first emails. Sent, replies and calls show up here.' }),
      h('button', { type: 'button', class: 'primary', onclick: () => go('prospects') }, 'Go to prospects'))));
    return out;
  }
  const g = goalStats();
  if (g.started) {
    const months = [];
    for (let m = monthOf(new Date()); months.length < 6 && monthOf(m, 1) > g.began; m = monthOf(m, -1)) {
      const end = monthOf(m, 1).getTime(), n = g.all.filter((t) => t >= m.getTime() && t < end).length, goal = goalFor(m, g.began).goal;
      months.push(h('div', { class: 'fstep' }, h('span', { text: monthName(m) }), h('div', { class: 'fbar' }, h('span', { style: 'width:' + Math.min(100, Math.round(n / goal * 100)) + '%' })), h('b', { text: n + ' of ' + goal })));
    }
    out.appendChild(h('div', { class: 'sheet' }, h('h2', { text: 'People you reached' }),
      h('p', { class: 'muted', text: 'The goal is ' + MONTH_GOAL + ' different people a month. Each person counts once, when you first write to them.' }),
      h('div', { class: 'funnel months' }, months)));
  }
  const step = (label, n) => h('div', { class: 'fstep' }, h('span', { text: label }),
    h('div', { class: 'fbar' }, h('span', { style: 'width:' + Math.round((n / ps.length) * 100) + '%' })), h('b', { text: String(n) }));
  out.appendChild(h('div', { class: 'sheet' }, h('h2', { text: 'Your pipeline' }),
    h('div', { class: 'funnel' }, step('In pipeline', ps.length), step('Drafted', drafted), step('Sent', sent), step('Replied', replies), step('Calls booked', calls))));
  out.appendChild(h('div', { class: 'sheet flush' }, h('div', { class: 'tablebox' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', { text: 'Company' }), h('th', { text: 'Contact' }), h('th', { text: 'Status' }), h('th', { text: 'Added' }))),
    h('tbody', {}, ps.map((p) => h('tr', {}, h('td', {}, h('b', { text: p.company })), h('td', { text: p.contact || '' }), h('td', {}, chip(p.status)),
      h('td', { text: fmtDate(p.created_at) }))))))));
  return out;
}

// ---------- billing ----------
function viewBilling() {
  const p = state.profile || {}, plan = PLANS.find((x) => x.id === p.plan);
  const out = h('div', { class: 'stack' }, pageHead('Billing', 'Your plan and payments. Payments run through Stripe.'));
  if (plan && ['active', 'trialing', 'past_due'].includes(p.subscription_status || '')) {
    const card = h('div', { class: 'sheet', style: 'max-width:640px' },
      h('div', { class: 'row between' }, h('h2', { text: plan.name }), chip(p.subscription_status)),
      h('dl', { class: 'kv' },
        h('dt', { text: 'Price' }), h('dd', { text: plan.price + ' a month' }),
        p.current_period_end ? h('dt', { text: 'Renews on' }) : null, p.current_period_end ? h('dd', { text: new Date(p.current_period_end).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) }) : null));
    if (p.subscription_status === 'past_due') card.appendChild(h('div', { class: 'nudge' }, 'Your last payment did not go through. Update your card to keep access.'));
    card.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => openPortal() }, 'Manage billing'),
      p.subscription_status !== 'past_due' ? h('button', { type: 'button', onclick: switchPlan }, 'Switch plans') : null,
      h('span', { class: 'faint', text: 'Update your card, see invoices or cancel, on Stripe.' })));
    out.appendChild(card);
  } else if (p.is_admin || p.comped) {
    out.appendChild(h('div', { class: 'sheet', style: 'max-width:640px' }, h('h2', { text: p.is_admin ? 'Admin access' : 'Complimentary access' }),
      h('p', { class: 'muted', text: p.is_admin ? 'You have admin access, so no plan is needed.' : 'Your access is complimentary during early access. Thanks for testing.' }),
      p.stripe_customer_id ? h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => openPortal() }, 'Manage billing')) : null));
  } else {
    if (p.stripe_customer_id) out.appendChild(h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => openPortal() }, 'Manage billing'), h('span', { class: 'faint', text: 'See past invoices on Stripe.' })));
    out.appendChild(h('div', { class: 'plans' }, PLANS.map((pl) => planCard(pl, false))));
  }
  if (state.mail) {
    const pick = (key, label, hint) => h('div', {}, h('label', { class: 'check', for: 'mail-' + key }, h('input', { type: 'checkbox', id: 'mail-' + key, checked: state.mail[key], onchange: async (ev) => {
      const on = ev.currentTarget.checked;
      if (await saveMail({ [key]: on })) setNotice('The ' + label.toLowerCase().replace('friday', 'Friday') + (on ? ' is on.' : ' is off.'), 'success');
      else { setNotice('That could not be saved. Try again.'); render(); }
    } }), label), h('p', { class: 'muted', style: 'padding-left:28px', text: hint }));
    out.appendChild(h('div', { class: 'sheet', id: 'mail', style: 'max-width:640px' }, h('h2', { text: 'Emails to keep you going' }),
      pick('daily', 'Weekday reminder', 'Who to write to today, at 7 in the morning. We skip it when nobody is due.'),
      pick('friday', 'Friday note', 'How your week went and one thing to change, on Friday at 3.'),
      h('p', { class: 'faint', text: 'Times are for ' + str(state.mail.timezone).split('/').pop().replace(/_/g, ' ') + ', from your browser.' })));
  }
  return out;
}

async function loadAdminRows() {
  const { data, error } = await sb.from('profiles').select('*').order('created_at', { ascending: false });
  if (error) { setNotice('People could not be loaded.'); return; }
  state.adminRows = data || []; render();
}
async function setAccess(row, status, comped) {
  const wasApproved = row.status === 'approved';
  busy(true, 'Saving...');
  const { data, error } = await sb.rpc('admin_set_access', { target: row.id, new_status: status, new_comped: comped });
  if (error) { busy(false); setNotice('That change could not be saved: ' + error.message); return; }
  Object.assign(row, data || { status, comped });
  if (row.id === state.profile?.id) state.profile = { ...state.profile, ...row };
  if (status === 'approved' && !wasApproved) {
    busy(true, 'Emailing ' + row.email + '...');
    try {
      const out = await invoke('notify', { event: 'approved', target: row.id });
      setNotice(out?.sent ? 'Access is open. We emailed ' + row.email + ' to let them know.' : 'Access is open.', 'success');
    } catch (e) {
      setNotice('Access is open, but the welcome email did not send (' + e.message + ') Let ' + row.email + ' know yourself.', 'error');
    }
  }
  busy(false);
  render();
}
function viewAdmin() {
  if (!state.adminRows) { loadAdminRows(); return h('div', { class: 'stack' }, pageHead('People', 'Loading...'), h('div', { class: 'skeleton', style: 'height:160px' })); }
  const rows = state.adminRows, pending = rows.filter((r) => r.status === 'pending');
  const action = (label, fn, cls) => h('button', { type: 'button', class: 'small ' + (cls || ''), onclick: fn }, label);
  return h('div', { class: 'stack' },
    pageHead('People', pending.length ? pending.length + (pending.length === 1 ? ' person has' : ' people have') + ' signed up without a plan yet.' : 'Everyone here has access or has been turned away.',
      h('button', { type: 'button', onclick: () => { state.adminRows = null; render(); } }, 'Refresh')),
    h('div', { class: 'sheet flush' }, h('div', { class: 'tablebox' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Email', 'Joined', 'Access', 'Plan', ''].map((t) => h('th', { text: t })))),
      h('tbody', {}, rows.map((r) => h('tr', {},
        h('td', {}, h('b', { text: r.email }), r.is_admin ? h('span', { class: 'faint', text: '  admin' }) : null),
        h('td', { text: fmtDate(r.created_at) }),
        h('td', {}, chip(r.status, { pending: 'No plan yet', approved: 'Open', rejected: 'Turned away' }[r.status]), r.comped ? h('span', { class: 'faint', text: '  free' }) : null),
        h('td', { text: r.plan ? (PLANS.find((x) => x.id === r.plan)?.name || r.plan) + ', ' + (r.subscription_status || '') : (r.subscription_status || 'none') }),
        h('td', {}, h('div', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' },
          r.status === 'pending' ? action('Give free access', () => setAccess(r, 'approved', true)) : r.status === 'rejected' ? action('Let them back in', () => setAccess(r, 'pending', false)) : null,
          r.status !== 'rejected' && !r.is_admin ? action('Turn away', () => setAccess(r, 'rejected', r.comped), 'danger') : null,
          r.status === 'approved' && !r.is_admin ? action(r.comped ? 'Remove free access' : 'Give free access', () => setAccess(r, 'approved', !r.comped)) : null)))))))),
    h('p', { class: 'faint', text: 'People get in by choosing a plan, with nothing for you to approve. Free access is for testers and early partners. Turning someone away blocks the app but does not cancel a plan they pay for. Do that in Stripe.' }));
}

// ---------- start ----------
function viewFromHash() {
  const v = location.hash.replace('#', '');
  return ['today', 'setup', 'prospects', 'tracker', 'billing', 'admin'].includes(v) ? v : '';
}
window.addEventListener('hashchange', () => { const v = viewFromHash(); if (v && v !== state.view) { state.view = v; render(); } });

async function boot() {
  const site = new URLSearchParams(location.search).get('site');
  if (new URLSearchParams(location.search).has('plans')) { try { localStorage.setItem('cp:plans', '1'); } catch { /* private mode */ } history.replaceState(null, '', location.pathname + location.hash); }
  if (site) { keepSite(site.trim().slice(0, 300)); history.replaceState(null, '', location.pathname + location.hash); }
  state.view = viewFromHash();
  if (!CFG.supabaseUrl || !CFG.supabaseKey) { state.phase = 'unconfigured'; render(); return; }
  sb = createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  sb.auth.onAuthStateChange((event, session) => { setTimeout(() => onSession(session), 0); });
  const { data } = await sb.auth.getSession();
  await onSession(data.session);
}
boot();
