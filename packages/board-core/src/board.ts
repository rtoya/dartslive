import type { BoardEvent } from './events';

export type ConnectionState =
  | { status: 'disconnected' }
  | { status: 'connecting' }
  | { status: 'connected' }
  | { status: 'reconnecting'; attempt: number }
  | { status: 'error'; message: string };

export type Unsubscribe = () => void;

/**
 * 実機（DARTSLIVE HOME）とシミュレーターが共通で実装するインターフェース。
 * ゲームエンジンはこの型経由の BoardEvent だけを受け取る。
 *
 * 契約（board-core の contract テストで検証）:
 * - emit する BoardEvent は常に isValidBoardEvent を満たす
 * - timestamp は単調非減少
 * - disconnect 後は event を emit しない
 * - 不正な入力でも throw せず、状態を壊さない
 */
export interface DartBoard {
  readonly kind: 'device' | 'simulator';
  readonly state: ConnectionState;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** 正規化された投球・CHANGE イベントを購読する。 */
  subscribe(listener: (event: BoardEvent) => void): Unsubscribe;
  onStateChange(listener: (state: ConnectionState) => void): Unsubscribe;
  /** MISS の手動入力（実機は MISS を通知しないことがあるため）。 */
  submitMiss(): void;
  /** CHANGE の手動入力。 */
  submitChange(): void;
}

/** 購読者管理の小さな共通実装。 */
export class Emitter<T> {
  private listeners = new Set<(v: T) => void>();
  subscribe(fn: (v: T) => void): Unsubscribe {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit(v: T): void {
    for (const fn of [...this.listeners]) fn(v);
  }
}
