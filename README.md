# Pipeline Reps

The outbound system for marketing agencies: a landing page and the app behind it.

| Path | What it is |
| --- | --- |
| `index.html` | The public landing page. Its buttons and "Sign in" link go to the app. |
| `playbook/` | The $27 guide: its sales page, `thanks/`, where buyers download it, and `unsubscribe/`, for the emails that follow. |
| `privacy/` | The privacy policy. |
| `app/` | The app: magic-link sign-in, one free idea, Stripe plans, admin, and the workspace tools (setup that researches the agency from its website and invents a value idea for its type of customer; people you already know, pasted or imported, with how you know them; new people found through Moltsets or web search, up to 25 a week, on the plans that include them; a custom sequence for each one across email, LinkedIn and phone; one-page pieces; tracker). Plain HTML and JavaScript, no build step. |
| `app/config.js` | The Supabase Project URL and publishable key. The only settings that live in this repository. |
| `supabase/migrations/` | The database: tables, row-level security, approval and usage-limit functions. |
| `supabase/functions/` | Server functions: `ai` (research, ideas, people search and writing, with its prompts in `prompts.ts`), `create-checkout`, `billing-portal`, `stripe-webhook`, `notify` (request and approval emails), `playbook` (saves sales-page entries, delivers the guide, sends the emails that follow it). |
| `SETUP.md` | Step-by-step setup for Supabase, email sending, Claude, Stripe and going live. |

GitHub Pages serves `index.html` and `app/` straight from the `main` branch.

## How access works

1. Someone signs in with their email (link or 6-digit code). That creates a **pending** profile, and me@tylerpigott.com gets an email. They get one free idea.
2. They choose a plan and pay through Stripe Checkout. The Stripe webhook switches their access on right away.
3. Admins, and anyone given free access in the **Admin** tab, get in without paying. An admin can also turn someone away there.

The AI prompts live in the `ai` function, never in the browser, so the Claude API key can only be used for the app's own tasks, and each person has a daily cap.

## Before this goes live

See the end of `SETUP.md`. In short: live Stripe keys, your own email sender, and the landing page's placeholders (company name, terms).
