import { expect, it } from "vitest";
import { MATERIAL_PRICE_FACTS, priceFactIsStale } from "./price-facts";

// Runs on the real date, separately from the code tests:
// pnpm --filter web test:price-freshness
it("has no material price fact past its recheck date", () => {
  const overdue = MATERIAL_PRICE_FACTS.filter((fact) => priceFactIsStale(fact))
    .map((fact) => `${fact.recheckBy}  ${fact.id}  ${fact.sourceUrl}`)
    .sort();
  expect(
    overdue,
    `${overdue.length} of ${MATERIAL_PRICE_FACTS.length} price facts are past recheckBy:\n${overdue.join("\n")}\n`,
  ).toEqual([]);
});
