import type { ModelInput } from "../model/types.ts";

export const MODEL_VERSION = "0.1.0";

export const MODEL_UNITS = {
  price: "satuan moneter PDF per tiket",
  costs: "satuan moneter PDF",
  priceSensitivity: "tiket per satuan harga",
  demand: "tiket",
  capacity: "kursi",
  attendance: "orang",
  rates: "proporsi",
  quadraticPenalty: "satuan moneter PDF per orang kuadrat",
  riskAversion: "kebalikan satuan moneter PDF",
} as const;

export const PDF_PRESET = {
  capacity: 100,
  demandIntercept: 200,
  priceSensitivity: 1,
  demandStdDev: 12,
  minPrice: 40,
  maxPrice: 180,
  priceStep: 1,
  showUpRate: 0.88,
  variableCost: 20,
  fixedCost: 3000,
  overflowCost: 150,
  quadraticPenalty: 25,
  maxOverbookingRate: 0.20,
  maxOverflowProbability: 0.05,
  riskAversion: 0.0002,
} as const satisfies ModelInput;

export const STRESS_EXAMPLE = {
  ...PDF_PRESET,
  stressShowUpRate: 0.93,
} as const satisfies ModelInput;
