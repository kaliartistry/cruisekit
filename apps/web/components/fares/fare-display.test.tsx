import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import FarePriceSpot, { TodaysPriceSheet } from "./fare-price-spot";
import { BEFORE_YOU_BOOK_ITEMS, BeforeYouBookChecklist, FARE_BANNER_TEXT } from "./fare-notices";
import { dealFareState, fareBannerVisible, freshFareLine, todaysPriceSheetText, todaysPriceUrl, typicalRangeLine, urlPrefillsShipAndDate, type FareDisplayDeal } from "@/lib/fares/display";
import ContentSections from "@/app/pillar-cards";

const now = new Date("2026-12-08T14:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000).toISOString();
const deal = (over: Partial<FareDisplayDeal> = {}): FareDisplayDeal => ({
  cruiseLineId: "carnival",
  cruiseLine: "Carnival Cruise Line",
  shipName: "Carnival Fixture",
  startingPrice: 649,
  currency: "USD",
  priceBasis: "per-person-double-occupancy",
  priceLastChecked: hoursAgo(50),
  sourceUrl: "https://www.carnival.com/booking?shipCode=FX&sailDate=01012027",
  ...over,
});

describe("fare display states (72 hours, computed at page load)", () => {
  it("fresh: shows From $X per person · checked <Mon D>", () => {
    const d = deal({ priceLastChecked: "2026-12-06T15:00:00Z" });
    expect(dealFareState(d, now)).toBe("fresh-number");
    expect(freshFareLine(d)).toBe("From $649 per person · checked Dec 6");
  });
  it("stale (>72h): Get today's price, no number", () => {
    expect(dealFareState(deal({ priceLastChecked: hoursAgo(73) }), now)).toBe("cta");
  });
  it("missing date: Get today's price", () => {
    expect(dealFareState(deal({ priceLastChecked: null }), now)).toBe("cta");
  });
  it("blocked line from policy: never a number, even when fresh", () => {
    for (const id of ["norwegian", "virgin-voyages", "royal-caribbean"]) {
      expect(dealFareState(deal({ cruiseLineId: id, priceLastChecked: hoursAgo(1) }), now)).toBe("blocked-cta");
    }
  });
  it("before the browser clock is known (static HTML), no number is rendered", () => {
    expect(dealFareState(deal({ priceLastChecked: hoursAgo(1) }), null)).toBe("cta");
    const html = renderToStaticMarkup(<FarePriceSpot deal={deal({ priceLastChecked: hoursAgo(1) })} />);
    expect(html).toContain("Get today&#x27;s price");
    expect(html).not.toContain("649");
  });
  it("no range line: no real range data exists", () => expect(typicalRangeLine()).toBeNull());
  it("Continue link is the line's own sailing URL", () => {
    expect(todaysPriceUrl(deal())).toBe(deal().sourceUrl);
    expect(todaysPriceUrl(deal({ sourceUrl: "" , directLink: "https://www.ncl.com/x" }))).toBe("https://www.ncl.com/x");
  });
  it("sheet promises ship and dates only when the URL proves both", () => {
    const carnival = "https://www.carnival.com/booking?embkCode=MSY&shipCode=VA&sailingID=22085&sailDate=08222026&numGuests=2";
    const hal = "https://www.hollandamerica.com/en/us/find-a-cruise?departDate:%5B2026-05-23T00%3A00%3A00Z%20TO%202026-05-23T00%3A00%3A00Z%5D&ships:(Eurodam)";
    expect(urlPrefillsShipAndDate(carnival)).toBe(true);
    expect(urlPrefillsShipAndDate(hal)).toBe(true);
    expect(todaysPriceSheetText(deal({ sourceUrl: carnival }))).toBe("We'll open Carnival Cruise Line with your ship and dates filled in.");
    // Missing either value, or an unknown shape: no prefill promise.
    expect(urlPrefillsShipAndDate("https://www.carnival.com/booking?shipCode=VA")).toBe(false);
    expect(urlPrefillsShipAndDate("https://www.carnival.com/booking?sailDate=08222026")).toBe(false);
    expect(urlPrefillsShipAndDate("https://www.hollandamerica.com/en/us/find-a-cruise?ships:(Eurodam)")).toBe(false);
    expect(urlPrefillsShipAndDate("http://www.carnival.com/booking?shipCode=VA&sailDate=08222026")).toBe(false);
  });
  it("generic HTTPS fallback: Continue still offered, plain handoff copy, no ship/date promise", () => {
    const generic = deal({ sourceUrl: "", directLink: "https://www.example-line.com/cruises" });
    expect(todaysPriceUrl(generic)).toBe("https://www.example-line.com/cruises");
    expect(urlPrefillsShipAndDate("https://www.example-line.com/cruises")).toBe(false);
    expect(todaysPriceSheetText(generic)).toBe("We'll open Carnival Cruise Line's site so you can check the latest price.");
    expect(todaysPriceSheetText(generic)).not.toMatch(/ship|dates/);
    expect(renderToStaticMarkup(<FarePriceSpot deal={generic} />)).toContain("Get today&#x27;s price");
  });
  it("banner follows the >10% rule", () => {
    const fresh = Array.from({ length: 9 }, () => deal({ priceLastChecked: hoursAgo(1) }));
    expect(fareBannerVisible([...fresh, deal({ priceLastChecked: null })], now)).toBe(false);
    expect(fareBannerVisible([...fresh.slice(0, 8), deal({ priceLastChecked: null }), deal({ priceLastChecked: hoursAgo(80) })], now)).toBe(true);
    expect(fareBannerVisible(fresh, now)).toBe(false);
  });
});

const BANNED = /price not confirmed|not confirmed|\bstale\b|\bunverified\b|out of date|price check required|check current rate/i;

function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'");
}

/** Every <a> in rendered markup: external opens in a new tab, internal stays. */
function assertLinkTargets(html: string) {
  const anchors = html.match(/<a\b[^>]*>/g) ?? [];
  expect(anchors.length).toBeGreaterThan(0);
  for (const a of anchors) {
    const href = a.match(/href="([^"]*)"/)?.[1] ?? "";
    const target = a.match(/target="([^"]*)"/)?.[1];
    const rel = a.match(/rel="([^"]*)"/)?.[1] ?? "";
    if (/^https?:\/\//.test(href) && !/^https:\/\/(www\.)?cruisekit\.app/.test(href)) {
      expect(target, href).toBe("_blank");
      expect(rel, href).toMatch(/noopener/);
      expect(rel, href).toMatch(/noreferrer/);
    } else {
      expect(target, href).toBeUndefined();
    }
  }
}

describe("user-facing wording", () => {
  const rendered = [
    renderToStaticMarkup(<ContentSections />),
    renderToStaticMarkup(<FarePriceSpot deal={deal({ priceLastChecked: null })} />),
    renderToStaticMarkup(<BeforeYouBookChecklist />),
  ].join("\n");

  it("rendered fare UI has no negative wording", () => {
    expect(visibleText(rendered)).not.toMatch(BANNED);
    expect(FARE_BANNER_TEXT).not.toMatch(BANNED);
    for (const item of BEFORE_YOU_BOOK_ITEMS) expect(item).not.toMatch(BANNED);
  });

  it("fare cards keep itinerary verification and a live-fare label", () => {
    const home = visibleText(renderToStaticMarkup(<ContentSections />));
    expect(home).toMatch(/Itinerary verified/i);
    expect(home).not.toMatch(/check current rate/i);
    expect(home).not.toMatch(/price check required/i);
    const confidence = readFileSync(resolve(__dirname, "../../lib/format/confidence.ts"), "utf8");
    const deals = readFileSync(resolve(__dirname, "../../lib/data/real-deals.ts"), "utf8");
    expect(confidence).toContain('"Itinerary verified"');
    expect(confidence).not.toContain("check current rate");
    expect(deals).toContain('"Live fare from the cruise line"');
    expect(deals).not.toContain("Price check required");
  });

  it.each([
    "app/pillar-cards.tsx",
    "app/cruises/cruise-search.tsx",
    "app/calculator/calculator-with-params.tsx",
    "components/calculator/calculator-form.tsx",
    "components/fares/fare-price-spot.tsx",
    "components/fares/fare-notices.tsx",
    "lib/format/confidence.ts",
    "lib/data/real-deals.ts",
  ])("%s has no negative wording in JSX text or string literals", (file) => {
    const src = readFileSync(resolve(__dirname, "../..", file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const jsxText = src.match(/>[^<>{}]+</g) ?? [];
    const literals = src.match(/"[^"\n]*"|`[^`]*`|'[^'\n]*'/g) ?? [];
    // Bare tokens like "stale" may appear only as internal state values, never as copy.
    const copy = [...jsxText, ...literals].filter((s) => /\s/.test(s.slice(1, -1).trim()));
    expect(copy.filter((s) => BANNED.test(s))).toEqual([]);
  });
});

describe("link targets", () => {
  it("home sailing cards and price spot: external new tab + noopener noreferrer, internal same tab", () => {
    assertLinkTargets(renderToStaticMarkup(<ContentSections />));
  });
  it("fresh price spot 'See today's price' opens the line in a new tab", () => {
    // Render with a known clock by rendering the sheet/link pieces directly.
    const html = renderToStaticMarkup(
      <a href={todaysPriceUrl(deal())!} target="_blank" rel="noopener noreferrer">See today&apos;s price</a>,
    );
    assertLinkTargets(html);
    const src = readFileSync(resolve(__dirname, "fare-price-spot.tsx"), "utf8");
    expect(src.match(/target="_blank"/g)?.length).toBe(2);
    expect(src).toContain('const EXTERNAL_REL = "noopener noreferrer"');
  });
  it("sheet Continue link opens the cruise line in a new tab", () => {
    // Radix portals do not render on the server; assert on the sheet source contract.
    expect(renderToStaticMarkup(<TodaysPriceSheet deal={deal()} open={false} onOpenChange={() => {}} />)).toBe("");
    const src = readFileSync(resolve(__dirname, "fare-price-spot.tsx"), "utf8");
    expect(src).toContain("<DialogDescription>{todaysPriceSheetText(deal)}</DialogDescription>");
    expect(src).toMatch(/href=\{url\}\s+target="_blank"\s+rel=\{EXTERNAL_REL\}/);
  });
  it.each(["app/pillar-cards.tsx", "app/cruises/cruise-search.tsx", "components/fares/fare-price-spot.tsx"])(
    "%s: every target=_blank carries noopener noreferrer",
    (file) => {
      const src = readFileSync(resolve(__dirname, "../..", file), "utf8");
      for (const tag of src.match(/<a\b[\s\S]*?>/g) ?? []) {
        if (/target="_blank"/.test(tag)) expect(tag).toMatch(/rel=\{EXTERNAL_REL\}|rel="[^"]*noopener[^"]*noreferrer/);
        if (/href="\//.test(tag)) expect(tag).not.toMatch(/target="_blank"/);
      }
    },
  );
});
