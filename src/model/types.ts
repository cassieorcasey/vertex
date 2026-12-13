export interface ModelInput {
  capacity: number;
  demandIntercept: number;
  priceSensitivity: number;
  demandStdDev: number;
  minPrice: number;
  maxPrice: number;
  priceStep: number;
  showUpRate: number;
  stressShowUpRate?: number;
  variableCost: number;
  fixedCost: number;
  overflowCost: number;
  quadraticPenalty: number;
  maxOverbookingRate: number;
  maxOverflowProbability: number;
  riskAversion: number;
}

export interface Decision {
  price: number;
  quota: number;
}

export type OptimizationMode = "base" | "stress";

export interface EvaluationResult extends Decision {
  expectedSales: number;
  expectedProfit: number;
  profitStdDev: number;
  expectedOccupied: number;
  expectedOverflow: number;
  baseRisk: number;
  stressRisk?: number;
  scoreJ: number;
  baseFeasible: boolean;
  /** Both risk constraints, when a stress scenario is available. */
  stressFeasible?: boolean;
}

export interface OptimizationResult {
  status: "completed";
  mode: OptimizationMode;
  best: EvaluationResult;
  withoutOverbooking: EvaluationResult;
  gridSize: number;
  feasibleCount: number;
}

export type ValidationCode =
  | "NON_FINITE" | "OUT_OF_RANGE" | "INVALID_INTEGER"
  | "INVALID_PRICE_RANGE" | "OFF_GRID_MAX_PRICE" | "PRICE_PRECISION"
  | "INVALID_MODE" | "MISSING_STRESS_RATE" | "GRID_TOO_LARGE"
  | "QUOTA_TOO_LARGE" | "NUMERIC_OVERFLOW";

export type ValidationField = keyof ModelInput | keyof Decision | "mode" | "grid" | "result";

export class ModelError extends RangeError {
  readonly code: ValidationCode;
  readonly field: ValidationField;

  constructor(code: ValidationCode, field: ValidationField, message: string) {
    super(message);
    this.name = "ModelError";
    this.code = code;
    this.field = field;
  }
}
