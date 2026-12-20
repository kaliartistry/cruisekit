export type FareDisplayState = "fresh-number" | "cta" | "blocked-cta";

export interface FareDisplayInput {
  cruiseLine?: string;
  cruiseLineId?: string;
  startingPrice: number | null | undefined;
  priceLastChecked: string | null | undefined;
}

export interface FareDisplayPolicy {
  providers?: Record<string, { access?: string } | undefined>;
}

export declare const FRESH_FARE_MAX_AGE_HOURS: number;
export declare const FRESH_FARE_MAX_AGE_MS: number;
export declare const FARE_BANNER_THRESHOLD: number;
export declare function blockedProviders(policy: FareDisplayPolicy | null | undefined): Set<string> | null;
export declare function parseCheckedAt(checkedAt: string | null | undefined): number | null;
export declare function isFreshFareTimestamp(checkedAt: string | null | undefined, now?: Date | number): boolean;
export declare function fareDisplayState(
  sailing: FareDisplayInput,
  policy: FareDisplayPolicy | null | undefined,
  now?: Date,
): FareDisplayState;
export declare function shouldShowFareBanner(states: FareDisplayState[]): boolean;
