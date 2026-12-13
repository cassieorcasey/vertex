import { attendanceTable, salesDistribution } from "./distributions.ts";
import { ModelError, type Decision, type EvaluationResult, type ModelInput } from "./types.ts";
import { checkTableSize, validateDecision } from "./validation.ts";

export { checkTableSize, MAX_TABLE_QUOTA, validateInput } from "./validation.ts";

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
  validateDecision(input, decision);
  const { price, quota } = decision;
  return prepareEvaluator(input, quota)(price, quota);
}
