import type { BoardEvent, ConnectionState, DartBoard, Segment } from '@darts/board-core';
import { SimulatedBoard } from '@darts/board-simulator';
import { DartsliveHomeBoard, WebBluetoothTransport } from '@darts/dartslive-home-sdk';
import {
  GameRegistry,
  createSession,
  dispatch,
  isFinished,
  resultOf,
  type AnyGameModule,
  type GameEvent,
  type GameSession,
  type GameSetup,
} from '@darts/game-engine';
import { territory } from '@darts/game-territory';
import { create } from 'zustand';
import { saveRecord } from './db';

export const registry = new GameRegistry().register(territory);

export type Screen = 'home' | 'select' | 'setup' | 'connect' | 'play' | 'result' | 'stats' | 'debug';
export type BoardMode = 'simulator' | 'device';

const sim = new SimulatedBoard({ seed: Date.now() & 0x7fffffff });
let device: DartsliveHomeBoard | null = null;
let unsubscribe: (() => void) | null = null;
let unsubState: (() => void) | null = null;

export interface SetupDraft {
  gameId: string;
  playerNames: string[];
  rounds: number;
  config: Record<string, number>;
}

interface Store {
  screen: Screen;
  mode: BoardMode;
  boardState: ConnectionState;
  draft: SetupDraft;
  module: AnyGameModule | null;
  session: GameSession | null;
  lastSegment: Segment | null;
  eventLog: BoardEvent[];
  simSigma: number;
  autoChange: boolean;
  setAutoChange: (v: boolean) => void;
  go: (s: Screen) => void;
  setDraft: (d: Partial<SetupDraft>) => void;
  selectGame: (id: string) => void;
  setMode: (m: BoardMode) => Promise<void>;
  startGame: () => void;
  send: (e: GameEvent) => void;
  setSigma: (s: number) => void;
  simulator: SimulatedBoard;
  getDevice: () => DartsliveHomeBoard | null;
  connectDevice: () => Promise<void>;
}

const defaultDraft = (): SetupDraft => ({
  gameId: territory.id,
  playerNames: ['PLAYER 1', 'PLAYER 2'],
  rounds: territory.defaultRounds,
  config: { ...territory.defaultConfig },
});

export const useStore = create<Store>((set, get) => {
  const attach = (board: DartBoard): void => {
    unsubscribe?.();
    unsubState?.();
    set({ boardState: board.state });
    unsubState = board.onStateChange((s) => set({ boardState: s }));
    unsubscribe = board.subscribe((e) => {
      set((st) => ({
        eventLog: [e, ...st.eventLog].slice(0, 100),
        lastSegment: e.type === 'throw' && e.throw.kind === 'hit' ? e.throw.segment : st.lastSegment,
      }));
      if (get().screen !== 'play') return;
      get().send(e.type === 'change' ? { type: 'endTurn' } : { type: 'throw', throw: e.throw });
    });
  };
  void sim.connect().then(() => attach(sim));

  return {
    screen: 'home',
    mode: 'simulator',
    boardState: sim.state,
    draft: defaultDraft(),
    module: null,
    session: null,
    lastSegment: null,
    eventLog: [],
    simSigma: 30,
    autoChange: true,
    setAutoChange: (autoChange) => set({ autoChange }),
    simulator: sim,
    getDevice: () => device,
    go: (screen) => set({ screen }),
    setDraft: (d) => set((s) => ({ draft: { ...s.draft, ...d } })),
    selectGame: (id) => {
      const m = registry.get(id);
      if (!m) return;
      set({ draft: { gameId: id, playerNames: get().draft.playerNames, rounds: m.defaultRounds, config: { ...m.defaultConfig } }, screen: 'setup' });
    },
    setSigma: (simSigma) => {
      sim.sigmaMm = simSigma;
      set({ simSigma });
    },
    setMode: async (mode) => {
      if (mode === 'simulator') {
        await sim.connect();
        attach(sim);
      }
      set({ mode });
    },
    connectDevice: async () => {
      device ??= new DartsliveHomeBoard({ transport: new WebBluetoothTransport() });
      attach(device);
      set({ mode: 'device' });
      await device.connect();
    },
    startGame: () => {
      const { draft } = get();
      const module = registry.get(draft.gameId);
      if (!module) return;
      const setup: GameSetup = {
        gameId: module.id,
        playerNames: draft.playerNames,
        rounds: draft.rounds,
        seed: Date.now() & 0x7fffffff,
        turnOrder: module.defaultTurnOrder,
        config: draft.config,
      };
      set({ module, session: createSession(module, setup), screen: 'play', eventLog: [], lastSegment: null });
    },
    send: (e) => {
      const { module, session } = get();
      if (!module || !session) return;
      const next = dispatch(module, session, e);
      set({ session: next });
      const accepted = next.history.length !== session.history.length;
      // シミュレーターは抜くダーツがないので、3 投後は少し待って自動で次の手番へ
      if (accepted && e.type === 'throw' && next.state.throwsInTurn.length === 3 && get().mode === 'simulator' && get().autoChange) {
        const { round, turnPos } = next.state;
        setTimeout(() => {
          const cur = get().session?.state;
          // 待っている間に手動 CHANGE / 取り消しがあったら何もしない
          if (cur && cur.status === 'playing' && cur.round === round && cur.turnPos === turnPos && cur.throwsInTurn.length === 3) {
            get().send({ type: 'endTurn' });
          }
        }, 900);
      }
      if (isFinished(next) && !isFinished(session)) {
        void saveRecord({
          id: crypto.randomUUID(),
          finishedAt: Date.now(),
          setup: next.setup,
          events: next.events,
          result: resultOf(module, next),
        });
        set({ screen: 'result' });
      }
    },
  };
});
