"use client";

import { Info, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { fareBannerVisible, usePageLoadNow, type FareDisplayDeal } from "@/lib/fares/display";

export const FARE_BANNER_TEXT =
  "Fares change daily, so tap Get today's price for the latest from the cruise line.";

/** Shows on its own when more than 10% of the shown fares are older than 72 hours. */
export function FareFreshnessBanner({ deals, className }: { deals: FareDisplayDeal[]; className?: string }) {
  const now = usePageLoadNow();
  // Before the browser clock is known every fare is a CTA, so the banner
  // renders in static HTML too and simply stays or goes after load.
  if (!fareBannerVisible(deals, now)) return null;
  return (
    <div role="status" className={cn("flex items-start gap-2 rounded-lg border border-teal/20 bg-teal/5 px-3 py-2 text-xs text-navy", className)}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal" aria-hidden="true" />
      <p>{FARE_BANNER_TEXT}</p>
    </div>
  );
}

/** Draft copy for Kali's review (ops-board #97 Part A.6). */
export const BEFORE_YOU_BOOK_ITEMS = [
  "Pick your cabin type (inside, ocean view, balcony or suite) so you compare the same thing.",
  "Add taxes, fees and port charges to see the full fare.",
  "Match your exact sail date and number of guests.",
  "Read the deposit and cancellation terms on the cruise line's site.",
] as const;

export function BeforeYouBookChecklist({ className }: { className?: string }) {
  return (
    <section aria-labelledby="before-you-book" className={cn("rounded-xl border border-gray-200 bg-white p-4", className)}>
      <h2 id="before-you-book" className="text-sm font-bold text-navy">Before you book</h2>
      <ul className="mt-2 space-y-1.5">
        {BEFORE_YOU_BOOK_ITEMS.map((item) => (
          <li key={item} className="flex items-start gap-2 text-xs text-gray-600">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
