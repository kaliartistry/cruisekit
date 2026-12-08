/**
 * Single source of truth for how a sailing's fare is displayed.
 *
 * Imported by BOTH the website (apps/web) and the daily freshness gate
 * (scripts/data-freshness-report.mjs via scripts/lib/fare-display-gate.mjs),
 * so the site and the check can never disagree about which prices are shown.
 *
 * Plain dependency-free ESM so Node scripts and the Next.js bundle can import
 * it without a build step. Types live in fare-display-state.d.mts.
 */

/** A fare is shown as a number only if verified within this window. */
export const FRESH_FARE_MAX_AGE_HOURS = 72;
export const FRESH_FARE_MAX_AGE_MS = FRESH_FARE_MAX_AGE_HOURS * 60 * 60 * 1000;

/** Banner shows when more than this share of shown fares is not fresh. */
export const FARE_BANNER_THRESHOLD = 0.1;

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}(T.+)?$/;

/**
 * Provider ids whose policy `access` is "blocked". Read from
 * data/fare-verification-policy.json; never hard-coded.
 * Returns null when the policy is unreadable so callers fail closed.
 */
export function blockedProviders(policy) {
  const providers = policy && typeof policy === "object" ? policy.providers : null;
  if (!providers || typeof providers !== "object") return null;
  return new Set(
    Object.entries(providers)
      .filter(([, entry]) => entry && entry.access === "blocked")
      .map(([id]) => id),
  );
}

/** Parses a verification timestamp; null when missing or malformed. */
export function parseCheckedAt(checkedAt) {
  if (typeof checkedAt !== "string" || !ISO_INSTANT.test(checkedAt)) return null;
  const ms = Date.parse(checkedAt.length === 10 ? `${checkedAt}T00:00:00Z` : checkedAt);
  return Number.isFinite(ms) ? ms : null;
}

/** True only for a timestamp within 72 hours before `now` (not in the future). */
export function isFreshFareTimestamp(checkedAt, now = new Date()) {
  const checkedMs = parseCheckedAt(checkedAt);
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (checkedMs == null || !Number.isFinite(nowMs)) return false;
  const age = nowMs - checkedMs;
  return age >= 0 && age <= FRESH_FARE_MAX_AGE_MS;
}

/**
 * How one sailing's fare is displayed.
 *
 * @param sailing  { cruiseLine | cruiseLineId, startingPrice, priceLastChecked }
 *                 priceLastChecked is the verified ledger's lastSuccessfulVerification.
 * @param policy   parsed data/fare-verification-policy.json
 * @param now      Date the page loaded / the check ran
 * @returns "fresh-number" | "cta" | "blocked-cta"
 */
export function fareDisplayState(sailing, policy, now = new Date()) {
  const line = sailing ? sailing.cruiseLine ?? sailing.cruiseLineId : undefined;
  const blocked = blockedProviders(policy);
  // Unreadable policy: we cannot prove the line is allowed, so no number.
  if (!blocked) return "cta";
  if (typeof line === "string" && blocked.has(line)) return "blocked-cta";
  const price = sailing ? sailing.startingPrice : null;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return "cta";
  return isFreshFareTimestamp(sailing.priceLastChecked, now) ? "fresh-number" : "cta";
}

/** Banner rule: more than 10% of the shown fares are not fresh. */
export function shouldShowFareBanner(states) {
  if (!Array.isArray(states) || states.length === 0) return false;
  const notFresh = states.filter((state) => state !== "fresh-number").length;
  return notFresh / states.length > FARE_BANNER_THRESHOLD;
}
