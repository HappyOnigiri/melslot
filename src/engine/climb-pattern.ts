import type { SkillProgress } from "../skills/progress.ts";

// One row per combination of skills affecting length or award distribution.
// First the ordinary flight. For each relaunch level follow updraft alone,
// then moonLanding with moonBlessing 0..3. Columns go from rings to finale.
// The log weights equalise the eight marginal frequencies over paid turns.
// prettier-ignore
const offsets = [
  [-0.522625, -0.151325, 0.133345, 0.306066, 0.354855, 0.261027, 0.028905, -0.32729],
  [-0.06236, 0.233022, 0.418334, 0.449755, 0.331556, 0.067179, -0.367025, -0.912203],
  [0.368174, 0.563111, 0.617457, 0.519096, 0.258291, -0.136327, -0.648415, -1.2729],
  [0.418882, 0.621674, 0.673036, 0.563123, 0.279525, -0.15508, -0.710544, -1.377392],
  [0.46425, 0.674184, 0.729101, 0.610175, 0.298015, -0.178379, -0.768888, -1.469001],
  [0.506414, 0.722887, 0.781545, 0.651998, 0.313879, -0.188635, -0.827806, -1.55642],
  [0.038453, 0.309062, 0.458996, 0.467501, 0.327834, 0.015814, -0.433131, -1.00515],
  [0.463246, 0.628195, 0.659983, 0.533266, 0.253947, -0.172496, -0.70833, -1.355727],
  [0.520932, 0.690115, 0.723535, 0.577679, 0.272134, -0.190038, -0.777559, -1.463613],
  [0.576025, 0.75105, 0.780967, 0.626425, 0.285275, -0.208934, -0.836327, -1.568278],
  [0.624566, 0.806581, 0.835399, 0.668587, 0.304706, -0.229189, -0.890999, -1.662175],
  [0.156043, 0.397279, 0.518379, 0.498091, 0.306791, -0.031326, -0.519983, -1.113017],
  [0.601181, 0.737201, 0.721516, 0.55148, 0.235856, -0.221271, -0.792469, -1.47609],
  [0.671545, 0.808838, 0.796484, 0.60361, 0.254992, -0.246987, -0.872096, -1.594966],
  [0.733522, 0.878907, 0.864196, 0.655105, 0.271874, -0.270101, -0.939263, -1.710637],
  [0.792344, 0.94598, 0.929731, 0.702001, 0.292551, -0.298142, -1.004963, -1.813919],
  [0.278241, 0.494081, 0.578321, 0.512705, 0.295966, -0.081748, -0.600719, -1.227012],
  [0.740271, 0.830149, 0.776359, 0.571772, 0.213903, -0.265036, -0.878498, -1.580136],
  [0.819341, 0.914988, 0.853554, 0.63062, 0.232165, -0.296729, -0.957321, -1.715049],
  [0.892109, 0.995892, 0.931566, 0.683723, 0.252487, -0.327922, -1.031454, -1.841291],
  [0.953699, 1.069431, 1.004003, 0.733386, 0.270785, -0.350944, -1.098903, -1.951878],
] as const;

export const patternCount = 8;
export type PatternHistory = { counts: number[]; last: number };

/** A single ticket selects the whole game. History only changes when the
    third stop is booked, so a debug redraw cannot count discarded turns. */
export function drawPattern(
  gain: number,
  roll: number,
  history?: PatternHistory,
  levels: SkillProgress["levels"] = {},
) {
  const { updraft, relaunch = 0, moonLanding, moonBlessing = 0 } = levels;
  const row = updraft
    ? 1 + 5 * relaunch + (moonLanding ? 1 + moonBlessing : 0)
    : 0;
  const bias = offsets[row];
  const tilt = 1.06 * Math.log(gain / 90);
  // Only the difference matters. Avoid underflow even for a long EXTRA.
  const minimum = history ? Math.min(...history.counts) : 0;
  const weights = bias.map((base, i) => {
    const used = history?.counts[i] ?? 0;
    const repeat = history?.last === i + 1 ? 0.3 : 1;
    return (
      Math.exp(base + (i - 3.5) * tilt) * 0.14 ** (used - minimum) * repeat
    );
  });
  let ticket = roll * weights.reduce((a, b) => a + b, 0);
  for (const [i, weight] of weights.entries())
    if ((ticket -= weight) < 0) return i + 1;
  return patternCount;
}
