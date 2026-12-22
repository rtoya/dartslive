import {
  Emitter,
  MISS,
  type BoardEvent,
  type ConnectionState,
  type DartBoard,
} from '@darts/board-core';
import { PacketDecoder, type RawPacket } from './decoder';

/**
 * ⚠ 未検証: Nordic UART Service の UUID と、その配下の notify 特性（FFF6）。
 * 公開情報では Service UUID でのフィルタが使われている。実機検証項目。
 */
export const SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NOTIFY_CHARACTERISTIC_UUID = '6e40fff6-b5a3-f393-e0a9-e50e24dcca9e';

/** BLE 層の最小抽象。Web Bluetooth 実装とテスト用フェイクを差し替えられる。 */
export interface BleTransport {
  /** ユーザー操作内で呼ぶこと。デバイス選択→GATT 接続→通知購読まで行う。 */
  connect(onNotify: (bytes: ArrayLike<number>) => void, onDisconnected: () => void): Promise<void>;
  disconnect(): Promise<void>;
}

export interface DartsliveHomeBoardOptions {
  transport: BleTransport;
  now?: () => number;
  maxReconnectAttempts?: number;
  reconnectDelayMs?: (attempt: number) => number;
  rawLogLimit?: number;
}

export class DartsliveHomeBoard implements DartBoard {
  readonly kind = 'device' as const;
  private _state: ConnectionState = { status: 'disconnected' };
  private events = new Emitter<BoardEvent>();
  private states = new Emitter<ConnectionState>();
  private raws = new Emitter<RawPacket>();
  private decoder = new PacketDecoder();
  private rawLog: RawPacket[] = [];
  private wantConnected = false;
  private lastTs = 0;
  private readonly now: () => number;
  private readonly maxAttempts: number;
  private readonly delay: (a: number) => number;
  private readonly rawLimit: number;

  constructor(private readonly opts: DartsliveHomeBoardOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.maxAttempts = opts.maxReconnectAttempts ?? 5;
    this.delay = opts.reconnectDelayMs ?? ((a) => Math.min(1000 * 2 ** (a - 1), 15000));
    this.rawLimit = opts.rawLogLimit ?? 500;
  }

  get state(): ConnectionState {
    return this._state;
  }
  private setState(s: ConnectionState): void {
    this._state = s;
    this.states.emit(s);
  }
  subscribe(l: (e: BoardEvent) => void) {
    return this.events.subscribe(l);
  }
  onStateChange(l: (s: ConnectionState) => void) {
    return this.states.subscribe(l);
  }
  /** デバッグ画面用: 受信した生パケットを購読する。 */
  onRawPacket(l: (p: RawPacket) => void) {
    return this.raws.subscribe(l);
  }
  getRawLog(): readonly RawPacket[] {
    return this.rawLog;
  }

  private ts(): number {
    this.lastTs = Math.max(this.lastTs, this.now());
    return this.lastTs;
  }

  /** 通知の受信口（トランスポートから呼ばれる。テストからも直接呼べる）。 */
  handleNotification(bytes: ArrayLike<number> | null | undefined): void {
    if (!this.wantConnected) return;
    const timestamp = this.ts();
    const packet: RawPacket = { timestamp, bytes: bytes ? Array.from(bytes as ArrayLike<number>, (b) => b & 0xff) : [] };
    this.rawLog.push(packet);
    if (this.rawLog.length > this.rawLimit) this.rawLog.shift();
    this.raws.emit(packet);
    try {
      const r = this.decoder.decode(bytes, timestamp);
      if (r.ok) this.events.emit(r.event);
    } catch {
      // デコーダは例外を投げない設計だが、購読者側の例外でも接続を壊さない
    }
  }

  async connect(): Promise<void> {
    this.wantConnected = true;
    this.setState({ status: 'connecting' });
    try {
      await this.opts.transport.connect(
        (b) => this.handleNotification(b),
        () => void this.onDisconnected(),
      );
      this.setState({ status: 'connected' });
    } catch (e) {
      this.wantConnected = false;
      this.setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }

  private async onDisconnected(): Promise<void> {
    if (!this.wantConnected) return;
    for (let attempt = 1; attempt <= this.maxAttempts && this.wantConnected; attempt++) {
      this.setState({ status: 'reconnecting', attempt });
      await new Promise((r) => setTimeout(r, this.delay(attempt)));
      if (!this.wantConnected) return;
      try {
        await this.opts.transport.connect(
          (b) => this.handleNotification(b),
          () => void this.onDisconnected(),
        );
        this.setState({ status: 'connected' });
        return;
      } catch {
        /* 次の試行へ */
      }
    }
    this.wantConnected = false;
    this.setState({ status: 'error', message: '再接続に失敗しました' });
  }

  async disconnect(): Promise<void> {
    this.wantConnected = false;
    try {
      await this.opts.transport.disconnect();
    } finally {
      this.setState({ status: 'disconnected' });
    }
  }

  submitMiss(): void {
    if (this._state.status === 'connected') {
      this.events.emit({ type: 'throw', throw: MISS, timestamp: this.ts(), source: 'manual' });
    }
  }
  submitChange(): void {
    if (this._state.status === 'connected') {
      this.events.emit({ type: 'change', timestamp: this.ts(), source: 'manual' });
    }
  }
}
