import type { ModelInput } from "./types.ts";

// For z >= 0, P(Z >= z) = erfc(z / sqrt(2)) / 2.
// Evaluate the lower incomplete gamma series near zero, the upper continued
// fraction in the tail. Keeping exp(-x) outside the fraction avoids 1 - CDF.
function positiveNormalTail(z: number): number {
  if (z === 0) return 0.5;
  if (z >= 39) return 0; // Below binary64's smallest subnormal.
  const x = z * z / 2;
  const scale = Math.exp(-x + Math.log(z) - 0.5 * Math.log(2 * Math.PI));
  if (x < 1.5) {
    let term = 1;
    let sum = 1;
    for (let i = 1; i <= 100; i++) {
      term *= x / (i + 0.5);
      sum += term;
      if (term <= Number.EPSILON * sum) break;
    }
    return 0.5 - scale * sum;
  }

  let denominator = x + 0.5;
  let c = 1e300;
  let d = 1 / denominator;
  let fraction = d;
  for (let i = 1; i <= 200; i++) {
    const numerator = -i * (i - 0.5);
    denominator += 2;
    d = 1 / (denominator + numerator * d);
    c = denominator + numerator / c;
    const change = c * d;
    fraction *= change;
    if (Math.abs(change - 1) <= 2 * Number.EPSILON) break;
  }
  return 0.5 * scale * fraction;
}

export function normalUpperTail(z: number): number {
  return z < 0 ? 1 - positiveNormalTail(-z) : positiveNormalTail(z);
}

/** Convert a finite JS number's decimal representation to an integer and scale. */
export function decimal(value: number) {
  const [coefficient, exponent = "0"] = value.toString().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const places = fraction.length - Number(exponent);
  const units = BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, -places));
  return { units, scale: 10n ** BigInt(Math.max(0, places)) };
}

// Exact decimal arithmetic at the demand cutoff and integer boundaries.
export function decimalDemand(input: ModelInput, price: number) {
  const alpha = decimal(input.demandIntercept);
  const beta = decimal(input.priceSensitivity);
  const p = decimal(price);
  const denominator = beta.scale * p.scale;
  const numerator = alpha.units * denominator - beta.units * p.units * alpha.scale;
  return { numerator, denominator: alpha.scale * denominator };
}

/** mass[s] = P(S=s) at the given cap, tail[s] = P(D >= s). */
export function salesDistribution(input: ModelInput, price: number, quota: number) {
  const mass = new Float64Array(quota + 1);
  const tail = new Float64Array(quota + 1);
  tail[0] = 1;
  const sigma = input.demandStdDev;
  if (sigma === 0) {
    const { numerator, denominator } = decimalDemand(input, price);
    const sold = Math.min(quota, Math.max(0, Number(numerator / denominator)));
    mass[sold] = 1;
    tail.fill(1, 0, sold + 1);
    return { mass, tail };
  }

  const mean = input.demandIntercept - input.priceSensitivity * price;
  let previousLower = 0;
  for (let s = 1; s <= quota; s++) {
    const z = (s - mean) / sigma;
    const smallTail = positiveNormalTail(Math.abs(z));
    tail[s] = z < 0 ? 1 - smallTail : smallTail;
    const lower = z < 0 ? smallTail : 1 - smallTail;
    if (s > 1 && sigma > 1e4 && Math.abs(z) < 39) {
      // For very narrow intervals the two tails can round to the same number.
      // Integrate the density around the midpoint through the second derivative.
      const width = 1 / sigma;
      const mid = z - width / 2;
      const density = Math.exp(-0.5 * mid * mid) / Math.sqrt(2 * Math.PI);
      mass[s - 1] = density * width * (1 + (mid * mid - 1) * width * width / 24);
    } else {
      // Subtract lower tails on the left to retain small masses when T rounds to 1.
      mass[s - 1] = z <= 0 ? lower - previousLower : tail[s - 1] - tail[s];
    }
    previousLower = lower;
  }
  mass[quota] = tail[quota];
  return { mass, tail };
}

export interface AttendanceMoments {
  meanCost: number;
  costVariance: number;
  occupied: number;
  overflow: number;
  risk: number;
}

function attendanceCost(input: ModelInput, count: number): number {
  const excess = Math.max(0, count - input.capacity);
  return input.variableCost * count + input.overflowCost * excess
    + 0.5 * input.quadraticPenalty * excess * excess;
}

/** One row per number of tickets sold. Reuse the work buffer for every row. */
export function attendanceTable(input: ModelInput, maxSold: number, theta: number) {
  const rows: AttendanceMoments[] = [];
  const weights = new Float64Array(maxSold + 1);
  const { capacity, variableCost } = input;
  for (let sold = 0; sold <= maxSold; sold++) {
    if (theta === 1) {
      rows.push({
        meanCost: attendanceCost(input, sold),
        costVariance: 0,
        occupied: Math.min(sold, capacity),
        overflow: Math.max(0, sold - capacity),
        risk: sold > capacity ? 1 : 0,
      });
      continue;
    }
    if (sold <= capacity) {
      const attended = sold * theta;
      rows.push({
        meanCost: attended * variableCost,
        costVariance: attended * (1 - theta) * variableCost * variableCost,
        occupied: attended,
        overflow: 0,
        risk: 0,
      });
      continue;
    }

    // Normalize relative probabilities around the mode. Starting at n=0
    // with (1-theta)^sold would underflow for large or highly attended events.
    const mode = Math.min(sold, Math.floor((sold + 1) * theta));
    weights[mode] = 1;
    for (let n = mode; n > 0; n--) {
      weights[n - 1] = weights[n] * (n / (sold - n + 1)) * ((1 - theta) / theta);
    }
    for (let n = mode; n < sold; n++) {
      weights[n + 1] = weights[n] * ((sold - n) / (n + 1)) * (theta / (1 - theta));
    }

    let total = 0;
    let incidents = 0;
    let occupied = 0;
    let overflow = 0;
    let costDeviation = 0;
    const center = attendanceCost(input, mode);
    for (let n = 0; n <= sold; n++) {
      const weight = weights[n];
      total += weight;
      if (n > capacity) incidents += weight;
      occupied += weight * Math.min(n, capacity);
      overflow += weight * Math.max(0, n - capacity);
      costDeviation += weight * (attendanceCost(input, n) - center);
    }
    const meanCost = center + costDeviation / total;
    let squaredDeviations = 0;
    for (let n = 0; n <= sold; n++) {
      const deviation = attendanceCost(input, n) - meanCost;
      squaredDeviations += weights[n] * deviation * deviation;
    }
    rows.push({
      meanCost,
      costVariance: squaredDeviations / total,
      occupied: occupied / total,
      overflow: overflow / total,
      risk: incidents / total,
    });
  }
  return rows;
}
