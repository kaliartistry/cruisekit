import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateShownFares } from "../lib/fare-display-gate.mjs";
import { fareDisplayState, blockedProviders, shouldShowFareBanner } from "../../shared/fares/fare-display-state.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const now = new Date("2026-12-08T14:00:00Z");
const hoursAgo = (h) => new Date(now.getTime() - h * 3600000).toISOString();
const policy = { providers: { carnival: { access: "review-required" }, norwegian: { access: "blocked" } } };
const sailing = (id, cruiseLine, startingPrice = 649) => ({ id, cruiseLine, startingPrice });
const checks = (map) => (s) => map[s.id] ?? null;
/** Simulates a site that renders a number regardless of age (UI/gate drift). */
const alwaysNumber = () => "fresh-number";

test("a fresh shown number passes", () => {
  const r = evaluateShownFares([sailing("a", "carnival")], checks({ a: hoursAgo(10) }), policy, now);
  assert.deepEqual(r.blockers, []);
  assert.equal(r.counts.shownNumbers, 1);
});

test("a 73-hour-old shown number fails", () => {
  // The shared module turns it into a CTA, so the real site never shows it...
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: 649, priceLastChecked: hoursAgo(73) }, policy, now), "cta");
  // ...and if a number were rendered anyway, the gate fails.
  const r = evaluateShownFares([sailing("a", "carnival")], checks({ a: hoursAgo(73) }), policy, now, alwaysNumber);
  assert.equal(r.blockers.length, 1);
  assert.match(r.blockers[0].message, /73\.0 hours old/);
});

test("a CTA fare is ignored", () => {
  const r = evaluateShownFares([sailing("a", "carnival")], checks({ a: hoursAgo(200) }), policy, now);
  assert.deepEqual(r.blockers, []);
  assert.deepEqual(r.counts, { shownNumbers: 0, cta: 1, blockedCta: 0 });
});

test("a missing timestamp becomes a CTA and passes", () => {
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: 649, priceLastChecked: null }, policy, now), "cta");
  const r = evaluateShownFares([sailing("a", "carnival")], checks({}), policy, now);
  assert.deepEqual(r.blockers, []);
  assert.equal(r.counts.cta, 1);
});

test("hard fail: a blocked-line sailing that would render a number fails", () => {
  const r = evaluateShownFares([sailing("n", "norwegian")], checks({ n: hoursAgo(1) }), policy, now, alwaysNumber);
  assert.equal(r.blockers.length, 1);
  assert.equal(r.blockers[0].blockedLineNumber, true);
});

test("blocked lines are CTAs even with a fresh check, and pass the gate", () => {
  assert.equal(fareDisplayState({ cruiseLine: "norwegian", startingPrice: 409, priceLastChecked: hoursAgo(1) }, policy, now), "blocked-cta");
  const r = evaluateShownFares([sailing("n", "norwegian")], checks({ n: hoursAgo(1) }), policy, now);
  assert.deepEqual(r.blockers, []);
  assert.equal(r.counts.blockedCta, 1);
});

test("unreadable policy fails closed", () => {
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: 649, priceLastChecked: hoursAgo(1) }, {}, now), "cta");
  const r = evaluateShownFares([], checks({}), {}, now);
  assert.equal(r.blockers[0].id, "fare-policy");
});

test("boundaries: exactly 72h is fresh, future timestamps and null prices are CTAs", () => {
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: 649, priceLastChecked: hoursAgo(72) }, policy, now), "fresh-number");
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: 649, priceLastChecked: hoursAgo(-1) }, policy, now), "cta");
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: null, priceLastChecked: hoursAgo(1) }, policy, now), "cta");
  assert.equal(fareDisplayState({ cruiseLine: "carnival", startingPrice: 649, priceLastChecked: "garbage" }, policy, now), "cta");
});

test("banner shows only when more than 10% of shown fares are not fresh", () => {
  const fresh = Array(9).fill("fresh-number");
  assert.equal(shouldShowFareBanner([...fresh, "cta"]), false); // exactly 10%
  assert.equal(shouldShowFareBanner([...fresh.slice(0, 8), "cta", "blocked-cta"]), true); // 20%
  assert.equal(shouldShowFareBanner([]), false);
});

test("blocked lines come from the real policy file, not a hard-coded list", async () => {
  const real = JSON.parse(await readFile(resolve(root, "data/fare-verification-policy.json"), "utf8"));
  assert.deepEqual([...blockedProviders(real)].sort(), ["norwegian", "royal-caribbean", "virgin-voyages"]);
});
