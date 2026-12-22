import {
  Emitter,
  MISS,
  hit,
  isValidSegment,
  segmentAt,
  segmentCenter,
  type BoardEvent,
  type ConnectionState,
  type DartBoard,
  type Segment,
  type Throw,
} from '@darts/board-core';

/** 小さな seed 付き乱数（mulberry32）。シミュレーター内部用の状態付き版。 */
export function createRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(rng(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/**
 * 狙った点から標準偏差 sigmaMm の 2 次元正規分布で着弾させ、そのセグメントを返す。
 * 盤外は MISS。sigma が小さいほど精度が高い（プロ ≈ 10mm、初心者 ≈ 40mm）。
 */
export function simulateAim(target: Segment, sigmaMm: number, rng: () => number): Throw {
  const c = segmentCenter(target);
  const seg = segmentAt(c.x + gaussian(rng) * sigmaMm, c.y + gaussian(rng) * sigmaMm);
  return seg ? hit(seg) : MISS;
}

/** 盤面全体への完全ランダム投球。 */
export function simulateRandom(rng: () => number): Throw {
  const x = (rng() * 2 - 1) * 190;
  const y = (rng() * 2 - 1) * 190;
  const seg = segmentAt(x, y);
  return seg ? hit(seg) : MISS;
}

export interface SimulatedBoardOptions {
  seed?: number;
  /** 既定の投球精度（標準偏差 mm）。 */
  sigmaMm?: number;
  now?: () => number;
}

/** 実機と同じ DartBoard 契約を満たすシミュレーター。 */
export class SimulatedBoard implements DartBoard {
  readonly kind = 'simulator' as const;
  sigmaMm: number;
  private _state: ConnectionState = { status: 'disconnected' };
  private events = new Emitter<BoardEvent>();
  private states = new Emitter<ConnectionState>();
  private rng: () => number;
  private now: () => number;
  private lastTs = 0;

  constructor(opts: SimulatedBoardOptions = {}) {
    this.rng = createRng(opts.seed ?? 1);
    this.sigmaMm = opts.sigmaMm ?? 30;
    this.now = opts.now ?? (() => Date.now());
  }

  get state(): ConnectionState {
    return this._state;
  }

  private setState(s: ConnectionState): void {
    this._state = s;
    this.states.emit(s);
  }

  async connect(): Promise<void> {
    this.setState({ status: 'connected' });
  }
  async disconnect(): Promise<void> {
    this.setState({ status: 'disconnected' });
  }
  subscribe(l: (e: BoardEvent) => void) {
    return this.events.subscribe(l);
  }
  onStateChange(l: (s: ConnectionState) => void) {
    return this.states.subscribe(l);
  }

  private timestamp(): number {
    this.lastTs = Math.max(this.lastTs, this.now());
    return this.lastTs;
  }

  private emit(e: { type: 'throw'; throw: Throw } | { type: 'change' }): void {
    if (this._state.status !== 'connected') return;
    this.events.emit({ ...e, timestamp: this.timestamp(), source: 'simulator' } as BoardEvent);
  }

  /** セグメントのクリック。不正な値は無視する。 */
  throwAt(segment: Segment): void {
    if (!isValidSegment(segment)) return;
    this.emit({ type: 'throw', throw: hit(segment) });
  }
  submitMiss(): void {
    this.emit({ type: 'throw', throw: MISS });
  }
  submitChange(): void {
    this.emit({ type: 'change' });
  }
  /** 狙ったセグメントを現在の精度で投げる。 */
  throwAimed(target: Segment): void {
    this.emit({ type: 'throw', throw: simulateAim(target, this.sigmaMm, this.rng) });
  }
  throwRandom(): void {
    this.emit({ type: 'throw', throw: simulateRandom(this.rng) });
  }
}
