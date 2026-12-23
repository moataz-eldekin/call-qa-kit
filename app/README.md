# Front-desk call QA app

The Next.js app for the [Front-desk Call QA Kit](../README.md).

## Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. Without a Sully key the app runs in **demo mode**: the 8 sample calls use saved words and replies from a live run, and no Sully request is sent. Your own recordings need keys.

| Variable | What it does |
|---|---|
| `SULLY_ACCOUNT_ID`, `SULLY_API_KEY` | Your Sully API credentials from [dashboard.api.sully.ai](https://dashboard.api.sully.ai). Leave the key empty for demo mode. |
| `SULLY_API_BASE_URL` | `https://api.sully.ai` |
| `SESSION_SECRET` | Signs the session cookie. Use `openssl rand -hex 32`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The admin account created on first run. |

## Logins

| Role | Default login | Can do |
|---|---|---|
| Admin | `admin@example.com` / `change-me` | Manage people and checklists, read every call (no changes to a review) |
| Supervisor | `supervisor@example.com` / `change-me` | Add calls, fix speakers, confirm items, finish reviews, edit checklists |
| Front-desk staff | `maya@example.com`, `owen@example.com` / `change-me` | Read their own finished reviews and reply. They never see a draft or another person's review |

Change these passwords before anyone else can reach the app.

## Test it

```bash
npm test
```

Offline, with no keys and no cost: lines and evidence, what the code accepts from M1 (`tests/evidence.ts`), drafts, totals, exports, order and roles (`tests/status.ts`), the store with many saves at the same time and all 8 samples from start to finish (`tests/store.ts`), one-sided calls and failed deletes with a fake Sully (`tests/sully.ts`), and the sample files and the wording (`tests/samples.ts`).

```bash
npx tsx scripts/eval.ts practice --name my-replay --replay    # saved replies, $0
npx tsx scripts/eval.ts practice --name my-run                # live M1, about 10 cents
```

`npx tsx scripts/urgent.ts` asks only the urgent question for the practice calls, with and without the sides (live, about 2 cents).

The live eval reads the keys from the environment. It exits with code 1 when the pass mark is missed.

## Change the prompts

The three requests are in `lib/assess.ts`. The saved replies for demo mode are found by a hash of the whole request, so **any change to a prompt or to a sample's checklist breaks the demo replies**. Record them again with `--save-replies` on the practice set, and write the new run in `../docs/TESTING.md`. Do not tune on the held-back calls. They have been used once, so write new ones if you change the prompts.

## Where things are

| Path | What it is |
|---|---|
| `lib/sully.ts` | The Sully client: transcribe (create, read, delete) and M1. No automatic retries |
| `lib/lines.ts` | Words to numbered lines. `evidence()` is the only way a line reaches a page |
| `lib/assess.ts` | The M1 requests, and the checks on every reply |
| `lib/pipeline.ts` | One run, and everything a person can do to a call. All of it runs inside the store's lock |
| `lib/review.ts` | Draft or final, the total, the order of the list, who may see a call |
| `lib/output.ts` | Text, CSV and JSON. Drafts say so in every row and in the file name |
| `lib/team.ts` | The counts on the team page |
| `lib/store.ts` | JSON files in `data/`, with a lock and safe writes. The only file to change for a real database |
| `lib/live.ts` | Reads a page's data again when it opens, comes back or gets the focus. No result is shown before that |
| `lib/drafts.ts` | Typed text that is not saved yet, kept in the browser tab |
| `components/call/` | The review page |
| `config/` | The three checklists the app starts with, and the clinic name on the print |
