// The emails that follow the $27 guide. Day 0 delivers it; days 1, 2, 3 and 5 go
// out from the hourly run. Change the words here, then deploy the playbook function.
//
// Bodies are plain text with a little Markdown: **bold**, [links](https://...),
// "> " quotes, and "1. " or "- " lists. Leave a blank line between blocks. {{name}}
// becomes " Sam", or nothing when we don't have a first name. {{download}} is the
// buyer's download page.

export const EMAILS: Record<number, { subject: string; preview: string; body: string }> = {
  0: {
    subject: 'Your Warm List Playbook (start here)',
    preview: 'Your download is inside, plus one thing to do today.',
    body: `Hi{{name}},

Your guide is ready:

**[Download The Warm List Playbook]({{download}})**

I'm glad you picked it up. You don't have to read the whole thing today. Do this first.

Write down five people who already know your name, one of each:

1. A past client who was happy, then went quiet
2. An old proposal that never got an answer
3. A good conversation you meant to follow up on
4. Someone you met at an event and liked
5. A partner who used to send you work

Now start with the past client. Turn to message 3 in the guide, "How did it turn out?" It's the easiest one in there to send. Take a fresh look at the work you did together, change my words until they sound like you, and send it today.

That's your first rep. The guide shows you how to turn it into 15 minutes a day.

Tomorrow I'll show you the quickest way to get a message ignored, so you can skip it.

You've got this,

Tyler

P.S. Once it's sent, hit reply and tell me how it felt. I'd love to hear.`,
  },
  1: {
    subject: 'They can smell a template',
    preview: 'Two messages. One gets deleted.',
    body: `Hi{{name}},

You've gotten this email. Probably this week.

> Hi {First Name},
>
> I hope this finds you well. I came across {Company} and was so impressed by what you're doing in the {Industry} space.
>
> We help businesses like yours drive growth with results-driven marketing.
>
> Do you have 15 minutes this week?

It could be from anyone, to anyone. You can smell it, and so can the people on your list.

Now read this one. Marcus is made up, but the message is the kind I want you to send:

> Hi Marcus,
>
> I walked through booking a first visit on your site, the way a new patient would. It ends at "Contact us for availability," with no times to pick from.
>
> I wrote up the whole trip on one page, with the two spots where a patient is most likely to give up.
>
> Want to see it?

That one only works for Marcus. Somebody looked, found something useful, and offered to hand it over.

So here's the test. Before you hit send, swap in a different person's name. If the message still makes sense, it's a template. Go find one thing that's only true for them.

Try it on the next name on your list today. Open their website, act like one of their customers, and write down the first place you get stuck.

There's your message.

You don't have to build the page first, either. Say "I can put it on one page," and make it when they say yes.

Tyler

P.S. Want to see one made for your agency? [Enter your website and your first idea is free](https://pipelinereps.com/#site).`,
  },
  2: {
    subject: 'Why the reps stop',
    preview: 'A big client lands, and then this happens.',
    body: `Hi{{name}},

Here's a pattern I keep seeing with agencies.

A big client lands. Everyone's heads down, so nobody's selling. The project ends, the pipeline is empty, and you scramble. Then it starts over.

I call it the revenue rollercoaster. The way off is a little outreach every day, even when you're busy.

So why do good people stop? I don't think it's discipline. I think it's the prep.

Sending a message is quick. Finding something true to say about each person takes longer. Then there's the page to make when they say yes, and remembering who's due for a follow-up. When client work picks up, that's what gets skipped.

Time yourself on one new person today, from first look to sent. Then turn to page 21 of the guide and do the math for a whole week. That's the number that has to compete with client work.

Two things that help:

1. **Do it before you open your inbox.** Once client work starts, your 15 minutes are gone.
2. **Shrink it before you skip it.** On a packed day, send one. One keeps the habit alive.

Start with tomorrow. Put 15 minutes on your calendar right now, before the day fills up.

I'm cheering for you,

Tyler

P.S. That prep is the reason I built Pipeline Reps. It comes up with the idea, writes the messages, and makes the one-pager. You read it, change what you want, and send it yourself. [See your first idea free](https://pipelinereps.com/#site).`,
  },
  3: {
    subject: "I'd like to make you something",
    preview: 'All it needs is your website.',
    body: `Hi{{name}},

The hardest part of a warm message is having something useful to offer. So let me help you with one.

Go to Pipeline Reps and enter your agency's website. Here's what happens:

1. It reads your site and works out who you serve best.
2. It comes up with something useful you could send those people.
3. It shows you how many people fit.

**[Show me what to send](https://pipelinereps.com/#site)**

It's free, there's no card, and the idea is yours to keep. You'll just need your work email.

Then put it to work. Look at your warm list, find one person the idea fits, and send it to them today. That's your rep for the day, with the hard part already done.

If you like how that feels, Pipeline Reps can do it for the rest of your list too. If not, you've still got a good idea and a reason to write to someone.

Tyler

P.S. If the idea misses, reply and tell me why. That helps me make it better.`,
  },
  5: {
    subject: 'The math on one new client',
    preview: 'Plain arithmetic, not a promise.',
    body: `Hi{{name}},

Let's do some quick math.

Say your average project is $12,000. One new client would cover:

- **40 months** of Work your list, at $300 a month
- **24 months** of Fill your list, at $500 a month
- **8 months** of Work it with me, at $1,500 a month

That's arithmetic, not a promise. You still have to win the work, and that's the part you're good at. Run it with your own number.

If you've been building your warm list this week, start with **Work your list**. You bring the names and how you know each one. Every day, Pipeline Reps tells you who to write to next, with the message ready and a one-pager to send when they say yes. You read it, change it, and send it from your own Gmail and LinkedIn.

When your list runs low, Fill your list adds up to 25 new people a week who fit. If you'd like me in your corner, Work it with me adds a kickoff call and a weekly group call.

**[Pick where you want to start](https://pipelinereps.com/#pricing)**

It's month to month and you can cancel any time. I'd ask you to come in planning to stick with it, though. One good month won't do it. A little every day will do a lot more for you.

And if now's not the time, keep going with the guide. Fifteen minutes a day, Monday to Friday, follow-ups first. I believe in you either way.

Tyler

P.S. Haven't grabbed your free idea yet? [Start there](https://pipelinereps.com/#site). No card needed.`,
  },
};

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LINK = /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
const inline = (s: string) => escapeHtml(s)
  .replace(LINK, '<a href="$2" style="color:#0E6A48">$1</a>')
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

function blockHtml(block: string): string {
  const lines = block.split('\n');
  if (lines.every((l) => l.startsWith('>'))) {
    const inner = lines.map((l) => l.replace(/^> ?/, '')).join('\n').split(/\n{2,}/).map(blockHtml).join('');
    return `<blockquote style="margin:16px 0;padding:2px 0 2px 16px;border-left:3px solid #EBCF86">${inner}</blockquote>`;
  }
  const list = lines.every((l) => /^\d+\. /.test(l)) ? 'ol' : lines.every((l) => l.startsWith('- ')) ? 'ul' : null;
  if (list) return `<${list}>${lines.map((l) => `<li>${inline(l.replace(/^(\d+\.|-) /, ''))}</li>`).join('')}</${list}>`;
  return `<p>${inline(block)}</p>`;
}

export function render(day: number, v: { firstName?: string | null; download?: string; unsubscribe: string; address?: string | null }) {
  const { subject, preview, body } = EMAILS[day];
  const name = v.firstName ? ` ${v.firstName.replace(/[[\]*\n]/g, '')}` : '';
  const filled = body.replaceAll('{{name}}', () => name).replaceAll('{{download}}', () => v.download ?? '');
  const why = "You're getting this because you bought The Warm List Playbook.";
  const from = `Pipeline Reps is a product of Lone Fir Consulting LLC. ${v.address?.trim() || '[Mailing address goes here]'}`;
  return {
    subject,
    text: `${filled.replace(LINK, '$1: $2').replace(/\*\*/g, '')}\n\n--\n${why}\nUnsubscribe: ${v.unsubscribe}\n${from}\n`,
    html: `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preview)}</div>` +
      `<div style="max-width:600px;font:16px/1.6 Arial,sans-serif;color:#10261D">${filled.split(/\n{2,}/).map(blockHtml).join('')}` +
      `<p style="margin-top:36px;padding-top:16px;border-top:1px solid #ddd;font-size:13px;color:#55675E">${why} ` +
      `<a href="${escapeHtml(v.unsubscribe)}" style="color:#55675E">Unsubscribe</a><br>${escapeHtml(from)}</p></div>`,
  };
}
