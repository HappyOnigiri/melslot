// Cumulative boundary between W and red single when there is no W guarantee.
export const cutoffs = [0.513, 0.499, 0.524, 0.581, 0.637, 0.535];
export const blueSix = { upper: 0.061, normal: 0.0622 };
export const blueBase = { upper: 0.05, normal: 0.06 };
export const blueStep = 0.008;
// Fixed payouts of the red sevens. Blue draws its own amount after JUDGE.
export const amounts = {
  bonus: 100,
  double: 200,
};

export const blueBoostTwo = 0.4;
export const blueBoostOne = 0.25;
export const blue7Up = [0, 0.075, 0.09, 0.11] as const;
export const red7Double = [0, 0.52, 0.57, 0.62] as const;
export const openingAmount = 100;
