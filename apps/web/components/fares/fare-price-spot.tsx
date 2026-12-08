"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";
import {
  dealFareState,
  freshFareLine,
  todaysPriceSheetText,
  todaysPriceUrl,
  typicalRangeLine,
  usePageLoadNow,
  type FareDisplayDeal,
} from "@/lib/fares/display";

const EXTERNAL_REL = "noopener noreferrer";

/**
 * Sheet + Continue. Says "with your ship and dates filled in" only when the URL
 * proves both; otherwise plain handoff copy (see todaysPriceSheetText).
 */
export function TodaysPriceSheet({
  deal,
  open,
  onOpenChange,
}: {
  deal: FareDisplayDeal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const url = todaysPriceUrl(deal);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Get today&apos;s price</DialogTitle>
          <DialogDescription>{todaysPriceSheetText(deal)}</DialogDescription>
        </DialogHeader>
        {url && (
          <a
            href={url}
            target="_blank"
            rel={EXTERNAL_REL}
            onClick={() => onOpenChange(false)}
            className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-teal px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-teal-dark"
          >
            Continue
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** "Get today's price" button that opens the sheet. */
export function GetTodaysPriceButton({
  deal,
  className,
  defaultOpen = false,
}: {
  deal: FareDisplayDeal;
  className?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (!todaysPriceUrl(deal)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex min-h-11 items-center justify-center rounded-lg bg-teal px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-teal-dark",
          className,
        )}
      >
        Get today&apos;s price
      </button>
      <TodaysPriceSheet deal={deal} open={open} onOpenChange={setOpen} />
    </>
  );
}

/**
 * The price spot on a sailing card.
 * - fresh-number (checked within 72h at page load): "From $649 per person · checked Dec 6"
 *   plus a small "See today's price" link.
 * - cta / blocked-cta: no number, just the "Get today's price" button, and a
 *   typical range line only when real range data exists (none today).
 */
export default function FarePriceSpot({
  deal,
  align = "right",
  className,
  freshClassName,
}: {
  deal: FareDisplayDeal;
  align?: "left" | "right";
  className?: string;
  /** Extra classes for the number state only (e.g. a backing over an image). */
  freshClassName?: string;
}) {
  const now = usePageLoadNow();
  const state = dealFareState(deal, now);
  const url = todaysPriceUrl(deal);
  const range = typicalRangeLine();
  const alignClass = align === "right" ? "text-right items-end" : "text-left items-start";

  if (state === "fresh-number") {
    return (
      <div className={cn("flex flex-col gap-0.5", alignClass, className, freshClassName)} data-fare-state={state}>
        <p className="font-price text-sm font-bold text-navy leading-snug">{freshFareLine(deal)}</p>
        {url && (
          <a href={url} target="_blank" rel={EXTERNAL_REL} className="text-[11px] font-semibold text-teal underline-offset-2 hover:underline">
            See today&apos;s price
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-1", alignClass, className)} data-fare-state={state}>
      <GetTodaysPriceButton deal={deal} />
      {range && <p className="text-[11px] text-gray-400">{range}</p>}
    </div>
  );
}
