import { test } from "node:test";
import assert from "node:assert/strict";
import { PDF_PRESET, STRESS_EXAMPLE } from "../src/data/presets.ts";
import { attendanceTable, normalUpperTail, salesDistribution } from "../src/model/distributions.ts";
import { evaluateScenario } from "../src/model/evaluate.ts";
import { optimizeScenario, SCORE_TOLERANCE } from "../src/model/optimize.ts";
import type { EvaluationResult, ModelInput } from "../src/model/types.ts";

function close(actual: number, expected: number, tolerance = 1e-11) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + " != " + expected);
}

function rounded(result: EvaluationResult) {
  return [
    result.price, result.quota, result.expectedProfit.toFixed(2),
    (result.baseRisk * 100).toFixed(2),
    ((result.stressRisk ?? NaN) * 100).toFixed(2), result.scoreJ.toFixed(2),
  ];
}

for (const mode of ["base", "stress"] as const) {
  test("reproduce PDF grid and exact manual metrics in " + mode, () => {
    const output = optimizeScenario(STRESS_EXAMPLE, mode);
    assert.equal(output.status, "completed");
    assert.equal(output.mode, mode);
    assert.equal(output.gridSize, 17_061);
    assert.equal(output.feasibleCount, mode === "base" ? 16_313 : 15_890);
    assert.deepEqual(rounded(output.withoutOverbooking),
      [111, 100, "5164.95", "0.00", "0.00", "4979.01"]);
    assert.deepEqual(rounded(output.best), mode === "base"
      ? [107, 112, "5235.70", "2.27", "9.92", "5030.12"]
      : [108, 107, "5220.70", "0.25", "4.73", "5022.43"]);
    for (const result of [output.best, output.withoutOverbooking]) {
      assert.deepEqual(evaluateScenario(STRESS_EXAMPLE, result), result);
    }
    assert.equal(output.best.baseFeasible, true);
    assert.equal(output.best.stressFeasible, mode === "stress");
  });
}

test("optional and equal stress rates", () => {
  const plain = optimizeScenario(PDF_PRESET, "base");
  assert.equal(plain.best.stressRisk, undefined);
  assert.equal(plain.best.stressFeasible, undefined);
  const equal = optimizeScenario({ ...PDF_PRESET, stressShowUpRate: 0.88 }, "stress");
  assert.equal(equal.best.baseRisk, equal.best.stressRisk);
  assert.equal(equal.best.scoreJ, plain.best.scoreJ);
  assert.equal(equal.feasibleCount, plain.feasibleCount);
});

test("zero quota and quotas within capacity", () => {
  const zero = evaluateScenario(STRESS_EXAMPLE, { price: 80, quota: 0 });
  assert.deepEqual(zero, {
    price: 80, quota: 0, expectedProfit: -3000, scoreJ: -3000, profitStdDev: 0,
    expectedSales: 0, expectedOccupied: 0, expectedOverflow: 0,
    baseRisk: 0, stressRisk: 0, baseFeasible: true, stressFeasible: true,
  });
  for (const showUpRate of [1e-8, 0.2, 0.88, 0.999999, 1]) {
    for (const quota of [1, 50, 100]) {
      const result = evaluateScenario({ ...PDF_PRESET, showUpRate, stressShowUpRate: 1 },
        { price: 111, quota });
      assert.equal(result.baseRisk, 0);
      assert.equal(result.stressRisk, 0);
      assert.equal(result.expectedOverflow, 0);
      close(result.expectedOccupied, showUpRate * result.expectedSales);
    }
  }
});

test("certain attendance follows the distribution of sales", () => {
  const input = { ...PDF_PRESET, showUpRate: 1 };
  const result = evaluateScenario(input, { price: 95, quota: 117 });
  const { mass, tail } = salesDistribution(input, 95, 117);
  close(result.baseRisk, tail[101]);
  close(result.expectedOverflow, mass.reduce((a, v, s) => a + v * Math.max(0, s - 100), 0));
  close(result.expectedOccupied + result.expectedOverflow, result.expectedSales);
  attendanceTable(input, 117, 1).forEach((row, s) => {
    assert.equal(row.occupied + row.overflow, s);
    assert.equal(row.costVariance, 0);
  });
});

test("deterministic demand floors, caps, and preserves decimal integer boundaries", () => {
  const input = { ...PDF_PRESET, demandStdDev: 0, maxPrice: 199.5, priceStep: 0.5 };
  for (const [price, quota, sold] of [[199.5, 10, 0], [195.25, 10, 4], [190, 10, 10], [50, 9, 9]]) {
    const result = evaluateScenario(input, { price, quota });
    assert.equal(result.expectedSales, sold);
    assert.equal(result.expectedProfit, price * sold - sold * input.showUpRate * 20 - 3000);
  }
  const exact = { ...input, minPrice: 0, maxPrice: 1, demandIntercept: 1.2, priceSensitivity: 0.2 };
  assert.equal(evaluateScenario(exact, { price: 1, quota: 3 }).expectedSales, 1);
});

test("profit for zero, one, and multiple excess attendees", () => {
  const input = { ...PDF_PRESET, demandStdDev: 0, showUpRate: 1 };
  for (const [quota, profit] of [[100, 3000], [101, 2897.5], [104, 2440]]) {
    const row = evaluateScenario(input, { price: 80, quota });
    assert.equal(row.expectedProfit, profit);
    assert.equal(row.profitStdDev, 0);
    assert.equal(row.scoreJ, profit);
    assert.equal(row.expectedOverflow, quota - 100);
    assert.equal(row.baseRisk, quota > 100 ? 1 : 0);
  }
});

const boundary = {
  ...PDF_PRESET, capacity: 1, maxOverbookingRate: 1, minPrice: 80, maxPrice: 80,
  demandStdDev: 0, showUpRate: 0.5, maxOverflowProbability: 0.25,
  overflowCost: 0, quadraticPenalty: 0, variableCost: 0,
};

test("raw risk at the limit is accepted, even one representable step over is rejected", () => {
  const decision = { price: 80, quota: 2 };
  const strict = { ...boundary, maxOverflowProbability: 0.25 - 2 ** -55 };
  assert.equal(evaluateScenario(boundary, decision).baseRisk, 0.25);
  assert.equal(optimizeScenario(boundary, "base").best.quota, 2);
  const row = evaluateScenario(strict, decision);
  assert.equal(row.baseRisk.toFixed(4), strict.maxOverflowProbability.toFixed(4));
  assert.equal(row.baseFeasible, false);
  assert.equal(optimizeScenario(strict, "base").best.quota, 1);
  for (const scenario of [boundary, strict]) {
    const input = { ...scenario, showUpRate: 0.2, stressShowUpRate: 0.5 };
    const result = evaluateScenario(input, decision);
    assert.equal(result.baseFeasible, true);
    assert.equal(result.stressFeasible, scenario === boundary);
    assert.equal(optimizeScenario(input, "stress").best.quota, scenario === boundary ? 2 : 1);
  }
});

test("normal survival function retains extreme tails", () => {
  for (const [z, expected] of [[0, 0.5], [1, 0.15865525393145705],
    [2, 0.02275013194817921], [8, 6.220960574271784e-16], [20, 2.753624118606234e-89]]) {
    close(normalUpperTail(z) / expected, 1, 1e-13);
    close(normalUpperTail(-z) + normalUpperTail(z), 1);
  }
  assert.equal(normalUpperTail(Infinity), 0);
  assert.equal(normalUpperTail(-Infinity), 1);
});

test("sales masses normalize and fold correctly at the sales cap", () => {
  for (const demandStdDev of [0, 1e-8, 0.1, 12, 1e4]) {
    for (const price of [40, 107, 180]) {
      for (const quota of [0, 1, 90, 120]) {
        const { mass, tail } = salesDistribution({ ...PDF_PRESET, demandStdDev }, price, quota);
        close(mass.reduce((a, x) => a + x, 0), 1);
        assert.ok(mass.every(x => x >= 0 && x <= 1));
        assert.equal(tail[0], 1);
        assert.equal(mass[quota], tail[quota]);
        for (let s = 0; s < quota; s++) close(mass[s], tail[s] - tail[s + 1]);
      }
    }
  }
});

test("very narrow normal intervals keep positive mass", () => {
  const { mass } = salesDistribution({ ...PDF_PRESET, demandStdDev: 1e18 }, 100, 110);
  close(mass[100] * 1e18, 1 / Math.sqrt(2 * Math.PI));
  close(mass.reduce((a, x) => a + x, 0), 1);
});

test("all grid rows match a direct manual search for either constraint policy", () => {
  const input = { ...STRESS_EXAMPLE, demandIntercept: 16, capacity: 5, demandStdDev: 2,
    minPrice: 2, maxPrice: 11, priceStep: 0.5, maxOverbookingRate: 0.8,
    fixedCost: 0, variableCost: 1, overflowCost: 2, quadraticPenalty: 1 };
  const rows: EvaluationResult[] = [];
  for (let quota = 0; quota <= 9; quota++) {
    for (let price = 2; price <= 11; price += 0.5) {
      rows.push(evaluateScenario(input, { price, quota }));
    }
  }
  function winner(candidates: EvaluationResult[]) {
    const highest = Math.max(...candidates.map(r => r.scoreJ));
    return candidates.find(r => highest - r.scoreJ <= SCORE_TOLERANCE);
  }
  for (const mode of ["base", "stress"] as const) {
    const result = optimizeScenario(input, mode);
    const feasible = rows.filter(row => mode === "base" ? row.baseFeasible : row.stressFeasible);
    assert.equal(result.gridSize, rows.length);
    assert.equal(result.feasibleCount, feasible.length);
    assert.deepEqual(result.best, winner(feasible));
    assert.deepEqual(result.withoutOverbooking, winner(feasible.filter(r => r.quota <= input.capacity)));
  }
});

test("binomial moments remain stable when probability at zero underflows", () => {
  for (const theta of [0.001, 0.5, 0.999]) {
    const input = { ...PDF_PRESET, variableCost: 1, overflowCost: 0, quadraticPenalty: 0 };
    const row = attendanceTable(input, 1000, theta)[1000];
    close(row.occupied + row.overflow, 1000 * theta);
    close(row.meanCost, 1000 * theta);
    close(row.costVariance, 1000 * theta * (1 - theta));
    assert.ok(row.risk >= 0 && row.risk <= 1);
  }
});

test("total variance matches independent enumeration of every attendance outcome", () => {
  const input: ModelInput = {
    ...PDF_PRESET, capacity: 2, maxOverbookingRate: 1, demandIntercept: 10,
    minPrice: 1, maxPrice: 9, demandStdDev: 1.2, showUpRate: 0.6, fixedCost: 17,
  };
  const { mass } = salesDistribution(input, 7, 4);
  let mean = 0;
  let second = 0;
  let risk = 0;
  let total = 0;
  for (let s = 0; s <= 4; s++) {
    for (let bits = 0; bits < 2 ** s; bits++) {
      const n = bits.toString(2).split("1").length - 1;
      const prob = mass[s] * 0.6 ** n * 0.4 ** (s - n);
      const excess = Math.max(0, n - 2);
      const profit = 7 * s - 20 * n - 17 - 150 * excess - 12.5 * excess ** 2;
      total += prob;
      mean += prob * profit;
      second += prob * profit ** 2;
      if (excess > 0) risk += prob;
    }
  }
  const result = evaluateScenario(input, { price: 7, quota: 4 });
  close(total, 1);
  close(result.expectedProfit, mean);
  close(result.profitStdDev ** 2, second - mean ** 2, 1e-9);
  close(result.baseRisk, risk);
});

test("decimal grid and quota floor are exact, including scientific notation", () => {
  const input = { ...boundary, minPrice: 0.1, maxPrice: 0.3, priceStep: 0.1,
    capacity: 100, maxOverbookingRate: 0.15, maxOverflowProbability: 1 };
  const result = optimizeScenario(input, "base");
  assert.equal(result.gridSize, 3 * 116);
  assert.equal(result.best.price, 0.3);
  assert.equal(result.best.quota, 115);
  assert.equal(result.withoutOverbooking.quota, 100);
  const tiny = optimizeScenario({ ...input, minPrice: 0, maxPrice: 3e-7, priceStep: 1e-7 }, "base");
  assert.equal(tiny.gridSize, 4 * 116);
  assert.equal(tiny.best.price, 3e-7);
});

test("tie order uses global maximum, then smallest quota and lowest price", () => {
  const common = { ...boundary, minPrice: 0, maxPrice: 1.2e-9, priceStep: 0.4e-9,
    maxOverbookingRate: 0, fixedCost: 0 };
  assert.equal(SCORE_TOLERANCE, 1e-9);
  const best = optimizeScenario(common, "base").best;
  assert.equal(best.quota, 1);
  assert.equal(best.price, 0.4e-9);
  const tied = optimizeScenario({ ...common, maxPrice: 0.8e-9 }, "base").best;
  assert.equal(tied.quota, 0);
  assert.equal(tied.price, 0);
});
