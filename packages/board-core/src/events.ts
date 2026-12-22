import { isValidSegment, type Segment } from './segment';

/** 投球。MISS は実機から取得できるとは限らないため、手動入力でも生成される。 */
export type Throw = { kind: 'miss' } | { kind: 'hit'; segment: Segment };

export type EventSource = 'device' | 'simulator' | 'manual';

export type BoardEvent =
  | { type: 'throw'; throw: Throw; timestamp: number; source: EventSource }
  | { type: 'change'; timestamp: number; source: EventSource };

export const MISS: Throw = { kind: 'miss' };

export function hit(segment: Segment): Throw {
  return { kind: 'hit', segment };
}

export function isValidThrow(t: unknown): t is Throw {
  if (typeof t !== 'object' || t === null) return false;
  const o = t as Record<string, unknown>;
  if (o.kind === 'miss') return true;
  return o.kind === 'hit' && isValidSegment(o.segment);
}

export function isValidBoardEvent(e: unknown): e is BoardEvent {
  if (typeof e !== 'object' || e === null) return false;
  const o = e as Record<string, unknown>;
  if (typeof o.timestamp !== 'number' || !Number.isFinite(o.timestamp)) return false;
  if (o.source !== 'device' && o.source !== 'simulator' && o.source !== 'manual') return false;
  if (o.type === 'change') return true;
  return o.type === 'throw' && isValidThrow(o.throw);
}
