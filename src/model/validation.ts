import { decimalDemand } from "./decimal.ts";
import { createGrid } from "./grid.ts";
import { ModelError } from "./types.ts";
import type { Decision, ModelInput, ValidationField } from "./types.ts";

// Bound the conditional table independently of the number of price points.
export const MAX_TABLE_QUOTA = 1000;

function finite(value: number, field: ValidationField) {
  if (!Number.isFinite(value)) {
    throw new ModelError("NON_FINITE", field, field + " harus berupa angka berhingga.");
  }
}

function range(field: ValidationField, valid: boolean, rule: string) {
  if (!valid) throw new ModelError("OUT_OF_RANGE", field, field + " " + rule);
}

function integer(value: number, field: "capacity" | "quota") {
  if (!Number.isSafeInteger(value)) {
    throw new ModelError("INVALID_INTEGER", field, field + " harus bilangan bulat aman.");
  }
}

const required = [
  "capacity", "demandIntercept", "priceSensitivity", "demandStdDev",
  "minPrice", "maxPrice", "priceStep", "showUpRate", "variableCost",
  "fixedCost", "overflowCost", "quadraticPenalty", "maxOverbookingRate",
  "maxOverflowProbability", "riskAversion",
] as const;

export function validateInput(input: ModelInput) {
  for (const field of required) finite(input?.[field], field);
  integer(input.capacity, "capacity");
  for (const field of ["capacity", "demandIntercept", "priceSensitivity", "priceStep"] as const) {
    range(field, input[field] > 0, "harus positif.");
  }
  for (const field of [
    "demandStdDev", "variableCost", "fixedCost", "overflowCost",
    "quadraticPenalty", "riskAversion",
  ] as const) {
    range(field, input[field] >= 0, "harus nol atau positif.");
  }
  const { showUpRate, stressShowUpRate, maxOverflowProbability } = input;
  range("maxOverbookingRate", input.maxOverbookingRate >= 0 && input.maxOverbookingRate <= 1,
    "harus dalam [0, 1].");
  range("showUpRate", showUpRate > 0 && showUpRate <= 1, "harus dalam (0, 1].");
  range("maxOverflowProbability", maxOverflowProbability >= 0 && maxOverflowProbability <= 1,
    "harus dalam [0, 1].");
  if (stressShowUpRate !== undefined) {
    finite(stressShowUpRate, "stressShowUpRate");
    range("stressShowUpRate", stressShowUpRate >= showUpRate && stressShowUpRate <= 1,
      "harus antara showUpRate dan 1.");
  }

  const { minPrice, maxPrice } = input;
  if (minPrice < 0 || maxPrice < minPrice || decimalDemand(input, maxPrice).numerator <= 0n) {
    throw new ModelError("INVALID_PRICE_RANGE", minPrice < 0 ? "minPrice" : "maxPrice",
      "Gunakan 0 <= minPrice <= maxPrice < demandIntercept / priceSensitivity.");
  }
  return createGrid(input);
}

export function checkTableSize(quota: number) {
  if (quota > MAX_TABLE_QUOTA) {
    throw new ModelError("QUOTA_TOO_LARGE", "quota",
      "Kurangi kuota, kapasitas, atau maxOverbookingRate hingga kuota maksimum " + MAX_TABLE_QUOTA + ".");
  }
}

export function validateDecision(input: ModelInput, decision: Decision) {
  const { quotaLimit } = validateInput(input);
  finite(decision?.price, "price");
  finite(decision?.quota, "quota");
  const { price, quota } = decision;
  integer(quota, "quota");
  range("quota", quota >= 0 && BigInt(quota) <= quotaLimit, "harus antara 0 dan " + quotaLimit + ".");
  range("price", price >= input.minPrice && price <= input.maxPrice, "di luar rentang harga.");
}
