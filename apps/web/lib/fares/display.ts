/**
 * Web adapter over the shared fare display module (ops-board #97).
 * The decision itself lives in shared/fares/fare-display-state.mjs, which the
 * daily freshness gate also imports, so the site and the check cannot drift.
 */
import { useSyncExternalStore } from "react";
import farePolicy from "../../../../data/fare-verification-policy.json";
import {
  fareDisplayState,
  shouldShowFareBanner,
  type FareDisplayState,
} from "../../../../shared/fares/fare-display-state.mjs";

export type { FareDisplayState };
export { farePolicy };

/** The slice of a sailing/deal the price spot needs. */
export interface FareDisplayDeal {
  cruiseLineId: string;
  cruiseLine: string;
  shipName: string;
  startingPrice: number | null;
  currency: string;
  priceBasis: string;
  priceLastChecked: string | null;
  sourceUrl: string;
  directLink?: string | null;
}

export function dealFareState(deal: FareDisplayDeal, now: Date | null): FareDisplayState {
  // Before the browser clock is known (static HTML / first render), never
  // show a number: the 72-hour window is computed at page load only.
  if (!now) return "cta";
  return fareDisplayState(
    { cruiseLine: deal.cruiseLineId, startingPrice: deal.startingPrice, priceLastChecked: deal.priceLastChecked },
    farePolicy,
    now,
  );
}

export function fareBannerVisible(deals: FareDisplayDeal[], now: Date | null): boolean {
  return shouldShowFareBanner(deals.map((deal) => dealFareState(deal, now)));
}

/**
 * The cruise line's own public page for this sailing: sourceUrl first, then
 * directLink. A plain user-clicked link: CruiseKit never fetches it.
 */
export function todaysPriceUrl(deal: FareDisplayDeal): string | null {
  const url = deal.sourceUrl || deal.directLink || null;
  return url && /^https:\/\//.test(url) ? url : null;
}

/**
 * True only when the URL itself carries both the ship and the sail date in a
 * shape we know the line's public search reads. HTTPS alone proves nothing,
 * so any other URL gets the plain provider-handoff copy.
 */
export function urlPrefillsShipAndDate(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.replace(/^www\./, "");
  if (host === "carnival.com" && parsed.pathname === "/booking") {
    // ?shipCode=VA&sailDate=08222026
    const ship = parsed.searchParams.get("shipCode") ?? "";
    const date = parsed.searchParams.get("sailDate") ?? "";
    return /^[A-Z0-9]{1,4}$/.test(ship) && /^\d{8}$/.test(date);
  }
  if (host === "hollandamerica.com" && parsed.pathname.endsWith("/find-a-cruise")) {
    // ?departDate:[2026-05-23T00:00:00Z TO ...]&ships:(Eurodam)
    const query = decodeURIComponent(parsed.search);
    return /departDate:\[\d{4}-\d{2}-\d{2}T/.test(query) && /ships:\([^)]+\)/.test(query);
  }
  return false;
}

/** Sheet copy: the prefill promise only when the URL proves ship and dates. */
export function todaysPriceSheetText(deal: FareDisplayDeal): string {
  const url = todaysPriceUrl(deal);
  return url && urlPrefillsShipAndDate(url)
    ? `We'll open ${deal.cruiseLine} with your ship and dates filled in.`
    : `We'll open ${deal.cruiseLine}'s site so you can check the latest price.`;
}

/** "Dec 6" in UTC. */
export function formatCheckedDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function basisShort(priceBasis: string): string {
  if (priceBasis.startsWith("per-person")) return " per person";
  if (priceBasis === "per-cabin") return " per cabin";
  return "";
}

/** "From $649 per person · checked Dec 6" */
export function freshFareLine(deal: FareDisplayDeal): string {
  const amount = (deal.startingPrice ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
  const money = deal.currency === "USD" ? `$${amount}` : `${deal.currency} ${amount}`;
  return `From ${money}${basisShort(deal.priceBasis)} · checked ${formatCheckedDay(deal.priceLastChecked ?? "")}`;
}

/**
 * Typical cabin ranges: none qualify today. The only range table,
 * lib/data/fare-estimates.ts, is a manual March 28, 2026 snapshot that the
 * calculator already excludes, so no range line is shown. Return a string
 * here only when real, dated range data exists.
 */
export function typicalRangeLine(): string | null {
  return null;
}

/** Page-load clock: null on the server and during hydration, then the browser time. */
let pageLoadNow: Date | null = null;
const subscribe = () => () => {};
function getClientNow(): Date {
  if (!pageLoadNow) pageLoadNow = new Date();
  return pageLoadNow;
}
export function usePageLoadNow(): Date | null {
  return useSyncExternalStore(subscribe, getClientNow, () => null);
}
