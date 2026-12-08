"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { CabinType } from "@cruise/shared/types";
import CalculatorForm from "@/components/calculator/calculator-form";
import { GetTodaysPriceButton } from "@/components/fares/fare-price-spot";
import { getDealById } from "@/lib/data/real-deals";
import { farePolicy, usePageLoadNow } from "@/lib/fares/display";
import { fareDisplayState } from "../../../../shared/fares/fare-display-state.mjs";

function CalculatorFormWithSearchParams() {
  const searchParams = useSearchParams();
  const now = usePageLoadNow();

  // Parse `line` param: comma-separated string -> string[]
  const lineParam = searchParams.get("line");
  const defaultCruiseLineIds = lineParam
    ? lineParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 2)
    : undefined;

  // Parse `duration` param
  const durationParam = searchParams.get("duration");
  const defaultDuration =
    durationParam && !isNaN(parseInt(durationParam, 10))
      ? parseInt(durationParam, 10)
      : undefined;

  // Parse `adults` param
  const adultsParam = searchParams.get("adults");
  const defaultAdults =
    adultsParam && !isNaN(parseInt(adultsParam, 10))
      ? parseInt(adultsParam, 10)
      : undefined;

  // Parse `month` param (0-indexed: 0=Jan, 11=Dec)
  const monthParam = searchParams.get("month");
  const defaultMonth =
    monthParam && !isNaN(parseInt(monthParam, 10))
      ? Math.min(11, Math.max(0, parseInt(monthParam, 10)))
      : undefined;

  // Parse `fare` param (pre-fill base fare from deal cards). Same shared
  // 72-hour rule as the sailing cards: an older, undated or blocked-line fare
  // is never treated as current, so the input stays empty.
  const fareParam = searchParams.get("fare");
  const fareIsFresh =
    !!now &&
    !!fareParam &&
    searchParams.get("unit") === "booking" &&
    fareDisplayState(
      { cruiseLine: defaultCruiseLineIds?.[0], startingPrice: parseFloat(fareParam), priceLastChecked: searchParams.get("checked") },
      farePolicy,
      now,
    ) === "fresh-number";
  const defaultFare = fareIsFresh ? fareParam! : undefined;
  const cabinParam = searchParams.get("cabin");
  const defaultCabinType = defaultFare && cabinParam && ["inside", "oceanview", "balcony", "suite"].includes(cabinParam)
    ? cabinParam as CabinType : undefined;

  const sailingContext = {
    sailingId: searchParams.get("sailing") ?? undefined,
    shipName: searchParams.get("ship") ?? undefined,
    departureDate: searchParams.get("departure") ?? undefined,
    returnDate: searchParams.get("return") ?? undefined,
    departurePort: searchParams.get("port") ?? undefined,
    region: searchParams.get("region") ?? undefined,
  };

  const sailingDeal = sailingContext.sailingId ? getDealById(sailingContext.sailingId) : undefined;

  return (
    <>
    {sailingDeal && !defaultFare && (
      <div className="mb-4 flex flex-col gap-2 rounded-xl border border-teal/20 bg-teal/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-navy">
          Add the fare for {sailingDeal.shipName} to see your true total. Get today&apos;s price from {sailingDeal.cruiseLine}, then enter it below.
        </p>
        <GetTodaysPriceButton deal={sailingDeal} className="shrink-0" />
      </div>
    )}
    <CalculatorForm
      key={defaultFare ? "fresh-fare" : "no-fare"}
      defaultCruiseLineIds={defaultCruiseLineIds}
      defaultDuration={defaultDuration}
      defaultAdults={defaultAdults}
      defaultMonth={defaultMonth}
      defaultFare={defaultFare}
      defaultCabinType={defaultCabinType}
      sailingContext={sailingContext}
    />
    </>
  );
}

export default function CalculatorWithParams() {
  return (
    <Suspense fallback={<div className="h-96 flex items-center justify-center text-gray-400">Loading calculator...</div>}>
      <CalculatorFormWithSearchParams />
    </Suspense>
  );
}
