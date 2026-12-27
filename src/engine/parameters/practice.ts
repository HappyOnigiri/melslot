export const parkGates = [1, 101, 251, 401, 601] as const;

type Gate = (typeof parkGates)[number];
export const cards = {
  1: 0.047,
  101: 0.098,
  251: 0.204,
  401: 0.098,
  601: 0.047,
};

// Practice rates by setting. 101G and 401G keep the former setting curve.
export const gateRates: Record<Gate, readonly number[]> = {
  1: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
  101: [0.33, 0.335, 0.34, 0.36, 0.38, 0.4],
  251: [0.66, 0.66, 0.66, 0.66, 0.66, 0.66],
  401: [0.33, 0.356, 0.447, 0.521, 0.609, 0.8],
  601: [0.66, 0.66, 0.66, 0.66, 0.66, 0.66],
};
export const parkPromiseStep = 0.05;
export const practiceCheckpointGame = 750;

export const shortRouteRate = 0.6;
export const skipRouteLimit = 0.87;
export const weakPractice = 0.625;
export const strongWin = 0.33;
export const shortReduction = 0.1;
export const skipReduction = 0.0325;
export const replayBlueLimit = 0.86;
export const replayGreenLimit = 0.98;
export const rareGreenLimit = 0.66;

export const hintWinRates = [0, 0.08, 0.2, 0.34] as const;
export const hintWinRatesSix = [0, 0.125, 0.311, 0.528] as const;

// Fits the wins of a whole practice to each setting. Setting 0 never draws.
export const winScale = [
  0, 0.837403, 0.845046, 0.8408, 0.855156, 0.872976, 0.780632, 0.799961,
] as const;

export const winDrumLimit = 0.16;
export const winGuitarLimit = 0.51;
export const loseDrumLimit = 0.58;
export const loseGuitarLimit = 0.92;
