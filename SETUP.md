# Setting up the Pipeline Reps app

This turns on the app at `/app/`: sign-in, one free idea per person, Stripe subscriptions and the AI writing. Plan on about an hour, mostly waiting on account sign-ups. Do it all in **test mode** first; the last section covers going live.

Placeholders in this guide:

- `YOUR-PROJECT-REF`: the code in your Supabase project URL, e.g. `abcd1234efgh` in `https://abcd1234efgh.supabase.co`
- `APP_URL`: `https://pipelinereps.com/app/`

Keys go into the Supabase and Stripe dashboards yourself. Never paste a secret key into chat, email or this repository. The only two values that belong in the repository are the Supabase Project URL and **publishable** key, in `app/config.js`.

---

## 1. Create the Supabase project

1. Sign up at [supabase.com](https://supabase.com) and click **New project**. Pick a region near your customers and save the database password somewhere safe.
2. When it's ready, open **Project Settings > API Keys** and note:
   - the **Project URL**
   - the **publishable key** (starts `sb_publishable_`; older projects call it the `anon` key)

The free plan pauses projects after a stretch with no activity, so move to a paid plan before real customers rely on it.

## 2. Create the database (row-level security included)

1. Open **SQL Editor > New query**.
2. Run each file in `supabase/migrations/` from this repository, oldest first: paste the whole file and click **Run**. Each one should finish with "Success. No rows returned".
3. Check row-level security is on: open **Table Editor**. `profiles`, `workspaces`, `prospects` and `ai_usage` should each show RLS as enabled. **Advisors > Security Advisor** should show no "RLS disabled" warnings for these tables.

What RLS does here: each person can only read and change their own workspaces and prospects; people can read their own profile but can't change their approval or plan; only admins can see everyone's profile, and only through the `admin_set_access` function; the AI usage counter is server-only.

## 3. Sign-in settings

1. **Authentication > URL Configuration**
   - **Site URL:** `APP_URL`
   - **Redirect URLs:** add `APP_URL`
2. **Authentication > Sign In / Providers > Email:** leave Email enabled. Password sign-in isn't used.
3. **Authentication > Emails > Templates.** The app accepts either the link or the 6-digit code, so put both in the **Magic link** template *and* the **Confirm signup** template (new people get the second one). For example:

   Subject: `Your Pipeline Reps sign-in`

   ```html
   <h2>Sign in to Pipeline Reps</h2>
   <p><a href="{{ .ConfirmationURL }}">Click here to sign in</a></p>
   <p>Or enter this code in the app: <strong>{{ .Token }}</strong></p>
   <p>If you didn't ask for this, you can ignore this email.</p>
   ```

## 4. Email sending (needed before anyone else can sign in)

Supabase's built-in email only delivers to members of your Supabase team and is heavily rate limited, so customers won't get their sign-in emails until you add your own sender. Using [Resend](https://resend.com) as an example:

1. Sign up at Resend, add a domain you own (a subdomain like `mail.yourdomain.com` keeps it separate from your normal email) and add the DNS records it shows you.
2. Create an API key.
3. In Supabase, **Authentication > Emails > SMTP Settings**, turn on **Enable custom SMTP** and enter:
   - Sender email: an address on that domain, e.g. `hello@mail.yourdomain.com`; sender name: `Pipeline Reps`
   - Host `smtp.resend.com`, port `465`, username `resend`, password: your Resend API key
4. Save. Supabase checks the connection when you save.

Until this is done you can still sign in yourself, as long as your email is a member of your Supabase organization.

### Notification emails

Two emails go out through the same Resend account, each at most once per person:

- To **me@tylerpigott.com** when someone new signs up, with a link to the Admin tab.
- To **the person** when you give them free access in the Admin tab, with a link to sign in. Replies go to me@tylerpigott.com.

Changing access directly in SQL doesn't send the welcome email; use the Admin tab.

## 5. Make yourself the admin

1. Connect the app first (section 9) so you can open it, then sign in at `APP_URL` with your email. You'll land on "See your first idea free".
2. In **SQL Editor**, run (with your email):

   ```sql
   update public.profiles set is_admin = true, status = 'approved' where email = 'you@yourdomain.com';
   ```

3. Refresh the app. You now have an **Admin** tab, where you can give testers free access or turn people away.

## 6. Claude API key

1. Sign up at [console.anthropic.com](https://console.anthropic.com), add billing and create an **API key**.
2. Set a monthly **spend limit** in the console so a bug can never run up a surprise bill. The app also caps each person at 150 writing calls a day (change it with `AI_DAILY_LIMIT` below).

## 7. Stripe (test mode)

Keep the **Test mode** switch on for all of this.

1. **Settings > Tax:** add your head office address. Checkout turns on Stripe Tax, and it won't open until this is saved. Stripe Tax only collects in places where you add a **registration**, so add one for each state or country where you're registered to collect.
2. **Product catalog > Add product**, three times. Prices are tax exclusive (tax is added on top):
   - "Pipeline Reps: Work your list", recurring, **$300 per month**, tax code `txcd_10103001` (SaaS, business use)
   - "Pipeline Reps: Fill your list", recurring, **$500 per month**, tax code `txcd_10103001`. On its price, set the **lookup key** to `pipeline_reps_leads`, which is how the app finds it
   - "Pipeline Reps: Work it with me", recurring, **$1,500 per month**, tax code `txcd_20060045` (Training services, live virtual)

   Open each product and copy its **price ID** (starts `price_`).
3. **Developers > API keys:** copy the **Secret key** (`sk_test_...`).
4. **Settings > Billing > Customer portal:** activate it and allow customers to update payment methods, cancel, and switch between the three products.
5. **Developers > Webhooks > Add endpoint:**
   - URL: `https://YOUR-PROJECT-REF.supabase.co/functions/v1/stripe-webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
   - After saving, copy the **Signing secret** (`whsec_...`).

Stripe will ask for a privacy policy and terms before you take live payments, so fill in the footer placeholders on the landing page before going live.

## 8. Server functions

### Secrets

In Supabase, **Edge Functions > Secrets**, add:

| Name | Value |
| --- | --- |
| `ANTHROPIC_API_KEY` | your Claude API key |
| `MOLTSETS_API_KEY` | optional, from app.moltsets.com > **API keys**. Turns on people search: names, titles, LinkedIn and checked work emails. Without it, the weekly search finds companies from the web |
| `STRIPE_SECRET_KEY` | `sk_test_...` |
| `STRIPE_PRICE_APP` | the $300 price ID |
| `STRIPE_PRICE_LEADS` | optional, the $500 price ID. Leave it out and the app finds the price by its lookup key |
| `STRIPE_PRICE_COACHING` | the $1,500 price ID |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` |
| `APP_URL` | `APP_URL` |
| `ALLOWED_ORIGIN` | `https://pipelinereps.com` (optional, locks the functions to your site) |
| `AI_DAILY_LIMIT` | optional, defaults to `150` |
| `FREE_IDEA_DAILY_LIMIT` | optional, defaults to `40`. How many free first ideas the app gives out per day, across everyone. Each person gets one, ever. |
| `ANTHROPIC_MODEL` | optional, defaults to `claude-sonnet-5-5` |
| `RESEND_API_KEY` | your Resend API key from step 4 (sends the two notification emails) |
| `NOTIFY_FROM` | the sender for those emails, on your verified Resend domain, e.g. `Pipeline Reps <hello@mail.tylerpigott.com>` |
| `ADMIN_EMAIL` | optional, who hears about new requests, defaults to `me@tylerpigott.com` |

Supabase gives the functions your project URL and secret key automatically.

### Deploy the six functions

**From the dashboard:** **Edge Functions > Deploy a new function > Via Editor**. Create each one with exactly these names, paste the matching file from this repository, and click **Deploy**:

| Function name | File |
| --- | --- |
| `ai` | `supabase/functions/ai/index.ts`, plus `lib.ts` and `prompts.ts` from the same folder |
| `create-checkout` | `supabase/functions/create-checkout/index.ts` |
| `billing-portal` | `supabase/functions/billing-portal/index.ts` |
| `stripe-webhook` | `supabase/functions/stripe-webhook/index.ts` |
| `notify` | `supabase/functions/notify/index.ts` |
| `playbook` | `supabase/functions/playbook/index.ts`, plus `emails.ts` from the same folder |

Then open each function's settings and turn **Verify JWT off**. Each function checks the signed-in person itself (or, for the webhook, Stripe's signature), and the platform check would block the webhook entirely.

**Or with the command line,** from this repository's folder:

```sh
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase functions deploy
```

`supabase/config.toml` already turns JWT verification off for all six.

## 9. Connect the app

Edit `app/config.js` and fill in the Project URL and publishable key from step 1, then commit and push. (Or send me those two values, both safe to share, and I'll do it.) GitHub Pages republishes within a minute or two.

## 10. Test the whole flow

1. Open `APP_URL` in a private window and sign up with a second email address. You should land on "See your first idea free", and me@tylerpigott.com should get a "New sign-up" email.
2. In the private window, enter a website and press **Show me what to send**. You should get one idea, with buttons to start either plan.
3. Press **Do it with a group and a coach** and pay with Stripe's test card `4242 4242 4242 4242`, any future date and any CVC.
4. You come back to **Billing**, and within a few seconds it shows the plan. If it doesn't, check **Developers > Webhooks** in Stripe for a failed delivery, and **Edge Functions > stripe-webhook > Logs** in Supabase.
5. In **Setup**, enter a website and press **Research my company**. Check what it learned, pick an idea, and press **Find my first prospects**. On one of them press **Write their outreach**, then **Make their one-pager**.
6. In **Billing**, open **Manage billing** and cancel. The app should lock again and show the plans.

## The $27 guide

1. In Supabase, open **Storage > guides** (the migration creates it, private) and upload `The-Warm-List-Playbook.pdf` and `Warm-List-Tracker.pdf` with exactly those names. Never add them to this repository: it's public.
2. In Stripe, the product is "The Warm List Playbook", one time, **$27**. Its **Payment Link** needs:
   - metadata `plan` = `warm-list-playbook`, or the guide won't be delivered
   - cards only, so every payment clears right away
   - after payment, redirect to `https://pipelinereps.com/playbook/thanks/?session_id={CHECKOUT_SESSION_ID}`
3. Put the link in `SETTINGS.checkoutUrl` in `playbook/index.html`.
4. Everyone who starts checkout is in the `guide_orders` table. `paid_at` is filled in once they've paid.

To launch: do steps 2 and 3 again in live mode, once the app's own live keys and webhook are set (section 11), and remove the `noindex` line from `playbook/index.html`.

### The emails after the guide

Buyers get the guide on day 0, then follow-ups on days 1, 2, 3 and 5. The words are in `supabase/functions/playbook/emails.ts`. The database asks the `playbook` function every hour to send what's due, about the same time of day each person bought.

They're off until you turn them on, and until then buyers only get the plain delivery email. Someone stops getting them when they start a plan, get free access or unsubscribe. Day 3 is skipped if they already have their free idea. If they sign up for the app with an address they didn't use to buy, the emails can't tell, so they keep going until they unsubscribe.

In **SQL Editor**:

```sql
-- Try it on yourself first: buy the guide with this address (lowercase), then get
-- the next email about once an hour.
update public.guide_email_settings set test_emails = '{you@yourdomain.com}';

-- Turn it on for every new buyer. The mailing address is required.
update public.guide_email_settings set live = true, mailing_address = 'Your street, city, state, ZIP', test_emails = '{}';

-- Pause it.
update public.guide_email_settings set live = false;
```

`guide_email_people` shows who's in the sequence, and `guide_email_sends` shows what went out. People who bought before you turned it on aren't added. A refund doesn't stop the emails, so set `unsubscribed_at` on that person if you refund them.

## 11. Going live

1. In Stripe, switch to live mode and repeat step 7 (products, secret key, portal, webhook). Live mode has its own IDs and secrets.
2. Update the Supabase secrets `STRIPE_SECRET_KEY`, `STRIPE_PRICE_APP`, `STRIPE_PRICE_COACHING` and `STRIPE_WEBHOOK_SECRET` with the live values.
3. Fill in the landing page's remaining placeholders (company name, privacy policy, terms, why you built it).
4. Move Supabase to a paid plan so the project never pauses.
