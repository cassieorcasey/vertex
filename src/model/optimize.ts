import { checkTableSize, prepareEvaluator, validateInput } from "./evaluate.ts";
import { ModelError } from "./types.ts";
import type { ModelInput, OptimizationMode, OptimizationResult } from "./types.ts";

// Absolute tolerance in score units, relative to the true maximum on the grid.
export const SCORE_TOLERANCE = 1e-9;
// Browser guard measured by benchmarks/optimize.ts, including a price-heavy grid.
// The separate table limit bounds the quadratic work of attendance precomputation.
export const MAX_GRID_SIZE = 200_000;

export function optimizeScenario(input: ModelInput, mode: OptimizationMode): OptimizationResult {
  if (mode !== "base" && mode !== "stress") {
    throw new ModelError("INVALID_MODE", "mode", "Gunakan mode base atau stress.");
  }
  const grid = validateInput(input);
  if (mode === "stress" && input.stressShowUpRate === undefined) {
    throw new ModelError("MISSING_STRESS_RATE", "stressShowUpRate",
      "Isi stressShowUpRate untuk menjalankan mode stress.");
  }

  const maxQuota = Number(grid.quotaLimit);
  checkTableSize(maxQuota);
  const gridSize = Number(grid.priceCount * (grid.quotaLimit + 1n));
  if (gridSize > MAX_GRID_SIZE) {
    throw new ModelError("GRID_TOO_LARGE", "grid",
      "Batas " + MAX_GRID_SIZE + " pasangan. Perbesar priceStep atau persempit rentang harga.");
  }
  const count = Number(grid.priceCount);
  const prices = Float64Array.from({ length: count }, (_, index) => grid.priceAt(index));
  const evaluatePrice = prepareEvaluator(input, maxQuota);
  const scores = new Float64Array(gridSize).fill(-Infinity);
  const cappedQuota = Math.min(maxQuota, input.capacity);
  let bestScore = -Infinity;
  let cappedScore = -Infinity;
  let feasibleCount = 0;
  for (let i = 0; i < count; i++) {
    if (i > 0 && prices[i] <= prices[i - 1]) {
      throw new ModelError("PRICE_PRECISION", "priceStep",
        "Perbesar priceStep agar titik harga berurutan dapat dibedakan.");
    }
    evaluatePrice(prices[i], maxQuota, result => {
      if (!(mode === "base" ? result.baseFeasible : result.stressFeasible)) return;
      feasibleCount++;
      scores[result.quota * count + i] = result.scoreJ;
      bestScore = Math.max(bestScore, result.scoreJ);
      if (result.quota <= cappedQuota) cappedScore = Math.max(cappedScore, result.scoreJ);
    });
  }

  // Quota-major order resolves ties globally, avoiding chained pairwise ties.
  // Q=0 is always feasible, so both scans include at least one candidate.
  function select(maximum: number, limit: number) {
    for (let q = 0; q <= limit; q++) {
      for (let i = 0; i < count; i++) {
        if (maximum - scores[q * count + i] <= SCORE_TOLERANCE) {
          return evaluatePrice(prices[i], q);
        }
      }
    }
    throw new Error("Kandidat layak tidak ditemukan pada kisi yang valid.");
  }

  return {
    status: "completed",
    mode, gridSize, feasibleCount,
    best: select(bestScore, maxQuota),
    withoutOverbooking: select(cappedScore, cappedQuota),
  };
}
