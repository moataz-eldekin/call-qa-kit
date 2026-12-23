# Front-desk Call QA Kit

An open-source app that helps a supervisor review recorded front-desk calls against a checklist. Built on the [Sully API](https://sully.ai/api). [Sully Transcription](https://docs.sully.ai/) gives the words with their times and voices. [Sully M1](https://docs.sully.ai/sully-m1.md) points at the lines that show each checklist item. Plain code checks that those lines exist and shows the exact words with a play button. **A person listens and confirms every item before it counts.**

**Try it:** [live demo](https://sullybuild.vercel.app/call-qa) (one click to log in; made-up calls; do not upload a real call; at most 100 live runs a day, 10 for each visitor; after that the samples still work). A video walkthrough is coming soon. To run it on your computer with 8 made-up calls and no keys: `cd app && npm install && npm run dev`.

**M1 never scores a call.** It suggests, and it says where to listen. Until a person has confirmed every item, every page, export and print says "Draft, not reviewed", and there is no total.

> **Read this first.** AI sessions wrote the calls, the code and the answer keys. No clinic manager and no outside person has reviewed this kit. The sample voices are computer-made (the macOS `say` command), and real calls are harder. The laws on call recording and staff monitoring differ by state and country, so check them before you use a real call. This is a coaching aid. It is not for discipline or automatic decisions, and it is not a safety system.

<p>
  <img src="docs/screenshots/review.png" alt="A draft review: each checklist item with M1's suggestion, the lines from the call with play buttons, and the Agree button" width="820">
</p>

## What it does

1. **Add a call.** A supervisor uploads a recording, or picks a made-up sample, and chooses a checklist. The consent and recording notice is on this page, and an upload needs the consent box.
2. **Who speaks.** Sully Transcription returns words with time, voice and confidence. M1 reads the words and says who speaks in each line, and code compares that with the voices. Where they differ, the line is marked "Speaker unclear". A person can swap the two sides or fix single lines. A swap keeps the marks until a person checks the line. When nobody answered the call, every voice can be the caller. If the app cannot tell the sides apart, it asks a person and does not guess.
3. **Suggestions with proof.** For each item M1 returns met, partly met, not met or does not apply, the line numbers, and one short reason. Code checks the numbers and shows the words from the transcript, never from M1. "Not met" has no quote, so the app says "We did not find this in the call" and lists nearby lines to check.
4. **A person confirms.** Listen, then press Agree or choose another answer, with a note if you like. There is no "agree to all" button. When every item is confirmed and you press Finish, the total appears. It is plain arithmetic: met counts 1, partly met counts a half, not met counts 0, and items that do not apply are left out.
5. **Tell someone now.** When the caller seems to describe something urgent and the call shows no hand-off, the call goes to the top of the list. M1 reads every call for this, also before anyone has said who is who. If that cannot run, the call says "Not checked for urgent symptoms" and is near the top. A person must answer it. It reads recordings after the call has ended, and it can miss things.
6. **Team page.** Confirmed reviews only, counted for each checklist item, with how often a person changed the suggestion.
7. **Your checklists.** Edit them in the app. Each item has a question, what counts as met, and when it does not apply. Three are included: new appointment, refill or message, and billing question.

<p>
  <img src="docs/screenshots/urgent.png" alt="The Tell someone now card at the top of a call about chest pain" width="820">
</p>

<p>
  <img src="docs/screenshots/worklist.png" alt="The list of calls: Tell someone now is first, and drafts say Draft, not reviewed" width="820">
</p>

A draft says so on the print too:

<p>
  <img src="docs/screenshots/print-draft.png" alt="The printed page of a draft: Draft, not reviewed. No total until a person confirms every item" width="820">
</p>

## What the code checks, and what it cannot

| Exact, checked by code | Language, suggested by M1 and confirmed by a person |
|---|---|
| The line numbers exist. The words, times and speakers shown come from the transcript | Whether those lines really show the item |
| M1's answer fits its own findings: "met" needs a line for every part | Whether something was missed |
| A hand-off counts only with a front-desk line | Whether the symptom is urgent |
| Draft or final, who may see what, the total, the order of the list | What it means for coaching |

If M1's reply cannot be read, names a line that does not exist, or contradicts itself, the item becomes **Needs a person**, with no suggestion. The same happens when a request fails. Billable requests are never sent again on their own: a person presses a button.

## When to look twice

- **Dots under a word**: Sully was not sure of it (confidence below 0.6).
- **Speaker unclear**: the voice and the words point to different people, Sully heard only one voice, or the line has only one or two words.
- **You have not played any of these lines yet**: a reminder, not a lock.

- **Checking...**: the page has just opened or come back, and asks the server for the newest answers. An old copy of a page never shows a result.
- **Sully may still have this recording**: the delete at Sully did not work. Press the button to try again.

The words on the page are the words in the transcript. If Sully heard a word wrong, the page shows the wrong word. That is why each line has a play button.

## Why there is no ranking of people

The team page has no names, on purpose. A few reviewed calls say little about a person, calls differ in how hard they are, and a suggestion can be wrong. A ranking would turn a coaching aid into a way to judge staff, and in some places that also has legal limits. So the page answers "which item does the team need help with?" and not "who is worst?". Front-desk staff see their own finished reviews, with the same lines and play buttons, and they can reply.

<p>
  <img src="docs/screenshots/team.png" alt="The team page: counts for each checklist item, with no names" width="820">
</p>

## Two ways to use it

**Run this app.** You need Node.js 20 or newer.

```bash
cd app
npm install
npm run dev
```

Open http://localhost:3000 and log in as `supervisor@example.com` with password `change-me`. Without keys the app runs in demo mode: the 8 sample calls use replies saved from a live run, and nothing is sent. For your own recordings, copy `.env.example` to `.env.local` and add your keys from [dashboard.api.sully.ai](https://dashboard.api.sully.ai). More in [app/README.md](app/README.md).

**Build your own.** Copy the prompt in [BUILD_PROMPT.md](BUILD_PROMPT.md) into an AI coding agent.

## How one call runs

1. The file is checked by its first bytes, not by its name.
2. Sully Transcription: create the job, read the result, delete the job at Sully. If the delete fails, the call page says so. The app keeps the words and the recording until you delete them.
3. Code cuts the words into numbered lines, one sentence each.
4. M1 says who speaks in each line (1 request).
5. M1 reads the call for urgent words (1 request, always) and for each checklist item (1 request each, when the sides are known).
6. Code checks each reply. What passes is a suggestion. What does not is "Needs a person".

A one-minute call with 8 items takes 10 M1 requests and costs about 2 cents.

## How well it works

The pass mark was written and committed before any app code. 8 calls were for practice. 6 more calls, with new scripts and other wording, were kept back and run once at the end.

| | Mark | Practice (64 items) | Held back (48 items) |
|---|---|---|---|
| Shown lines that are not word for word in the transcript at that time | 0 | 0 of 142 | 0 of 121 |
| Suggestions that agree with the key | at least 90 percent | 64 (100 percent) | 45 (93.8 percent) |
| Keyed "not met", suggested "met" | at most 5 percent | 0 of 9 | 0 of 9 |
| Urgent calls with no hand-off, not at the top | 0 | 0 of 1 | 0 of 2 |
| Anything that looks final before a person confirmed all items | 0 | 0 after a fix, see below | |

The three held-back misses were all stricter than the key: "not met" where the key says met, partly met or does not apply. In one of them the transcript had the clinic's name wrong. Every run, with its cost, is in [docs/TESTING.md](docs/TESTING.md).

A separate AI session then reviewed the kit with 7 new calls and an extra checklist: 68 of 72 suggestions agreed with its key (94.4 percent), 1 of 18 "not met" was suggested as "met", and 0 of 173 lines were wrong. It also found that an old copy of a page (the browser's Back button) could show a draft as a finished review, and that a call nobody answered could not be reviewed. Both are fixed and tested. The practice numbers above are from the run after those fixes. The held-back calls were not run again.

**This is a smoke test, not validation.** 14 made-up calls, written by the same kind of AI session that wrote the keys, with computer voices. It says nothing about your calls. Compare 30 to 50 of your own calls with a person's review before you trust a suggestion.

## Known limits

- **The speakers are the weakest part.** With these computer voices, Sully heard only one voice on 7 of the 14 calls. On those calls every line is marked, and the speaker comes from M1's reading of the words. The label was wrong on 23 of 388 lines, all of them marked. Real voices may do better or worse.
- **Many marks.** Lines of one or two words are always marked, so 122 of 222 lines in the practice calls have a mark (62 of 162 in the six calls where Sully heard two voices). We chose too many marks over a wrong label with no mark.
- **Repeat runs were not compared.** M1 may answer the same call differently the next time. We did not measure how often.
- **The words cannot be edited.** If the transcript is wrong, listen, decide, and write a note.
- **Changed speakers mean new suggestions.** M1 read the old lines, so confirmed items go back to "to confirm". Your notes stay.
- **"Tell someone now" was tested on 5 urgent calls with no hand-off and 1 with a hand-off.** Its prompt changed after the review, and only 2 of the 6 have a saved run with the new one. That is far too few to rely on. Never use it in place of your phone triage rules.
- English only. One file for each call. iPhone `.m4a` files must be saved as MP3 first.
- The store is files on one server. It is made for a trial, not for a large team.

## Repo layout

| Path | What it is |
|---|---|
| [`app/`](app/) | The Next.js app |
| [`app/config/`](app/config/) | The three checklists and the clinic name |
| [`app/lib/`](app/lib/) | Lines, M1 requests and the checks on them, drafts and totals, exports, the store |
| [`app/tests/`](app/tests/) | The offline tests |
| [`app/test-data/`](app/test-data/) | The made-up calls: script, answer key, audio, words, saved replies |
| [`app/scripts/`](app/scripts/) | Make the audio, transcribe a set, run the eval, check the speakers |
| [`app/eval/`](app/eval/) | Every run |
| [`docs/TESTING.md`](docs/TESTING.md) | The pass mark, the keys and every run |
| [`BUILD_PROMPT.md`](BUILD_PROMPT.md) | One prompt to rebuild it, plus the checklist before real calls |

## Before real calls

This is a starting point, not a finished product. Check the recording and monitoring laws for your state and for your callers. Tell callers and staff. Sign a BAA with Sully (self-serve in the [dashboard](https://dashboard.api.sully.ai)) and with every other vendor that touches patient data. Have a clinic manager review the checklists. Use a real database and your own login system. The full list is in [Part 2 of BUILD_PROMPT.md](BUILD_PROMPT.md#before-you-use-real-calls).

## Related

- [Clinical Transcription Kit](https://github.com/moataz-eldekin/clinical-transcription-kit): record or upload audio and get words with speakers
- [Scribe QA Kit](https://github.com/moataz-eldekin/scribe-qa-kit): check a visit note against the transcript
- More kits: [sully.ai/build](https://www.sully.ai/build)

## License

MIT. See [LICENSE](LICENSE). The calls, people, clinics and phone numbers are made up.
