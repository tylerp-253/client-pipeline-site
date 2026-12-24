// Every prompt the app can send, and the checks on what comes back.
// Prompts are built here, on the server, so the key only ever does the app's own jobs.

import { type Any, STYLE, WEEK_TARGET, SUGGEST_BATCH, GAP_KEYS, ANSWER_KEYS, QUESTIONS, s, tag, leadWith, list, INDUSTRIES, SIZES, safeUrl } from './lib.ts';

export function agencyBlock(i: Any = {}): string {
  return tag('agency', [
    `Name: ${s(i.agency, 200)}`, `Website: ${s(i.website, 300)}`, `Sender first name: ${s(i.sender, 80)}`, `Sells: ${s(i.sells)}`,
    `Ideal client: ${s(i.ideal)}`, `Does not want: ${s(i.notFit)}`,
    `First thing they notice in a prospect: ${s(i.notice)}`, `Gives away on a first call: ${s(i.giveaway)}`,
    `Proof (may be empty): ${s(i.proof)}`,
  ].join('\n'));
}

// The parts of the research that shape ideas and emails.
export function briefBlock(b: Any): string {
  if (!b || typeof b !== 'object') return '';
  const lines = [
    b.summary ? `In short: ${s(b.summary, 600)}` : '',
    list(b.offers).length ? 'Offers:\n' + list(b.offers).slice(0, 6).map((o) => `- ${s(o?.name, 120)}: ${s(o?.detail, 240)}`).join('\n') : '',
    list(b.customerTypes).length ? 'Customer types:\n' + list(b.customerTypes).slice(0, 4).map((c) => `- ${s(c?.name, 120)}: ${s(c?.problem, 300)}`).join('\n') : '',
    list(b.proof).length ? 'Proof with a source:\n' + list(b.proof).slice(0, 6).map((p) => `- ${s(p?.claim, 300)}`).join('\n') : '',
    b.voice ? `How they sound: ${s(b.voice, 300)}` : '',
  ].filter(Boolean);
  return lines.length ? tag('research_on_the_agency', lines.join('\n')) : '';
}

export function assetBlock(x: Any = {}): string {
  const a = leadWith(x);
  return tag('value_idea', [
    `Name: ${a.name}`, `What the prospect gets: ${a.deliverable}`,
    x?.problem ? `The customer problem it speaks to: ${s(x.problem, 400)}` : '',
    list(x?.lookFor).length ? `Look for: ${list(x.lookFor).slice(0, 5).map((t) => s(t, 300)).join('; ')}` : '',
    x?.openingAngle ? `Opening angle: ${s(x.openingAngle, 400)}` : '',
    x?.conversation ? `The sales conversation it should open: ${s(x.conversation, 400)}` : '',
    x?.question ? `The question to end on: ${s(x.question, 300)}` : '',
    list(x?.outline).length ? `Outline of the finished piece: ${list(x.outline).slice(0, 5).map((t) => s(t, 160)).join('; ')}` : '',
  ].filter(Boolean).join('\n'));
}

export function prospectBlocks(p: Any = {}): string {
  const w = p.person ?? {};
  return tag('prospect', [
    `Company: ${s(p.company, 200)}`, `Contact first name: ${s(p.contact, 200)}`, `Role: ${s(p.role, 200)}`,
    w.headline ? `Their headline: ${s(w.headline, 300)}` : '', w.industry ? `Industry: ${s(w.industry, 120)}` : '',
    w.size ? `Company size: ${s(w.size, 40)} people` : '', w.location ? `Location: ${s(w.location, 160)}` : '',
    `Website: ${s(p.url, 500)}`, `Notes from the agency: ${s(p.notes, 5000)}`,
  ].filter(Boolean).join('\n')) + tag('prospect_material', s(p.material, 16000));
}

// How the sender already knows someone. Empty for a stranger.
const KNOWS: Record<string, string> = {
  past_client: 'They are a past client of the agency.', proposal: 'The agency sent them a proposal and they did not go ahead.',
  talked: 'The agency talked with them before and the conversation went quiet.', met: 'The sender met them at an event or online.',
  partner: 'They are a friend of the agency or a referral partner.', client: 'They are a current client of the agency.',
};
export const isWarm = (p: Any = {}): boolean => Object.hasOwn(KNOWS, String(p?.knows ?? ''));
function historyBlock(p: Any = {}): string {
  return isWarm(p) ? tag('how_they_know_each_other', `${KNOWS[p.knows]}\nWhat happened last time, in the sender's words: ${s(p.history, 1000).trim() || '(not given)'}`) : '';
}
const WARM_RULES = '- These two already know each other, so write like it. Name the real connection in one plain sentence, then move on. Do not introduce the agency from scratch.\n' +
  '- Use only the history given. Never invent a shared memory, a date, a project, a promise or how they felt. If the history was not given, mention the connection in general terms only.\n' +
  '- Never make them feel guilty for going quiet, never ask why they did not buy, and never pressure them.\n';

export function buildPrompt(task: string, d: Any): { prompt: string; json: boolean } | null {
  if (task === 'brief') {
    const site = s(d.material, 20000).trim(), notes = s(d.notes, 8000).trim();
    const facts = d.facts ?? null;
    return { json: true, prompt:
      'You are researching a marketing agency so an outreach program can sound like it knows the business inside out. Learn as much as you can from the material below' +
      (d.domain ? `, then use web search for what the outside world says about ${s(d.domain, 200)}: reviews, case studies, client names, interviews, awards. Search at most three times.` : '.') + '\n\n' +
      (site ? tag('agency_website', site) : '') + (notes ? tag('owner_notes', notes) : '') +
      (facts ? tag('company_record', Object.entries(facts).filter(([, v]) => v).map(([k, v]) => `${k}: ${s(v, 300)}`).join('\n')) : '') +
      (d.email ? tag('signed_in_as', s(d.email, 200)) : '') +
      (notes ? "When the notes and anything else disagree, trust the owner's notes.\n" : '') +
      '\nReturn:\n' +
      '- answers: short answers in the agency\'s voice ("We..."), each under 45 words. agency = its name. sender = the first name of the person signed in, only if it is clear from the material. sells = its core offer, with a price only if one is stated. ideal = the clients it serves best: industry, size, location and the role it sells to. notFit = who it turns away, only if stated. notice = the first problem it would spot when it looks at one of those clients. giveaway = a quick insight it could share for free. proof = its strongest real results, only ones stated in the material or found in search.\n' +
      '- summary: two sentences on what it does and for whom, plain enough for a stranger.\n' +
      '- offers: up to 5, each with a one-line detail.\n' +
      '- customerTypes: up to 4 distinct types of customer it serves, best opportunity first. For each: name (short), ideal (one sentence describing that ideal client with industry, size, location and the role to contact), problem (the costly problem that customer has which this agency solves).\n' +
      '- proof: up to 6 real results, client names or awards, each with the exact page URL it came from.\n' +
      '- voice: one sentence on how the agency sounds in writing.\n' +
      '- gaps: at most 3 short, friendly questions about things that matter for outreach and that you could not find. Each names the answer it fills: sender, sells (usually the price), ideal, notFit, notice or proof. Leave out anything you already know.\n\n' +
      'Rules: use only what the material or your searches support. Describe the clients themselves. Never mention the material, the website or what was not stated. A location only counts if it is where their clients are, not where the agency has an office or runs events. Leave a field empty rather than guess. Never invent prices, clients, numbers or results. Make sure search results are about this same company.\n' + STYLE +
      '\nReply with only a JSON object in this shape:\n' +
      '{"answers":{"agency":"","sender":"","sells":"","ideal":"","notFit":"","notice":"","giveaway":"","proof":""},"summary":"","offers":[{"name":"","detail":""}],"customerTypes":[{"name":"","ideal":"","problem":""}],"proof":[{"claim":"","source":"https://"}],"voice":"","gaps":[{"field":"","question":""}]}' };
  }
  if (task === 'plays') {
    const seen = list(d.seen).slice(0, 12).map((t) => s(t, 120)).filter(Boolean);
    const one = d.count === 1; // the free first idea
    return { json: true, prompt:
      'You are the sharpest new-business strategist a marketing agency could hire. ' + (one ? 'Invent the one "value first" idea most likely to start conversations: something genuinely useful the agency can make' : 'Invent three "value first" ideas: something genuinely useful the agency can make') + ' for one prospect at a time and send before asking for anything, so that a sales conversation starts naturally.\n\n' +
      agencyBlock(d.intake) + briefBlock(d.brief) +
      (s(d.intake?.focus).trim() ? tag('customer_type_to_focus_on', s(d.intake.focus, 300)) : '') +
      (s(d.steer).trim() ? tag('direction_from_the_owner', s(d.steer, 1500)) : '') +
      (seen.length ? tag('already_suggested', seen.join('\n')) : '') +
      '\nStart from the customer, not the agency. What does this type of customer lose sleep over, get measured on, or argue about internally? What would they forward to a colleague? Then find the version of that only this agency could make well.\n\n' +
      'Each idea must:\n' +
      '- be specific to this customer type. If it would work unchanged for any other industry, it is too generic. Do not default to a plain website audit.\n' +
      '- be useful even if the prospect never replies.\n' +
      '- be makeable for one prospect in minutes using only public information: the prospect\'s own website, basic facts about the company and contact, and web search. Never rely on private data, logins, paid SEO or ad tools, or on contacting them first.\n' +
      '- expose a problem the agency is paid to fix, without handing over the whole fix.\n' +
      '- fit on one page.\n' +
      (one ? 'Think through several different kinds first, for example a comparison with their peers, a view through their buyer\'s eyes, a short plan for a moment coming up in their year, or a costly gap shown with their own words. Return only the strongest.' : 'Make the three genuinely different in kind, for example a comparison with their peers, a ready-to-use draft, a view through their buyer\'s eyes, a short plan for a moment coming up in their year, or a costly gap shown with their own words. Put the one most likely to start conversations first.') +
      (s(d.steer).trim() ? ' Follow the owner\'s direction. If it describes their own idea, make the first idea a sharpened version of it.' : '') +
      (seen.length ? ' Do not repeat or lightly reword anything already suggested.' : '') + '\n\n' +
      'For each idea:\n- name: what you would call it in an email, under 7 words, plain.\n- deliverable: what the prospect receives, one or two sentences.\n- problem: the customer problem it speaks to, one sentence.\n- why: why this customer would want it and open the next email, one or two sentences addressed to the agency.\n' +
      '- lookFor: three specific things to find on a prospect\'s site or in search.\n- openingAngle: one sentence on how the first email opens.\n- sample: an example first two sentences of that email, with square brackets where a prospect\'s details go.\n- conversation: the sales conversation it opens and which offer it leads to, one sentence.\n- question: the low-pressure question the first email ends on.\n- outline: three or four section headings for the finished one-pager.\n\n' +
      'Never invent facts, numbers or results about the agency or its market.\n' + STYLE +
      '\nReply with only a JSON array of ' + (one ? 'one object' : 'three objects') + ' in this shape:\n' +
      '[{"name":"","deliverable":"","problem":"","why":"","lookFor":["","",""],"openingAngle":"","sample":"","conversation":"","question":"","outline":["","",""]}]' };
  }
  if (task === 'target') {
    return { json: true, prompt:
      'Turn this agency\'s ideal client into search filters for a database of business people. The goal is a list of the right decision makers at the right companies.\n\n' +
      agencyBlock(d.intake) + (s(d.intake?.focus).trim() ? tag('customer_type_to_focus_on', s(d.intake.focus, 300)) : '') +
      '\nFields:\n' +
      '- titles: 4 to 8 job titles of the person who would buy, in the words people use on LinkedIn, two or three words each.\n' +
      `- industries: one to three from exactly this list: ${INDUSTRIES.join(', ')}.\n` +
      '- linkedinIndustries: up to 4 exact LinkedIn industry labels when the ideal client is narrower than the list above, for example Software Development, Medical Practices, Law Practice, Insurance, Accounting, Construction, Real Estate. Leave empty if unsure.\n' +
      `- sizes: every range that fits, from exactly this list: ${SIZES.join(', ')}. If no size is given, choose the ranges that could afford the offer and still need outside help.\n` +
      '- countries: full English names. Use the agency\'s own country if none is stated; if that is unknown, United States.\n- states: full names, only if the ideal client says that is where their clients are. An office, a workshop or an event in a city does not count.\n' +
      '- excludeIndustries: from the same industry list, only what the agency says it does not want.\n- summary: one plain sentence describing who you are searching for.\n' + STYLE +
      '\nReply with only a JSON object in this shape:\n{"titles":[],"industries":[],"linkedinIndustries":[],"sizes":[],"countries":[],"states":[],"excludeIndustries":[],"summary":""}' };
  }
  if (task === 'score') {
    return { json: true, prompt:
      `Choose the ${Number(d.count) || SUGGEST_BATCH} best prospects for this agency from the numbered people below.\n\n` +
      agencyBlock(d.intake) + (s(d.intake?.focus).trim() ? tag('customer_type_to_focus_on', s(d.intake.focus, 300)) : '') + assetBlock(d.asset) +
      tag('people', list(d.people).map((p, n) => `${n + 1}. ${s(p.title, 160)} at ${s(p.company?.name, 160)} (${s(p.domain, 120)}). Headline: ${s(p.headline, 200)}. Industry: ${s(list(p.company?.linkedin_industry)[0] || p.company?.industry, 100)}. Size: ${s(p.company?.size, 20)}. Location: ${[p.city, p.state, p.country].filter(Boolean).join(', ')}. In role since: ${s(p.current_role_start_date, 12) || 'unknown'}`).join('\n')) +
      '\nScore each 0 to 100 on how closely the company and the person match the ideal client. Someone who can buy beats someone who would pass it on. Leave out marketing agencies unless they are the ideal client, and anyone on the "does not want" list. Return fewer if fewer truly fit.\n' +
      'why: one sentence, under 25 words, tying them to the ideal client using only the facts above.\n' + STYLE +
      '\nReply with only a JSON array, best first, in this shape:\n[{"n":1,"fitScore":85,"why":""}]' };
  }
  if (task === 'polish') {
    const k = String(d.field), q = QUESTIONS[k];
    const draft = s(d.draft, 4000).trim();
    return { json: true, prompt:
      'A busy marketing agency owner is answering one setup question for an outreach tool. ' +
      (draft ? 'Turn their rough notes into a clear, specific answer.' : 'They have not answered yet. Suggest an answer from what they told you elsewhere.') + '\n\n' +
      `Question: ${q.q}\nA strong answer covers: ${q.covers}.\n\n` +
      tag('their_notes', draft || '(empty)') + agencyBlock(d.intake) +
      (s(d.intake?.brainDump).trim() ? tag('earlier_notes', s(d.intake.brainDump, 4000)) : '') + briefBlock(d.brief) +
      '\nRules:\n- Keep every fact they gave. Use their own words where they are good.\n- Write as the agency ("We..." or "I..."), one to three sentences, under 50 words.\n' +
      '- Never invent prices, numbers, client names or results. If something the answer needs is missing, leave it out and ask for it in "missing" as one short, friendly question.\n' +
      (draft ? '' : '- If the other answers do not give you enough to suggest something real, leave "answer" empty and ask in "missing".\n') +
      '- Never mention the material, the website or what was not stated. A location only counts if it is where their clients are, not where the agency has an office or runs events.\n- "note" is one short sentence telling them what you changed or what you based it on.\n' + STYLE +
      '\nReply with only a JSON object in this shape:\n{"answer":"","note":"","missing":""}' };
  }
  if (task === 'find') {
    const i = d.intake ?? {};
    const exclude = Array.isArray(d.exclude) ? d.exclude.slice(0, 300).join(', ') : '';
    return { json: true, prompt:
      `Find ${Number(d.count) || SUGGEST_BATCH} real companies that are strong prospects for the marketing agency below. Use web search.\n\n` +
      agencyBlock(i) +
      tag('already_have', exclude || '(none)') +
      '\nRules:\n- Each must be a real, operating company with its own website, and must match the ideal client: industry, size, location and buyer. Skip anything on the "does not want" list.\n' +
      '- Do not suggest marketing agencies (they are competitors) unless the ideal client is agencies. Do not suggest the agency itself, or any company whose domain is in already_have.\n' +
      '- Prefer companies showing a visible sign they need what the agency sells, especially the thing the agency notices first.\n' +
      '- url is the company\'s own homepage. sourceUrl is the page where you found it.\n' +
      '- Include a contact name and role only if a public page you found states them. Never guess names or email addresses.\n' +
      '- fitScore is 0 to 100: how closely the company matches the ideal client. why is one sentence tying the company to the ideal client, with the evidence you found.\n' +
      '- If you cannot find enough good matches, return fewer. Quality matters more than count.\n' + STYLE +
      '\nWhen you are done searching, reply with only a JSON array in this shape:\n' +
      '[{"company":"","url":"https://","location":"","why":"","fitScore":80,"contact":"","role":"","sourceUrl":"https://"}]' };
  }
  if (task === 'research') {
    const a = leadWith(d.asset);
    return { json: true, prompt:
      'You are a senior BDR for a marketing agency. You never send templates. You study one prospect, make something useful for them, and use it to start a real conversation.\n\n' +
      agencyBlock(d.intake) + assetBlock(d.asset) + tag('voice_samples', s(d.intake?.voice, 6000) || '(none given)' + (d.brief?.voice ? ` The agency sounds like this: ${s(d.brief.voice, 300)}` : '')) + prospectBlocks(d.prospect) + historyBlock(d.prospect) +
      '\nFirst, study the material. You may search the web up to twice for something recent and public about this company (a launch, a hire, an expansion, an award). Use it only if it is clearly this company and genuinely relevant.\n\n' +
      'Then:\n1. finding: the single clearest, most useful thing you can show this prospect that fits the value idea. It must be checkable in the prospect material. evidence is the exact words it rests on, copied character for character from the material, under 20 words.\n' +
      '2. gift: one sentence naming exactly what you made for them, in terms of their business.\n' +
      '3. signal: something recent from your search with its URL, or leave both empty.\n' +
      '4. A sequence of touches that each stand on their own and each give something.\n\n' +
      'The touches:\n' +
      (isWarm(d.prospect) ? `- email1 (day 0): opens with the real connection in one sentence, then the finding and why it matters to someone in their role, and offers the finished ${a.name}. Under 100 words. Ends on one easy question.\n` +
      '- dm1 (day 3): a LinkedIn message, the way you would write to someone you know. Under 50 words. Gives one useful detail from the piece and asks if they want the rest.\n' +
      '- email2 (day 6): one new observation or idea that was not in email1. Under 80 words.\n' +
      '- call (day 8): what to say in the first 20 seconds of a phone call: who you are and how you know each other, the one thing you noticed, and a question. Written to be spoken.\n' +
      '- email3 (day 14): a short, gracious note that leaves them with the finding and the door open. Under 55 words.\n' +
      '- Leave note and dm2 empty.\n\n'
      : `- email1 (day 0): states the finding within the first two sentences, makes clear why it matters to someone in their role, and offers the finished ${a.name}. Under 100 words. Ends on one easy question.\n` +
      '- note (day 0): a LinkedIn connection note. Under 180 characters including spaces. One specific thing about their company. No pitch, no link.\n' +
      '- dm1 (day 2): a LinkedIn message for after they accept. Conversational, under 60 words, gives one useful detail from the piece and asks if they want the rest.\n' +
      '- email2 (day 4): one new observation or idea that was not in email1. Under 80 words.\n' +
      '- call (day 5): what to say in the first 20 seconds of a phone call: who you are, the one thing you noticed, and a question. Written to be spoken.\n' +
      '- dm2 (day 7): under 45 words. Hands them one small thing they can use today.\n' +
      '- email3 (day 10): a short, gracious close of the loop that leaves them with the finding. Under 55 words.\n\n') +
      'Rules:\n' + (isWarm(d.prospect) ? WARM_RULES : '') +
      '- Write to one person. If a sentence could be sent to a hundred companies unchanged, rewrite it.\n' +
      '- Never invent facts, numbers, rankings, results, clients or compliments. If the material does not support a real finding, set "enough" to false, say in "missing" what the agency should add, and leave the rest empty.\n' +
      '- Show the problem. Do not hand over the whole fix.\n' +
      '- Do not mention that you looked at their LinkedIn profile, their headline, or how long they have been in the job.\n' +
      '- Match the voice samples in rhythm and word choice. With no samples, write plain, warm and direct, the way one professional writes to another.\n' +
      '- Greet by first name if given, otherwise "Hi there". Sign emails with the sender\'s first name. Mention proof only if the agency\'s proof contains it.\n' +
      '- Never write "just bumping this", "circling back", "I hope this finds you well", "quick question" as a subject, or anything about being impressed.\n' +
      '- Subjects: two to six words, lower key, about them.\n' + STYLE +
      '\nReply with only a JSON object in this shape:\n' +
      '{"enough":true,"missing":"","finding":{"headline":"one sentence","evidence":"exact words from the material","whyItMatters":"one sentence"},"gift":"","signal":{"text":"","url":""},"email1":{"subject":"","body":""},"note":"","dm1":"","email2":{"subject":"","body":""},"call":"","dm2":"","email3":{"subject":"","body":""}}' };
  }
  if (task === 'rewrite') {
    const limits: Record<string, string> = { email: 'under 100 words, with a subject of two to six words', linkedin_note: 'under 180 characters including spaces, no link, no pitch', linkedin_dm: 'under 60 words', call: 'what to say in the first 20 seconds, written to be spoken' };
    const f = d.finding ?? {}, ch = s(d.channel, 20);
    return { json: true, prompt:
      'You are a senior BDR for a marketing agency. Say this one message a different way.\n\n' + agencyBlock(d.intake) + assetBlock(d.asset) +
      tag('voice_samples', s(d.intake?.voice, 6000) || '(none given)') + prospectBlocks({ ...d.prospect, material: s(d.prospect?.material, 6000) }) + historyBlock(d.prospect) +
      tag('what_we_found', `${s(f.headline, 500)}\nTheir words: ${s(f.evidence, 500)}\nWhy it matters: ${s(f.whyItMatters, 500)}`) +
      tag('current_message', (d.subject ? `Subject: ${s(d.subject, 200)}\n` : '') + s(d.body, 3000)) +
      (s(d.how).trim() ? tag('what_the_sender_wants_changed', s(d.how, 500)) : '') +
      `\nThis is a ${ch.replace(/_/g, ' ')} message, ${limits[ch] ?? limits.email}. Keep the same purpose and the same facts, but open differently and change the rhythm so it does not read like an edit of the first. ` +
      (isWarm(d.prospect) ? 'They already know each other, so keep it familiar and never invent a shared memory. ' : '') + 'Do not add any fact, number, result or compliment that is not above. Do not mention looking at their LinkedIn profile. Never write "just bumping this", "circling back" or "I hope this finds you well".\n' + STYLE +
      '\nReply with only a JSON object in this shape:\n{"subject":"","body":""}' };
  }
  if (task === 'asset') {
    const a = leadWith(d.asset);
    const f = d.finding ?? {};
    return { json: true, prompt:
      `Write a one-page "${a.name}" that a marketing agency will send to a prospect who replied to its outreach. Work only from the material below.\n\n` +
      agencyBlock(d.intake) + assetBlock(d.asset) + prospectBlocks(d.prospect) +
      tag('finding', `Headline: ${s(f.headline, 500)}\nEvidence: ${s(f.evidence, 500)}\nWhy it matters: ${s(f.whyItMatters, 500)}`) +
      '\nRules:\n- About 300 words in total, written to the prospect as "you".\n- Three or four short sections, following the outline if there is one. Show clearly what is there now and why it costs them. Describe the direction of a fix, but leave the full fix for a conversation.\n' +
      '- Quote the prospect\'s own words where it helps. Never invent numbers, rankings, results or facts that are not in the material.\n- End with one simple next step: a short call with the agency.\n' + STYLE +
      '\nReply with only a JSON object in this shape:\n{"title":"","intro":"two sentences","sections":[{"heading":"","body":""}],"nextStep":"one or two sentences"}' };
  }
  if (task === 'recap') {
    const done = Array.isArray(d.done) ? d.done.slice(0, 10).map((t: unknown) => s(t, 120)).join('; ') : '';
    return { json: false, prompt:
      'Write a short recap email from an onboarding coach to an agency owner after their kickoff call for an outreach program. Use only the facts below.\n\n' +
      agencyBlock(d.intake) + (d.asset?.id ? assetBlock(d.asset) : '') +
      tag('coach_notes', s(d.coachNotes, 8000) || '(none)') + tag('done_so_far', done || '(nothing ticked yet)') +
      `\nCover, in this order: who we agreed to target, the value asset each prospect will get and why, what the coach still needs from them, and what happens next (a test batch of 5 prospects, then ${WEEK_TARGET} a week with a short weekly review).\n` +
      'Under 180 words. Short paragraphs. Greet them by their first name if known. End with "[Your name]" as the sign-off. Reply with the email text only.\n' + STYLE };
  }
  return null;
}

export function parseJson(text: string): Any {
  const attempts = [text];
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) attempts.push(fence[1]);
  const first = text.search(/[\[{]/), last = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (first >= 0 && last > first) attempts.push(text.slice(first, last + 1));
  for (const t of attempts) { try { return JSON.parse(t); } catch { /* next */ } }
  return null;
}

export function shape(task: string, r: Any, d: Any = {}): Any {
  if (!r || typeof r !== 'object') return null;
  if (task === 'brief') {
    const a = r.answers ?? {}, answers: Record<string, string> = {};
    for (const k of ANSWER_KEYS) answers[k] = s(a[k], k === 'agency' ? 120 : k === 'sender' ? 60 : 700).trim();
    const customerTypes = list(r.customerTypes).slice(0, 4)
      .map((c) => ({ name: s(c?.name, 120).trim(), ideal: s(c?.ideal, 500).trim(), problem: s(c?.problem, 400).trim() })).filter((c) => c.name);
    const brief = {
      summary: s(r.summary, 700).trim(),
      offers: list(r.offers).slice(0, 5).map((o) => ({ name: s(o?.name, 120).trim(), detail: s(o?.detail, 300).trim() })).filter((o) => o.name),
      customerTypes,
      proof: list(r.proof).slice(0, 6).map((x) => ({ claim: s(x?.claim, 400).trim(), source: safeUrl(x?.source)?.href ?? '' })).filter((x) => x.claim && x.source),
      voice: s(r.voice, 300).trim(),
    };
    if (!answers.agency && !answers.sells && !brief.summary) return null;
    const gaps = list(r.gaps).filter((g) => GAP_KEYS.includes(g?.field) && s(g?.question).trim()).slice(0, 3)
      .map((g) => ({ field: g.field, question: s(g.question, 240).trim() }));
    return { answers, brief: { ...brief, gaps } };
  }
  if (task === 'plays') {
    const rows = list(Array.isArray(r) ? r : r.ideas).map((x) => ({
      name: s(x?.name, 100).trim(), deliverable: s(x?.deliverable, 500).trim(), problem: s(x?.problem, 350).trim(), why: s(x?.why, 500).trim(),
      lookFor: list(x?.lookFor).slice(0, 4).map((t) => s(t, 200).trim()).filter(Boolean), openingAngle: s(x?.openingAngle, 350).trim(), sample: s(x?.sample, 500).trim(),
      conversation: s(x?.conversation, 350).trim(), question: s(x?.question, 250).trim(), outline: list(x?.outline).slice(0, 5).map((t) => s(t, 120).trim()).filter(Boolean),
    })).filter((x) => x.name && x.deliverable).slice(0, 3);
    return rows.length ? rows : null;
  }
  if (task === 'target') {
    const pick = (v: unknown, from: string[]) => list(v).filter((x) => from.includes(x)).slice(0, 8);
    const words = (v: unknown, n: number) => list(v).map((t) => s(t, 80).trim()).filter(Boolean).slice(0, n);
    const t = { titles: words(r.titles, 8), industries: pick(r.industries, INDUSTRIES), linkedinIndustries: words(r.linkedinIndustries, 4), sizes: pick(r.sizes, SIZES),
      countries: words(r.countries, 6), states: words(r.states, 10), excludeIndustries: pick(r.excludeIndustries, INDUSTRIES), summary: s(r.summary, 300).trim() };
    return t.titles.length ? t : null;
  }
  if (task === 'score') {
    return list(Array.isArray(r) ? r : r.people).map((x) => ({ n: Math.round(Number(x?.n)) || 0, fitScore: Math.max(0, Math.min(100, Math.round(Number(x?.fitScore) || 0))), why: s(x?.why, 400).trim() }));
  }
  if (task === 'rewrite') {
    const body = s(r.body, 3000).trim();
    return body ? { subject: s(r.subject, 200).trim(), body } : null;
  }
  if (task === 'polish') {
    const answer = s(r.answer, 700).trim(), missing = s(r.missing, 300).trim();
    if (!answer && !missing) return null;
    return { answer, note: s(r.note, 300).trim(), missing };
  }
  if (task === 'find') {
    if (!Array.isArray(r)) return Array.isArray(r?.companies) ? shape(task, r.companies) : null;
    return r.slice(0, 20).map((x: Any) => ({
      company: s(x?.company, 200).trim(), url: s(x?.url, 300).trim(), location: s(x?.location, 120).trim(),
      why: s(x?.why, 600).trim(), fitScore: Math.max(0, Math.min(100, Math.round(Number(x?.fitScore) || 0))),
      contact: s(x?.contact, 120).trim(), role: s(x?.role, 120).trim(), sourceUrl: s(x?.sourceUrl, 500).trim(),
    })).filter((x: Any) => x.company && x.url);
  }
  if (task === 'research') {
    const f = r.finding ?? {};
    const mail = (x: Any, day: number) => ({ channel: 'email', day, subject: s(x?.subject, 200).trim(), body: s(x?.body, 3000).trim() });
    const say = (channel: string, x: unknown, day: number) => ({ channel, day, subject: '', body: s(x, 1500).trim() });
    const warm = isWarm(d.prospect);
    const sequence = (warm ? [mail(r.email1, 0), say('linkedin_dm', r.dm1, 3), mail(r.email2, 6), say('call', r.call, 8), mail(r.email3, 14)] : [mail(r.email1, 0), say('linkedin_note', r.note, 0), say('linkedin_dm', r.dm1, 2), mail(r.email2, 4), say('call', r.call, 5), say('linkedin_dm', r.dm2, 7), mail(r.email3, 10)])
      .filter((t) => t.body);
    if (r.enough === false || !s(f.headline).trim() || sequence.filter((t) => t.channel === 'email').length < 2) {
      return { enough: false, missing: s(r.missing, 1000) || 'There was not enough in the material for a real finding. Paste more of their page.' };
    }
    const url = safeUrl(r.signal?.url)?.href ?? '';
    return {
      enough: true,
      finding: { headline: s(f.headline, 500), evidence: s(f.evidence, 500), whyItMatters: s(f.whyItMatters, 500), gift: s(r.gift, 400).trim(),
        signal: url && s(r.signal?.text).trim() ? { text: s(r.signal.text, 400).trim(), url } : null },
      sequence,
    };
  }
  if (task === 'asset') {
    if (!Array.isArray(r.sections) || !r.sections.length) return null;
    return {
      title: s(r.title, 200), intro: s(r.intro, 800), nextStep: s(r.nextStep, 500),
      sections: r.sections.slice(0, 6).map((x: Any) => ({ heading: s(x?.heading, 200), body: s(x?.body, 2000) })),
    };
  }
  return null;
}
