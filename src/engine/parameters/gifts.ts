// A replay lamp develops every replay, so gifts light it a third as often
// as each rare-role lamp.
export const giftPartWeights = [1, 3, 3, 3] as const;

export const fruit = [
  [
    [0, 30],
    [0.793, 50],
    [0.961, 100],
    [0.996, 200],
  ],
  [
    [0, 50],
    [0.945, 100],
    [0.992, 200],
  ],
  [
    [0, 100],
    [0.965, 200],
  ],
] as const;
export const strong = [
  [
    [0, 100],
    [0.922, 200],
    [0.961, 300],
  ],
  [
    [0, 150],
    [0.882, 200],
    [0.941, 300],
  ],
  [
    [0, 200],
    [0.781, 300],
  ],
] as const;
export const chance = [
  [
    [0, 50],
    [0.445, 100],
    [0.89, 200],
    [0.98, 300],
  ],
  [
    [0, 100],
    [0.89, 200],
    [0.98, 300],
  ],
  [
    [0, 150],
    [0.875, 200],
    [0.98, 300],
  ],
] as const;
export const replay = [
  [[0, 10]],
  [
    [0, 20],
    [0.773, 30],
    [0.91, 50],
    [0.973, 200],
    [0.996, 300],
  ],
  [
    [0, 50],
    [0.715, 100],
    [0.875, 200],
    [0.98, 300],
  ],
] as const;
export const bell = [
  [[0, 5]],
  [
    [0, 5],
    [0.703, 10],
  ],
  [
    [0, 20],
    [0.617, 30],
  ],
] as const;

// 200pt and 600pt always award. Every other white gift is empty 70% of the time.
export const redGifts = [2, 6];
export const specialGiftRates = [
  0.08, 0.08, 0.08, 0.08, 0.08, 0.165, 0.213,
] as const;

export const giftInterval = 100;
export const giftLimit = 10;
export const livePointLimit = giftLimit * giftInterval;

export const doubleGift = 0.1;
export const specialWin = 0.897;
export const giftBox = [0.3, 0.4, 0.5, 0.6] as const;
export const accelerateRate = 0.125;
export const upperGift = [0.25, 0.3, 0.35] as const;
