/** Sound catalog: every value is a region (file stem in src/audio) of the audiosprite built by `npm run audio`. */
export const SFX = {
  startGame: "startGame",
  buttonClick: "buttonClick",
  reelSpinLoop: "reelSpinLoop",
  reelStop: "reelStop",
  anticipation: "anticipation",
  paylineShow: "payLine",
  winSmall: "winSmall",
  winNormal: "winNormal",
  winNormalEnd: "winNormalEnd",
  winBig: "winBig",
  winBigEnd: "winBigEnd",
  winSuper: "winSuper",
  winSuperEnd: "winSuperEnd",
  winMega: "winMega",
  winMegaEnd: "winMegaEnd",
  coinLoop: "coinLoop",
  crowdChantingLoop: "crowdChantingLoop",
  swordHit: "swordHit",
  swordBattle: "swordBattle",
  lionBattle: "lionBattle",
  wildBonus: "wildBonus",
  randomWildMovement: "randomWildMovement",
  upgradeTheMultiplier: "upgradeTheMultiplier",
  collectBonus: "collectBonus",
  freeSpinPopup: "freeSpinPopup",
  freeSpinCounterDecrease: "freeSpinCounterDecrease",
  win5MoreSpins: "win5MoreSpins",
  totalWin: "totalWin",
} as const;

export const MUSIC = {
  main: "musicMain",
  bonus: "musicBonus",
} as const;
export type MusicKey = (typeof MUSIC)[keyof typeof MUSIC];

export const SPRITE_JSON = "audioSprite.json";
export const SPRITE_SOUNDS: Record<string, { loop?: boolean; volume?: number }> = {
  [MUSIC.main]: { loop: true, volume: 0.6 },
  [MUSIC.bonus]: { loop: true, volume: 0.6 },
  [SFX.reelSpinLoop]: { loop: true },
  [SFX.reelStop]: { volume: 0.5 },
  [SFX.coinLoop]: { loop: true },
  [SFX.crowdChantingLoop]: { loop: true },
};
