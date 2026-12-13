import { test } from "node:test";
import assert from "node:assert/strict";
import { STRESS_EXAMPLE } from "../src/data/presets.ts";
import { evaluateScenario, MAX_TABLE_QUOTA } from "../src/model/evaluate.ts";
import { optimizeScenario, MAX_GRID_SIZE } from "../src/model/optimize.ts";
import { ModelError } from "../src/model/types.ts";
import type { ModelInput, ValidationCode, ValidationField } from "../src/model/types.ts";

const decision = { price: 107, quota: 112 };

function rejects(run: () => unknown, code: ValidationCode, field: ValidationField) {
  assert.throws(run, error => error instanceof ModelError && error.code === code
    && error.field === field && error.message.length > 0);
}

test("all numeric fields must be finite in both public APIs", () => {
  for (const value of [NaN, Infinity, -Infinity]) {
    for (const field of Object.keys(STRESS_EXAMPLE) as (keyof ModelInput)[]) {
      const input = { ...STRESS_EXAMPLE, [field]: value };
      rejects(() => evaluateScenario(input, decision), "NON_FINITE", field);
      rejects(() => optimizeScenario(input, "base"), "NON_FINITE", field);
    }
    for (const field of ["price", "quota"] as const) {
      rejects(() => evaluateScenario(STRESS_EXAMPLE, { ...decision, [field]: value }),
        "NON_FINITE", field);
    }
  }
});

const invalid: [keyof ModelInput, number, ValidationCode][] = [
  ["capacity", 0, "OUT_OF_RANGE"], ["capacity", -1, "OUT_OF_RANGE"],
  ["capacity", 1.1, "INVALID_INTEGER"], ["capacity", 2 ** 53, "INVALID_INTEGER"],
  ["demandIntercept", 0, "OUT_OF_RANGE"], ["priceSensitivity", 0, "OUT_OF_RANGE"],
  ["demandStdDev", -1, "OUT_OF_RANGE"], ["priceStep", 0, "OUT_OF_RANGE"],
  ["minPrice", -1, "INVALID_PRICE_RANGE"], ["maxPrice", 39, "INVALID_PRICE_RANGE"],
  ["maxPrice", 200, "INVALID_PRICE_RANGE"], ["maxPrice", 201, "INVALID_PRICE_RANGE"],
  ["maxPrice", 179.2, "OFF_GRID_MAX_PRICE"], ["showUpRate", 0, "OUT_OF_RANGE"],
  ["showUpRate", 1.1, "OUT_OF_RANGE"], ["stressShowUpRate", 0.87, "OUT_OF_RANGE"],
  ["stressShowUpRate", 1.01, "OUT_OF_RANGE"], ["variableCost", -1, "OUT_OF_RANGE"],
  ["fixedCost", -1, "OUT_OF_RANGE"], ["overflowCost", -1, "OUT_OF_RANGE"],
  ["quadraticPenalty", -1, "OUT_OF_RANGE"], ["maxOverbookingRate", -1, "OUT_OF_RANGE"],
  ["maxOverbookingRate", 1.01, "OUT_OF_RANGE"],
  ["riskAversion", -1, "OUT_OF_RANGE"], ["maxOverflowProbability", -0.01, "OUT_OF_RANGE"],
  ["maxOverflowProbability", 1.01, "OUT_OF_RANGE"],
];
for (const [field, value, code] of invalid) {
  test("reject " + field + "=" + value, () => {
    const input = { ...STRESS_EXAMPLE, [field]: value };
    rejects(() => evaluateScenario(input, decision), code, field);
    rejects(() => optimizeScenario(input, "stress"), code, field);
  });
}

test("invalid decision and unsupported modes", () => {
  for (const quota of [-1, 121]) {
    rejects(() => evaluateScenario(STRESS_EXAMPLE, { ...decision, quota }), "OUT_OF_RANGE", "quota");
  }
  for (const price of [39, 181]) {
    rejects(() => evaluateScenario(STRESS_EXAMPLE, { ...decision, price }), "OUT_OF_RANGE", "price");
  }
  rejects(() => evaluateScenario(STRESS_EXAMPLE, { ...decision, quota: 1.1 }), "INVALID_INTEGER", "quota");
  // @ts-expect-error Exercise untyped callers passing an unsupported mode.
  rejects(() => optimizeScenario(STRESS_EXAMPLE, "other"), "INVALID_MODE", "mode");
  rejects(() => optimizeScenario({ ...STRESS_EXAMPLE, stressShowUpRate: undefined }, "stress"),
    "MISSING_STRESS_RATE", "stressShowUpRate");
});

test("decimal demand cutoff remains excluded even when division rounds up", () => {
  const input = { ...STRESS_EXAMPLE, demandIntercept: 0.07, priceSensitivity: 0.01,
    minPrice: 0, maxPrice: 7 };
  rejects(() => optimizeScenario(input, "base"), "INVALID_PRICE_RANGE", "maxPrice");
});

test("valid zero parameters and closed endpoints", () => {
  const input = {
    ...STRESS_EXAMPLE, minPrice: 0, maxPrice: 0, showUpRate: 1, stressShowUpRate: 1,
    variableCost: 0, fixedCost: 0, overflowCost: 0, quadraticPenalty: 0, demandStdDev: 0,
    riskAversion: 0, maxOverbookingRate: 0, maxOverflowProbability: 0,
  };
  const result = optimizeScenario(input, "stress");
  assert.equal(result.gridSize, 101);
  assert.equal(result.feasibleCount, 101);
  assert.deepEqual(result.best, result.withoutOverbooking);
});

test("guard grid and table sizes before allocation", () => {
  const input = { ...STRESS_EXAMPLE, capacity: 1, maxOverbookingRate: 0, minPrice: 0,
    maxPrice: MAX_GRID_SIZE / 2, demandIntercept: MAX_GRID_SIZE };
  rejects(() => optimizeScenario(input, "base"), "GRID_TOO_LARGE", "grid");
  const large = { ...input, capacity: MAX_TABLE_QUOTA + 1 };
  rejects(() => optimizeScenario(large, "base"), "QUOTA_TOO_LARGE", "quota");
  rejects(() => evaluateScenario(large, { price: 1, quota: large.capacity }), "QUOTA_TOO_LARGE", "quota");
  assert.equal(evaluateScenario(input, { price: 1, quota: 1 }).quota, 1);
});

test("reject indistinguishable grid points and overflowing profit variance", () => {
  rejects(() => optimizeScenario({ ...STRESS_EXAMPLE, minPrice: 1e16, maxPrice: 1e16 + 4,
    demandIntercept: 2e16, priceStep: 1 }, "base"), "PRICE_PRECISION", "priceStep");
  rejects(() => evaluateScenario({ ...STRESS_EXAMPLE, variableCost: 1e200 }, decision),
    "NUMERIC_OVERFLOW", "result");
});
