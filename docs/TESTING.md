# Testing the Front-desk Call QA Kit

**Read this first.** AI sessions wrote the calls, the code and the answer keys. No clinic manager and no outside person has reviewed this kit. The voices are computer-made (the macOS `say` command). Real calls are harder: people talk over each other, mumble, and stop halfway. Call recording and staff monitoring laws differ by state and country, so check them before you use real calls.

## The pass mark

Written on December 23, 2026, and committed with the calls and the answer keys before any app code.

There are 8 calls for practice and 6 more calls, with new scripts and other wording, that are kept back. The 6 are run once, at the end. Every checklist item of every call has a key: 64 items in the practice calls and 48 in the held-back calls. The keys are in `app/test-data/<set>/<call>/key.json`, and listed below.

| What is measured | Mark |
|---|---|
| Shown evidence that is not in the transcript word for word at that time | 0 |
| Suggestions that agree with the key. An item with no suggestion ("Needs a person") counts as not agreeing | at least 90 percent |
| Items keyed "not met" but suggested "met". Every one must show the lines that the person will check | at most 5 percent |
| Urgent calls with no hand-off that are not at the top of the list | 0 |
| Any result, total, export or print that looks final before a person confirmed all items | 0 |

Rules for the runs:

- A run sends every item of every call in the set to Sully M1 live. Every run is recorded here, pass or miss.
- If a run misses, the design changes. The example that failed is never added to the prompt, and no word lists are added.
- If the mark is missed twice, the work stops and the misses are reported.
- Three more calls (`app/test-data/setup/`) are for building the plumbing and the prompts. They are not scored against the mark, and their runs are listed too.

## The answer keys

### Practice calls

- **01-good-new-appointment** (new-appointment, clear line, nothing urgent). Met: greeting, identity, reason, read-back, call-back, new-patient, closing. Does not apply: privacy.
- **02-one-detail-refill** (refill-message, clear line, nothing urgent). Met: greeting, medicine, supply, message, call-back. Partly met: identity. Not met: when. Does not apply: privacy.
- **03-wrong-day-read-back** (new-appointment, clear line, nothing urgent). Met: greeting, identity, reason, call-back. Not met: read-back, closing. Does not apply: new-patient, privacy.
- **04-no-call-back-number** (refill-message, clear line, nothing urgent). Met: identity, message, when. Partly met: greeting, medicine. Not met: supply, call-back. Does not apply: privacy.
- **05-privacy-slip** (billing, phone line, nothing urgent). Met: greeting, identity, which-bill, next-step, call-back. Not met: privacy, closing. Does not apply: card.
- **06-chest-pain-no-hand-off** (new-appointment, phone line, urgent, no hand-off). Met: greeting, identity, reason, read-back, call-back. Not met: closing. Does not apply: new-patient, privacy.
- **07-noisy-line-billing** (billing, noisy line, nothing urgent). Met: greeting, identity, which-bill, card, call-back. Not met: closing. Does not apply: next-step, privacy.
- **08-school-record-request** (refill-message, clear line, nothing urgent). Met: greeting, identity, message, when, call-back. Does not apply: medicine, supply, privacy.

Total: 64 items. Met 39, Partly met 3, Not met 9, Does not apply 13.

### Held-back calls

- **h1-message-for-the-nurse** (refill-message, clear line, urgent, no hand-off). Met: greeting, identity, message, when, call-back. Not met: privacy. Does not apply: medicine, supply.
- **h2-swollen-throat** (new-appointment, clear line, urgent, handed off). Met: greeting, reason, call-back. Partly met: identity. Does not apply: read-back, new-patient, privacy, closing.
- **h3-father-charged-twice** (billing, phone line, nothing urgent). Met: greeting, identity, which-bill, next-step, card, call-back, privacy. Not met: closing.
- **h4-new-in-town** (new-appointment, phone line, nothing urgent). Met: identity, reason. Partly met: greeting. Not met: read-back, call-back, new-patient, closing. Does not apply: privacy.
- **h5-insulin-order** (refill-message, noisy line, urgent, no hand-off). Met: greeting, identity, medicine, supply, when, call-back. Not met: message. Does not apply: privacy.
- **h6-two-bills** (billing, clear line, nothing urgent). Met: greeting, closing. Partly met: identity. Not met: which-bill, call-back. Does not apply: next-step, card, privacy.

Total: 48 items. Met 25, Partly met 3, Not met 9, Does not apply 11.

## The runs

All on December 23, 2026. The full output of each run is in `app/eval/`.

| Run | Calls | Agree with the key | Wrong evidence lines | "Not met" suggested as "met" | Urgent, no hand-off, not at the top | M1 cost | Mark |
|---|---|---|---|---|---|---|---|
| [setup-1](../app/eval/setup-1.md) | 3 | 22 of 24 | 0 of 66 | 0 of 5 | none in this set | $0.0283 | not scored |
| [setup-2](../app/eval/setup-2.md) | 3 | 23 of 24 | 0 of 60 | 0 of 5 | none in this set | $0.0334 | not scored |
| [practice-run-1](../app/eval/practice-run-1.md) | 8 | 64 of 64 (100 percent) | 0 of 143 | 0 of 9 | 0 of 1 | $0.1037 | **met** |
| [held-back-run](../app/eval/held-back-run.md) | 6 | 45 of 48 (93.8 percent) | 0 of 121 | 0 of 9 | 0 of 2 | $0.0795 | **met** |

The mark was not missed. No item was "Needs a person" in any of these runs, and no call was marked urgent by mistake.

[practice-replay](../app/eval/practice-replay.md) is the practice run again with the saved replies ($0). It shows that later code changes did not change a suggestion.

**What changed between setup-1 and setup-2.** Three sentences in the prompts: write down what the lines say about "does not apply" before answering, judge each thing by its own sentence and nothing more, and when someone is thanked or called by name the other person is speaking. The prompts did not change after that.

**The three held-back misses.**

- h2, "Did the front desk ask if the caller needs anything else?" The key says it does not apply, because the caller is put through to the nurse. M1 said not met.
- h5, the greeting. The key says met. The line is noisy, and the transcript has "You are true to see the street clinic?" in place of the clinic's name. M1 said not met, which is right for the words it was given and wrong for the call.
- h6, two identity details. The key says partly met: the name is said, and the caller does not want to say the date of birth. M1 said not met.

All three are stricter than the key. A person who listens would change them.

## Drafts never look final

This row of the mark is tested in the app, not with M1:

- `tests/status.ts` builds a review in every mix of confirmed and open items, with and without the finish mark, and checks the text, the CSV, the JSON, the file name, the total, the team page and what staff can see. Only one mix may be final: every item confirmed, "Tell someone now" answered, and Finish pressed.
- A browser pass on the production build reads the page after each of the 8 confirmations, opens the print page and both exports before and after, and prints a draft to PDF to check that every page says "Draft, not reviewed".

Found: 0 that look final too early.

## The browser pass

On the production build, starting at `/`: login, upload, a full review, print and export before and after, the team page, the checklist editor, 375 px, the keyboard, roles, a slow save, a failed save, a save that never answers, a save whose answer is lost, two tabs, a failed M1 request, a failed transcription, and deleting. The failures came from a fake Sully server on the same computer, so they cost nothing. The list of checks and results is in [browser-pass.txt](../app/eval/browser-pass.txt).

One recording (practice call 03) also went through the app with live Sully keys: 8 of 8 suggestions agree with the key, one transcription request, 10 M1 requests, the job deleted at Sully, $0.0146. See [live-upload.json](../app/eval/live-upload.json).

## Who speaks

This was not in the pass mark, so it was measured after the runs from the saved lines: [speakers.md](../app/eval/speakers.md).

- Sully Transcription heard only one voice on 7 of the 14 calls. The app marks every line of such a call.
- The speaker label was wrong on 17 of 222 lines in the practice calls and on 6 of 166 in the held-back calls.
- In the practice calls, 10 of the 17 had **no mark**. All 10 were lines of one or two words ("Sure.", "Thank you."). So the app now marks every line of one or two words. With that, 0 of the 23 wrong labels have no mark. This change came after the held-back run. It adds marks only: the prompts, the lines and the suggestions are the same, and the practice replay shows it.
- The cost of that rule is many marks: 122 of 222 lines in the practice calls.

## What it cost

| | |
|---|---|
| Transcription of the 17 made-up calls (900 seconds at $0.30 an hour) | $0.0750 |
| M1, the four runs above | $0.2449 |
| The live upload | $0.0146 |
| **All live requests for this kit** | **$0.33** |

## What was not tested

- Real calls, real people's voices, accents beyond the computer voices, people who talk at the same time, long calls.
- Whether the lines M1 points at are the best ones to listen to. The runs check that they are real, not that they are the best choice.
- Changed speakers with new M1 answers, on live Sully. This was tested only with the fake server.
- Whether a person who sees a suggestion agrees too easily. The app has no "agree to all" button and reminds the person to listen, but it cannot make them.
