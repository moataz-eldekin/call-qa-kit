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
