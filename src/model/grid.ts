import { decimal } from "./decimal.ts";
import { ModelError, type ModelInput } from "./types.ts";

// Browser guard measured by benchmarks/optimize.ts, including a price-heavy grid.
// The separate table limit bounds the quadratic work of attendance precomputation.
export const MAX_GRID_SIZE = 200_000;

/** Keep the grid implicit until the optimizer has checked its allocation limits. */
export function createGrid(input: ModelInput) {
  const { minPrice, maxPrice, priceStep } = input;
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

export function materializeGrid(grid: ReturnType<typeof createGrid>) {
  const gridSize = Number(grid.priceCount * (grid.quotaLimit + 1n));
  if (gridSize > MAX_GRID_SIZE) {
    throw new ModelError("GRID_TOO_LARGE", "grid",
      "Batas " + MAX_GRID_SIZE + " pasangan. Perbesar priceStep atau persempit rentang harga.");
  }
  const count = Number(grid.priceCount);
  const prices = Float64Array.from({ length: count }, (_, index) => grid.priceAt(index));
  for (let i = 1; i < count; i++) {
    if (prices[i] <= prices[i - 1]) {
      throw new ModelError("PRICE_PRECISION", "priceStep",
        "Perbesar priceStep agar titik harga berurutan dapat dibedakan.");
    }
  }
  return { prices, gridSize };
}
