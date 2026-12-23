import { afterEach, beforeEach, vi } from "vitest";
import { MATERIAL_PRICE_FACTS } from "../data/price-facts";

/** The ISO date one day after the given ISO date. */
export function dayAfter(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Runs each test in the file on the last day when every material price fact is
 * within its recheck date. The calculator asks for a quote once a price
 * expires, so tests of its arithmetic would otherwise fail as time passes.
 * Overdue facts are reported by price-facts.freshness.test.ts instead.
 */
export function freezePriceFactsClock() {
  beforeEach(() => {
    const earliest = MATERIAL_PRICE_FACTS.map((fact) => fact.recheckBy).sort()[0];
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${earliest}T12:00:00Z`) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}
