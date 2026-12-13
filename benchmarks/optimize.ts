import { PDF_PRESET, STRESS_EXAMPLE } from "../src/data/presets.ts";
import { optimizeScenario } from "../src/model/optimize.ts";
import type { ModelInput, OptimizationMode } from "../src/model/types.ts";

// Measure the entire optimization including validation and both result lookups.
// Warm each workload separately. A fresh conditional table is built on every run.
function measure(name: string, input: ModelInput, mode: OptimizationMode) {
  const reference = optimizeScenario(input, mode);
  for (let i = 0; i < 4; i++) optimizeScenario(input, mode);
  const times: number[] = [];
  for (let i = 0; i < 25; i++) {
    const start = performance.now();
    const result = optimizeScenario(input, mode);
    times.push(performance.now() - start);
    if (result.best.scoreJ !== reference.best.scoreJ || result.gridSize !== reference.gridSize) {
      throw new Error("Inconsistent benchmark result: " + name);
    }
  }
  times.sort((a, b) => a - b);
  console.log(name, mode, reference.gridSize, "pairs, median", times[12].toFixed(2),
    "ms, p95", times[23].toFixed(2), "ms");
}

measure("PDF", PDF_PRESET, "base");
measure("PDF + stress rate", STRESS_EXAMPLE, "base");
measure("PDF + stress rate", STRESS_EXAMPLE, "stress");
measure("Fine steps", { ...STRESS_EXAMPLE, priceStep: 0.2 }, "stress");
measure("Wide grid", {
  ...STRESS_EXAMPLE, capacity: 499, maxOverbookingRate: 0,
  minPrice: 0, maxPrice: 199.5, priceStep: 0.5,
}, "stress");
measure("Large table", {
  ...STRESS_EXAMPLE, demandIntercept: 1100, capacity: 500, maxOverbookingRate: 1,
  minPrice: 0, maxPrice: 198,
}, "stress");
measure("Many prices", {
  ...STRESS_EXAMPLE, capacity: 1, maxOverbookingRate: 0,
  minPrice: 0, maxPrice: 99.999, priceStep: 0.001,
}, "stress");
