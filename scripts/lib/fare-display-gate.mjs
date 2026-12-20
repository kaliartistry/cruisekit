/**
 * Daily freshness gate rule (ops-board #97 Part C): every fare the site shows
 * as a number must have a verification timestamp within 72 hours of the run.
 * Fares the site shows as "Get today's price" (including every blocked-line
 * sailing) are not counted. Uses the same fareDisplayState module as the UI.
 */
import {
  blockedProviders,
  fareDisplayState,
  parseCheckedAt,
  FRESH_FARE_MAX_AGE_HOURS,
} from "../../shared/fares/fare-display-state.mjs";

/**
 * @param publicSailings  canonical public sailings
 * @param checkedAtFor    (sailing) => lastSuccessfulVerification | null
 * @param policy          parsed fare-verification-policy.json
 * @param now             Date of the run
 * @param displayState    injectable for tests; defaults to the shared module
 */
export function evaluateShownFares(publicSailings, checkedAtFor, policy, now = new Date(), displayState = fareDisplayState) {
  const blockers = [];
  const counts = { shownNumbers: 0, cta: 0, blockedCta: 0 };
  const blocked = blockedProviders(policy);
  if (!blocked) {
    blockers.push({ id: "fare-policy", message: "fare-verification-policy.json has no readable providers; cannot decide which fares are shown." });
  }

  for (const sailing of publicSailings) {
    const priceLastChecked = checkedAtFor(sailing) ?? null;
    const state = displayState({ cruiseLine: sailing.cruiseLine, startingPrice: sailing.startingPrice, priceLastChecked }, policy, now);
    if (state === "blocked-cta") { counts.blockedCta += 1; continue; }
    if (state === "cta") { counts.cta += 1; continue; }

    counts.shownNumbers += 1;
    const line = sailing.cruiseLine ?? "unknown";
    // Hard fail: a blocked line must never render a number.
    if (!blocked || blocked.has(line)) {
      blockers.push({ id: sailing.id ?? "unknown", cruiseLine: line, blockedLineNumber: true, message: `Blocked line ${line} would render a price number.` });
      continue;
    }
    const checkedMs = parseCheckedAt(priceLastChecked);
    const ageHours = checkedMs == null ? null : (now.getTime() - checkedMs) / 3600000;
    if (ageHours == null || ageHours < 0 || ageHours > FRESH_FARE_MAX_AGE_HOURS) {
      blockers.push({
        id: sailing.id ?? "unknown",
        cruiseLine: line,
        ageHours,
        message: `Shown price checked ${priceLastChecked ?? "never"} is ${ageHours == null ? "undated" : `${ageHours.toFixed(1)} hours old`}; max allowed is ${FRESH_FARE_MAX_AGE_HOURS} hours.`,
      });
    }
  }
  return { blockers, counts };
}
