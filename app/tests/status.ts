/** Drafts, totals, order, exports, the team page and who may see what. Run: npx tsx tests/status.ts */
import { addReply, answerUrgent, changeSpeakers, confirmItem, finishReview, withoutStoppedRun } from "../lib/pipeline";
import { evidence } from "../lib/lines";
import { asCsv, asJson, asText, fileName, rows, totalText } from "../lib/output";
import { byUrgency, canView, DRAFT_LABEL, isFinal, leftToConfirm, NOT_FOUND_TEXT, STATUSES, total } from "../lib/review";
import { teamView } from "../lib/team";
import type { CallRecord, Status, UrgentFinding } from "../lib/types";
import { check, done, refused, same } from "./harness";
import { admin, dana, items, makeCall, maya, owen, suggestion } from "./fixtures";

const at = "2026-01-02T00:00:00Z";
const finding = (urgent: boolean, handOff = false): UrgentFinding => ({ urgent, handOff, lines: urgent ? [3] : [], handOffLines: handOff ? [1] : [], at });
const decision = (status: Status, agreed = true) => ({ status, note: "", by: dana.name, at, agreed, suggested: agreed ? status : ("na" as Status) });

/** Nothing about a draft may look like a result. */
function draftIsDraft(name: string, c: CallRecord) {
  const [text, csv, json] = [asText(c), asCsv(c), asJson(c)];
  check(`${name}: not final, no total`, !isFinal(c) && total(c) === undefined && json.total === null && json.final === false);
  check(`${name}: the text says draft first and last`, text.startsWith(DRAFT_LABEL.toUpperCase()) && text.trimEnd().endsWith(DRAFT_LABEL));
  check(`${name}: every CSV row says draft`, csv.split("\r\n").slice(1).every((l) => l.startsWith(`"${DRAFT_LABEL}"`)));
  check(`${name}: no points and no percent`, ![text, csv, JSON.stringify(json)].some((t) => /\d+ percent|\d+ points/.test(t)));
  check(`${name}: the file name says draft`, fileName(c, "csv").startsWith("DRAFT-not-reviewed-"));
  check(`${name}: an item that is not confirmed never looks confirmed`, json.rows.every((r) => r.confirmed || /^(Not confirmed|Needs a person)/.test(r.answer)));
  check(`${name}: not on the team page`, teamView([c], []).length === 0);
  check(`${name}: staff cannot see it`, !canView(maya, c));
}

// Every mix of confirmed and not confirmed, with and without the finish mark.
for (let mask = 0; mask < 16; mask++)
  for (const finished of [false, true]) {
    const c = makeCall({ finished: finished ? { by: dana.name, at } : undefined });
    c.items = c.items.map((i, k) => ({ ...i, suggestion: suggestion(STATUSES[k]), decision: mask & (1 << k) ? decision(STATUSES[k]) : undefined }));
    c.urgent = { rev: 0, finding: finding(false), decision: mask & 8 ? { answer: "not_urgent", note: "", by: dana.name, at } : undefined };
    if (mask === 15 && finished) check("all confirmed and finished is final", isFinal(c) && Boolean(total(c)));
    else draftIsDraft(`mask ${mask}, finished ${finished}`, c);
  }
draftIsDraft("nothing read yet", makeCall());
draftIsDraft("no items at all", makeCall({ items: [], finished: { by: dana.name, at }, urgent: { rev: 0, decision: { answer: "not_urgent", note: "", by: "x", at } } }));

// The arithmetic.
const finalWith = (statuses: Status[], over: Partial<CallRecord> = {}): CallRecord => {
  const c = makeCall({ finished: { by: dana.name, at }, ...over });
  c.items = c.items.map((i, k) => ({ ...i, suggestion: suggestion(statuses[k]), decision: decision(statuses[k]) }));
  c.urgent = { rev: 1, decision: { answer: "not_urgent", note: "", by: dana.name, at } };
  return c;
};
same("met, partly, not met", total(finalWith(["met", "partly", "not_met"])), { met: 1, partly: 1, notMet: 1, na: 0, points: 1.5, of: 3, percent: 50 });
same("does not apply is left out", total(finalWith(["met", "na", "na"])), { met: 1, partly: 0, notMet: 0, na: 2, points: 1, of: 1, percent: 100 });
same("nothing applies: no percent", total(finalWith(["na", "na", "na"]))?.percent, null);
check("nothing applies: the text says so", totalText(finalWith(["na", "na", "na"])).startsWith("No points"));
const fin = finalWith(["met", "partly", "not_met"]);
check("a final file name does not say draft", fileName(fin, "csv").startsWith("review-") && !asText(fin).includes(DRAFT_LABEL) && !asCsv(fin).includes(DRAFT_LABEL));
check("not met says what the app says, not what a person did", asText(fin).includes("We did not find this in the call") && !/failed to/i.test(asText(fin)));
check("a cell that looks like a formula is text", asCsv({ ...fin, title: "=1+1" }).includes(`"'=1+1"`));

// The order of the list.
const u = (id: string, f: UrgentFinding | undefined, day: number, over: Partial<CallRecord> = {}) => makeCall({ id, createdAt: `2026-01-0${day}T00:00:00Z`, urgent: { rev: 0, finding: f }, ...over });
const list = [u("none", finding(false), 9), u("handed", finding(true, true), 8), u("unknown", undefined, 7), u("tell-old", finding(true), 1), u("tell-new", finding(true), 2), { ...finalWith(["met", "met", "met"]), id: "final", createdAt: "2026-01-09T00:00:00Z" }];
same("Tell someone now is first, then calls nobody checked", list.sort(byUrgency).map((c) => c.id), ["tell-new", "tell-old", "unknown", "handed", "none", "final"]);
check("an answered call leaves the top", byUrgency(u("x", finding(true), 5, { urgent: { rev: 1, finding: finding(true), decision: { answer: "told", note: "Joan, 10:05", by: "Dana", at } } }), u("y", finding(true), 1)) > 0);

// What a person can do.
const c1 = makeCall();
c1.items[0].suggestion = suggestion("met");
confirmItem(c1, "a", { status: "met", note: "ok", rev: 0 }, dana);
check("agree is recorded as agree", c1.items[0].decision!.agreed && c1.items[0].decision!.suggested === "met");
void refused("an old number is refused", 409, () => confirmItem(c1, "a", { status: "na", note: "", rev: 0 }, dana));
check("and nothing changed", c1.items[0].decision!.status === "met");
confirmItem(c1, "a", { status: null, note: "", rev: 1 }, dana);
check("taking back keeps the note", !c1.items[0].decision && c1.items[0].keptNote === "ok");
void refused("finish with open items", 409, () => finishReview(c1, dana));
void refused("told needs a name", 400, () => answerUrgent(c1, { answer: "told", note: "", rev: 0 }, dana));
void refused("an item that is not there", 404, () => confirmItem(c1, "zzz", { status: "met", note: "", rev: 0 }, dana));
void refused("no speakers yet", 409, () => confirmItem(makeCall({ whoBy: undefined }), "a", { status: "met", note: "", rev: 0 }, dana));
for (const id of ["a", "b", "c"]) confirmItem(c1, id, { status: "not_met", note: "", rev: c1.items.find((i) => i.itemId === id)!.rev }, dana);
void refused("finish without the urgent answer", 409, () => finishReview(c1, dana));
answerUrgent(c1, { answer: "not_urgent", note: "", rev: 0 }, dana);
check("all confirmed is still a draft until Finish", leftToConfirm(c1) === 0 && !isFinal(c1));
void refused("no reply on a draft", 409, () => addReply(c1, "hi", maya));
finishReview(c1, dana);
check("now it is final", isFinal(c1));
addReply(c1, "Thank you", maya);
void refused("no reply on someone else's call", 404, () => addReply(c1, "hi", owen));
check("staff see their own final review only", canView(maya, c1) && !canView(owen, c1) && canView(admin, c1));
check("a call with no staff member is hidden from all staff", !canView(maya, { ...c1, staff: undefined }));
confirmItem(c1, "b", { status: null, note: "", rev: c1.items[1].rev }, dana);
check("a change opens the review again", !isFinal(c1) && !c1.finished && !canView(maya, c1));

// Speakers.
const c2 = finalWith(["met", "met", "met"]);
c2.urgent.finding = finding(true, true);
changeSpeakers(c2, [{ n: 1, who: "caller" }], dana);
check("new speakers: confirmed items go back, suggestions go, not final", !isFinal(c2) && c2.items.every((i) => !i.decision && !i.suggestion && i.noSuggestion) && !c2.urgent.decision);
check("new speakers: the urgent mark stays, and a hand-off that lost its front-desk line does not count", c2.urgent.finding!.urgent && !c2.urgent.finding!.handOff);
const c3 = finalWith(["met", "met", "met"]);
changeSpeakers(c3, [{ n: 1, who: "desk" }], dana);
check("speakers that stay the same change nothing", isFinal(c3));
const c4 = makeCall();
c4.urgent.finding = finding(false);
changeSpeakers(c4, [{ n: 1, who: "caller" }], dana);
check("new speakers: nothing urgent has to be read again", !c4.urgent.finding);
const oneSide = makeCall();
changeSpeakers(oneSide, oneSide.lines.map((l) => ({ n: l.n, who: "caller" as const })), dana);
check("a call can have one side only", oneSide.lines.every((l) => l.who === "caller"));
void refused("nothing to save", 400, () => changeSpeakers(makeCall(), [], dana));

// A swap changes the sides, not how sure anybody is.
const marked = finalWith(["met", "met", "met"]);
marked.lines = marked.lines.map((l) => ({ ...l, unclear: "Sully heard only one voice on this call." }));
marked.lines[1] = { ...marked.lines[1], fixedBy: "Dana" };
const sides = marked.lines.map((l) => l.who);
changeSpeakers(marked, [], dana, { swap: true });
check("a swap changes every side", marked.lines.every((l, i) => l.who === (sides[i] === "desk" ? "caller" : "desk")));
same("a swap keeps every unclear mark", marked.lines.map((l) => Boolean(evidence(marked, l.n)!.unclear)), marked.lines.map((_, i) => i !== 1));
check("a swap sends the confirmed items back", !isFinal(marked) && marked.items.every((i) => !i.decision && !i.suggestion));
changeSpeakers(marked, [{ n: 3, who: marked.lines[2].who }], dana);
check("a line that a person sets by hand loses its mark, and only that line", !evidence(marked, 3)!.unclear && Boolean(evidence(marked, 1)!.unclear));
marked.items[0].suggestion = suggestion("met");
check("the marks are in every export after a swap", [asText(marked), asCsv(marked), JSON.stringify(asJson(marked))].every((t) => t.includes("speaker unclear")));
const byVoice = makeCall({ whoBy: undefined });
changeSpeakers(byVoice, [{ n: 1, who: "desk" }], dana, { voices: [{ voice: 0, who: "desk" }, { voice: 1, who: "caller" }] });
check("a side set for a whole voice stays marked, a line set by hand does not", !evidence(byVoice, 1)!.unclear && Boolean(evidence(byVoice, 2)!.unclear) && byVoice.lines.every((l) => l.who === (l.voice === 0 ? "desk" : "caller")));

// What M1 suggested and what the person answered are two different things.
const apart = finalWith(["met", "not_met", "met"]);
apart.items[0].decision = { ...decision("not_met", false), suggested: "met", note: "She never says the name." };
apart.items[1].decision = { ...decision("met", false), suggested: "not_met" };
const [, r0, r1] = rows(apart);
check("changed to not met: the answer is the person's", r0.answer === "Not met" && r0.suggested === "Met" && r0.by === dana.name);
check("changed to not met: M1's lines are M1's, and nothing says that we did not find them", r0.found.length === 1 && !r0.missing && !JSON.stringify(r0).includes(NOT_FOUND_TEXT));
check("changed to met: what the app did not find belongs to M1's suggestion", r1.answer === "Met" && r1.suggested === "Not met" && r1.missing === NOT_FOUND_TEXT && r1.found.length === 0 && r1.nearby.length === 1);
for (const t of [asText(apart), asCsv(apart)]) check("text and CSV name both", t.includes("M1 suggested") && /person's answer/i.test(t));
const onlyChanged = finalWith(["met", "met", "met"]);
onlyChanged.items[0].decision = { ...decision("not_met", false), suggested: "met" };
check("no export says that we did not find lines that it lists", [asText(onlyChanged), asCsv(onlyChanged), JSON.stringify(asJson(onlyChanged))].every((t) => !t.includes(NOT_FOUND_TEXT)));
void refused("a line that is not there", 400, () => changeSpeakers(makeCall(), [{ n: 99, who: "desk" }], dana));
void refused("not while M1 reads", 409, () => changeSpeakers(makeCall({ run: { id: "r", startedAt: new Date().toISOString() } }), [{ n: 1, who: "caller" }], dana));
check("a run that stopped is shown as stopped", !withoutStoppedRun(makeCall({ run: { id: "r", startedAt: "2020-01-01T00:00:00Z" } })).run);

// The team page.
const changed = finalWith(["met", "partly", "not_met"], { id: "2" });
changed.items[0].decision = decision("met", false);
const none = finalWith(["met", "met", "met"], { id: "3" });
none.items[0].decision!.suggested = undefined;
const team = teamView([fin, changed, none, makeCall()], [{ id: "list", name: "Test list", items }]);
same("counts", [team[0].reviews, team[0].rows[0].counts, team[0].rows[0].suggested, team[0].rows[0].changed], [3, { met: 3, partly: 0, not_met: 0, na: 0 }, 2, 1]);
check("no names on the team page", !JSON.stringify(team).includes(maya.name) && !JSON.stringify(team).includes(dana.name));
const reworded = teamView([fin], [{ id: "list", name: "Test list", items: items.map((i) => ({ ...i, question: `${i.question} New.` })) }]);
check("a changed wording is counted apart", reworded[0].rows.every((r) => !r.current));
setTimeout(() => done("status"), 0);
