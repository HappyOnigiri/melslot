import type { GameState, Mode, Spin } from "../src/engine/types.ts";

// These are the agreed limits, independent of the constants being tuned.
// Follow actual wallet changes and predict cuts before consulting intervalNet.
export class IntervalAudit {
  maxInterval = 0;
  lossCuts = 0;
  private net = 0;
  private closed = 0;
  private outside = 0;
  private gap: "finale" | "rush" | "normal" | null = null;
  private remaining = 0;
  private game = 0;
  private mode: Mode = "normal";
  private upper = false;
  private intro = false;
  private pending = false;
  private locked = false;
  private lastBell = false;
  private extra = 0;
  upperCuts = 0;
  earlyCuts = 0;
  guaranteedCuts = 0;
  driveLost = 0;
  driveCuts = 0;
  driveHigh = 0;
  private driveLeft = 0;
  private readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  private fail(s: GameState, reason: string): never {
    throw Error(
      `有利区間違反　設定${s.setting} シード${this.seed} ${this.game}G目 ` +
        `${this.mode}→${s.mode} 区間差枚${this.net}枚　${reason}`,
    );
  }

  start(s: GameState, spin: Spin) {
    this.game = s.games + 1;
    this.mode = s.mode;
    this.extra = s.extra;
    this.upper = s.upper;
    this.lastBell =
      s.mode === "bonus" && !!spin.nav && s.left + (spin.value ?? 0) <= 15;
    this.driveLeft =
      s.mode === "bonus" && s.legend
        ? Math.max(0, s.left + (spin.value ?? 0) - (spin.nav ? 15 : 0))
        : 0;
    if (s.mode === "bonus" && s.left * 4 >= (2386 - this.net) * 5 && s.left > 0)
      this.locked = true;
    if (!!s.finaleLocked !== this.locked)
      this.fail(s, "レバー時の完走保証が一致しません");
    this.intro = s.phase === "intro";
    this.pending = !!s.cherryStock || !!s.pledge;
    if (this.gap && this.remaining === 0) {
      if (this.gap !== "normal") {
        const upperST =
          s.mode === "rush" && s.phase === "main" && s.left === 50;
        if (!s.upper || !(upperST || s.mode === "legend"))
          this.fail(
            s,
            "非有利区間後に上位ST 50GかDUAL DRIVEへ直行していません",
          );
      } else if (s.mode !== "normal" || s.since || s.ceiling === null) {
        this.fail(s, "マイナス切断後の通常時が新しい天井で始まっていません");
      }
      this.gap = null;
    }
    if (s.intervalNet !== (this.gap ? null : this.net))
      this.fail(
        s,
        `レバー時の区間差枚が一致しません（実際は${s.intervalNet}）`,
      );
    if (!this.gap) return;
    if (
      s.mode !== this.gap ||
      (s.mode !== "normal" && s.left !== this.remaining)
    )
      this.fail(s, "非有利区間の途中で状態が変わりました");
    if (spin.nav) this.fail(s, "非有利区間で押し順ナビが出ました");
    if (spin.event || spin.points || spin.stocked || spin.pledge || spin.rush)
      this.fail(s, "非有利区間で当選・上乗せ・ストックが発生しました");
  }

  private checkGap(s: GameState) {
    if (this.gap === "rush") {
      if (
        s.mode !== "rush" ||
        s.intervalNet !== null ||
        s.left !== this.remaining ||
        s.resume ||
        s.phase
      )
        this.fail(s, "和楽器成功後の準備中は非有利区間1Gです");
    } else if (this.gap === "finale") {
      if (s.mode !== "finale" || s.intervalNet !== null)
        this.fail(
          s,
          "完走条件成立時に即切断しフィナーレへ移行する必要があります",
        );
      if (s.left !== this.remaining)
        this.fail(
          s,
          `フィナーレ5Gの残りは${this.remaining}Gのはずが${s.left}Gです`,
        );
    } else if (
      s.mode !== "normal" ||
      s.since ||
      s.ceiling !== null ||
      s.intervalNet !== (this.remaining ? null : 0)
    ) {
      this.fail(s, "マイナス切断時は天井を数えず非有利区間を1G消化します");
    }
    if (
      s.finaleLocked ||
      s.points ||
      s.boxes.length ||
      s.stLamps.some(Boolean) ||
      s.accel ||
      s.accelLeft ||
      s.upper ||
      s.returning ||
      s.upperTicket ||
      s.doubleNext ||
      s.cherryStock ||
      s.pledge ||
      s.parody ||
      s.hold ||
      s.rematch ||
      s.judge ||
      s.legend ||
      s.amount ||
      s.amountResult ||
      s.bonusType ||
      s.bonusProgress
    )
      this.fail(s, "非有利区間にボーナス・ポイント・特典が残っています");
  }

  private lossCut(s: GameState) {
    if (
      s.mode !== "normal" ||
      (this.mode !== "rush" && this.mode !== "bonus" && this.mode !== "extra")
    )
      return false;
    if (this.mode === "extra" || this.intro || this.upper) {
      if (
        this.upper
          ? !s.returning
          : s.ceiling !== (this.mode === "extra" ? 250 : 600)
      )
        this.fail(s, "AT終了時に短縮天井か上位引き戻しが消えました");
      return false;
    }
    return this.net <= -1000 && !this.pending;
  }

  settle(s: GameState, spin: Spin, change: number) {
    if (change !== s.pay - spin.betCost)
      this.fail(s, "所持枚数の増減と実際の払出・投入が一致しません");
    if (this.gap) {
      this.outside += change;
      this.remaining--;
      this.checkGap(s);
      return;
    }
    this.net += change;
    this.maxInterval = Math.max(this.maxInterval, this.net);
    if (this.net > 2400) this.fail(s, "区間差枚が＋2,400枚を超えました");
    const entered = s.extra > this.extra;
    const drive =
      (this.mode === "extra" && spin.event === "legend") ||
      (entered && spin.ticketDrive);
    const between =
      this.mode === "rush" || this.mode === "cz" || this.mode === "extra";
    if (
      this.net >= 2386 ||
      (this.net >= 2000 && (between || this.lastBell)) ||
      (this.locked && this.lastBell)
    ) {
      if (this.net < 2000) this.guaranteedCuts++;
      else if (this.net < 2386) this.earlyCuts++;
      if (this.driveLeft) {
        this.driveLost += this.driveLeft;
        this.driveCuts++;
      }
      this.locked = false;
      this.gap = "finale";
      this.remaining = 5;
    } else if (
      this.net >= 1000 &&
      !drive &&
      ((this.mode === "extra" && spin.event === "pass") ||
        (entered && s.mode !== "extra"))
    ) {
      this.gap = "rush";
      this.remaining = 1;
      this.upperCuts++;
    } else if (this.lossCut(s)) {
      this.gap = "normal";
      this.remaining = 1;
      this.lossCuts++;
    } else {
      if (drive && s.mode !== "legend")
        this.fail(s, "和楽器成功時のDUAL DRIVE確定権利が消えました");
      if (s.intervalNet === null || s.mode === "finale")
        this.fail(s, "切断条件を満たす前に切断しました");
      if (s.mode === "legend" && this.mode !== "legend" && this.net >= 2000)
        this.driveHigh++;
      if (
        s.mode === "bonus" &&
        s.left > 0 &&
        s.left * 4 >= (2386 - this.net) * 5
      )
        this.locked = true;
      if (!!s.finaleLocked !== this.locked)
        this.fail(s, "精算後の完走保証が一致しません");
      if (s.intervalNet !== this.net)
        this.fail(
          s,
          `精算後の区間差枚が一致しません（実際は${s.intervalNet}枚）`,
        );
      return;
    }
    this.checkGap(s);
    this.closed += this.net;
    this.net = 0;
  }

  finish(s: GameState) {
    if (this.closed + this.outside + this.net !== s.totalOut - s.totalIn)
      this.fail(s, "有利区間と非有利区間の差枚の合計が総収支と一致しません");
  }
}
