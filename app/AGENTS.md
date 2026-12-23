# Notes for coding agents

- Read `../README.md` and `README.md` first. The Sully docs this app follows are in `docs-sully/`.
- Every Sully request is billable. Never retry one automatically. Always send `model: "sully-m1"` and `reasoning_effort: "none"`.
- M1 suggests, a person decides. Never show a suggestion as a result, never add an "agree to all" button, and never show a total before `isFinal()` is true. Every new page, export or print of a call must say `DRAFT_LABEL` until then. Add it to `tests/status.ts`.
- A page never shows a final state that the server has not confirmed. Use `useLive` (`lib/live.ts`) on every page that can show a result, and show `CHECKING` while `checked` is false. Never turn a button off because of `checked`.
- M1's suggestion and the person's answer are always shown apart, each with its own words.
- Quotes come from `evidence()` in `lib/lines.ts`, by line number. Never show words from an M1 reply as if they were said on the call. M1's reason is shown with "not checked by the app".
- A reply that cannot be checked gives no suggestion ("Needs a person"). Do not repair it or guess.
- "Not met" is always "We did not find this in the call". Never write that a person failed to do something.
- "Tell someone now" is not a safety system, and the page must say so. A change of speakers never removes an urgent mark. The urgent request is sent for every transcript, also before the sides are known.
- A swap changes sides, not certainty. Only a person who sets a single line removes its "Speaker unclear" mark.
- A delete at Sully that failed stays in `jobsAtSully` and is shown on the call page.
- No names and no ranking on the team page.
- Every change to a call or a checklist goes through `updateCall` or `saveChecklist`, with the check of `rev` inside the lock. The browser never puts an older `version` over a newer one.
- A failed or slow save keeps the typed text and leaves the page usable.
- Do not add word lists or examples from a failed eval call to a prompt. Changing a prompt breaks the saved demo replies (see `README.md`).
- Files that the browser imports (`lib/lines.ts`, `lib/review.ts`, `lib/output.ts`, `lib/client.ts`, `lib/drafts.ts`, `lib/live.ts`) must not import Node modules.
- This Next.js version may differ from what you know. Its docs are in `node_modules/next/dist/docs/`.
