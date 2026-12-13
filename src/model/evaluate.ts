import { attendanceTable, decimal, decimalDemand, salesDistribution } from "./distributions.ts";
import { ModelError } from "./types.ts";
import type { Decision, EvaluationResult, ModelInput, ValidationField } from "./types.ts";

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

  const { minPrice, maxPrice, priceStep } = input;
  if (minPrice < 0 || maxPrice < minPrice || decimalDemand(input, maxPrice).numerator <= 0n) {
    throw new ModelError("INVALID_PRICE_RANGE", minPrice < 0 ? "minPrice" : "maxPrice",
      "Gunakan 0 <= minPrice <= maxPrice < demandIntercept / priceSensitivity.");
  }
  const min = decimal(minPrice);
  const max = decimal(maxPrice);
  const step = decimal(priceStep);
  const scale = [min.scale, max.scale, step.scale].reduce((a, b) => a > b ? a : b);
  const first = min.units * (scale / min.scale);
  const last = max.units * (scale / max.scale);
  const stride = step.units * (scale / step.scale);
  if ((last - first) % stride !== 0n) {
    throw new ModelError("OFF_GRID_MAX_PRICE", "maxPrice",
      "Pilih maxPrice yang sama dengan minPrice ditambah kelipatan bulat priceStep.");
  }

  const rate = decimal(input.maxOverbookingRate);
  const quotaLimit = BigInt(input.capacity) * (rate.scale + rate.units) / rate.scale;
  const places = scale.toString().length - 1;
  return {
    quotaLimit,
    priceCount: (last - first) / stride + 1n,
    priceAt(index: number) {
      const units = first + BigInt(index) * stride;
      return Number(units.toString() + "e-" + places);
    },
  };
}

export function checkTableSize(quota: number) {
  if (quota > MAX_TABLE_QUOTA) {
    throw new ModelError("QUOTA_TOO_LARGE", "quota",
      "Kurangi kuota, kapasitas, atau maxOverbookingRate hingga kuota maksimum " + MAX_TABLE_QUOTA + ".");
  }
}

/** Prepare once per search. Each price uses one pass over sales for every cap. */
export function prepareEvaluator(input: ModelInput, maxQuota: number) {
  checkTableSize(maxQuota);
  const base = attendanceTable(input, maxQuota, input.showUpRate);
  const stressRate = input.stressShowUpRate;
  const stress = stressRate === undefined ? undefined
    : stressRate === input.showUpRate ? base : attendanceTable(input, maxQuota, stressRate);

  return function evaluatePrice(
    price: number, quota: number, visit?: (result: EvaluationResult) => void,
  ): EvaluationResult {
    const { mass, tail } = salesDistribution(input, price, quota);
    let sales = 0;
    let occupied = 0;
    let overflow = 0;
    let risk = 0;
    let stressRisk = 0;
    let weight = 0;
    let mean = 0;
    let varianceSum = 0;

    // At cap q, every lower sale count retains its mass. All remaining
    // probability sits at q. Merge this endpoint into the prefix temporarily.
    for (let q = 0; ; q++) {
      const row = base[q];
      const conditionalProfit = price * q - row.meanCost;
      const delta = conditionalProfit - mean;
      if (visit || q === quota) {
        const endpoint = tail[q];
        const total = weight + endpoint;
        const expectedProfit = mean + delta * (endpoint / total) - input.fixedCost;
        // Weighted Welford merge plus the conditional variance within each row.
        const variance = (varianceSum + endpoint * row.costVariance
          + weight * endpoint / total * delta * delta) / total;
        const baseRisk = Math.min(1, (risk + endpoint * row.risk) / total);
        const scoreJ = expectedProfit - input.riskAversion * variance;
        if (!Number.isFinite(scoreJ) || !Number.isFinite(variance)) {
          throw new ModelError("NUMERIC_OVERFLOW", "result",
            "Skala harga atau biaya terlalu besar. Gunakan satuan moneter yang lebih besar.");
        }
        const result: EvaluationResult = {
          price, quota: q,
          expectedSales: (sales + endpoint * q) / total,
          expectedProfit,
          profitStdDev: Math.sqrt(variance),
          expectedOccupied: (occupied + endpoint * row.occupied) / total,
          expectedOverflow: (overflow + endpoint * row.overflow) / total,
          baseRisk, scoreJ,
          baseFeasible: baseRisk <= input.maxOverflowProbability,
        };
        if (stress) {
          result.stressRisk = Math.min(1, (stressRisk + endpoint * stress[q].risk) / total);
          result.stressFeasible = result.baseFeasible && result.stressRisk <= input.maxOverflowProbability;
        }
        visit?.(result);
        if (q === quota) return result;
      }

      const probability = mass[q];
      if (probability === 0) continue;
      const nextWeight = weight + probability;
      varianceSum += probability * row.costVariance + weight * probability / nextWeight * delta * delta;
      mean += delta * (probability / nextWeight);
      weight = nextWeight;
      sales += probability * q;
      occupied += probability * row.occupied;
      overflow += probability * row.overflow;
      risk += probability * row.risk;
      if (stress) stressRisk += probability * stress[q].risk;
    }
  };
}

/** Manual prices may be anywhere in the operating interval. */
export function evaluateScenario(input: ModelInput, decision: Decision): EvaluationResult {
  const { quotaLimit } = validateInput(input);
  finite(decision?.price, "price");
  finite(decision?.quota, "quota");
  const { price, quota } = decision;
  integer(quota, "quota");
  range("quota", quota >= 0 && BigInt(quota) <= quotaLimit, "harus antara 0 dan " + quotaLimit + ".");
  range("price", price >= input.minPrice && price <= input.maxPrice, "di luar rentang harga.");
  return prepareEvaluator(input, quota)(price, quota);
}
