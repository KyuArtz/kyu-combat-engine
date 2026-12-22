"use strict";

const Z_95 = 1.959963984540054;

function wilsonInterval(successes, trials, z = Z_95) {
  if (!Number.isFinite(successes) || !Number.isFinite(trials) || trials < 0 || successes < 0 || successes > trials) {
    throw new RangeError("successes and trials must satisfy 0 <= successes <= trials.");
  }
  if (trials === 0) return { lower: null, upper: null, level: 0.95 };
  const p = successes / trials;
  const z2 = z * z;
  const denominator = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denominator;
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials) / denominator;
  return { lower: Math.max(0, center - margin), upper: Math.min(1, center + margin), level: 0.95 };
}

function normalCdf(x) {
  // Abramowitz-Stegun approximation; sufficient for an exploratory two-sided z-test.
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * a);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return 0.5 * (1 + sign * erf);
}

function twoProportionZTest(successesA, trialsA, successesB, trialsB) {
  if (![successesA, trialsA, successesB, trialsB].every(Number.isFinite) || trialsA <= 0 || trialsB <= 0 || successesA < 0 || successesB < 0 || successesA > trialsA || successesB > trialsB) {
    return { z: null, pValue: null };
  }
  const pA = successesA / trialsA, pB = successesB / trialsB;
  const pooled = (successesA + successesB) / (trialsA + trialsB);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / trialsA + 1 / trialsB));
  if (se === 0) return { z: 0, pValue: 1 };
  const z = (pA - pB) / se;
  return { z, pValue: Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z))))) };
}

function adjustBonferroni(pValues) {
  const m = pValues.length;
  return pValues.map((p) => p == null ? null : Math.min(1, p * m));
}

function summarizeProportion(successes, trials) {
  return { successes, trials, estimate: trials ? successes / trials : null, confidence95: wilsonInterval(successes, trials) };
}
module.exports = { wilsonInterval, twoProportionZTest, adjustBonferroni, summarizeProportion };
