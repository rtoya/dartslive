import { segmentLabel, type ConnectionState } from '@darts/board-core';
import type { GameRecord, GameResult } from '@darts/game-engine';
import { MAX_PLAYERS, resultOf } from '@darts/game-engine';
import { BoardSvg, PLAYER_COLORS } from '@darts/ui';
import { WebBluetoothTransport } from '@darts/dartslive-home-sdk';
import { useEffect, useState, type ReactNode } from 'react';
import { loadRecords } from './db';
import { overlays } from './gameViews';
import { registry, useStore, type Screen } from './store';

const btn = 'rounded-xl px-5 py-3 font-bold transition active:scale-95 disabled:opacity-40';
const primary = `${btn} bg-emerald-500 text-black hover:bg-emerald-400`;
const ghost = `${btn} bg-zinc-800 hover:bg-zinc-700`;

function Shell({ title, children, back }: { title: string; children: ReactNode; back?: Screen }) {
  const go = useStore((s) => s.go);
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6">
      <header className="flex items-center gap-4">
        {back && (
          <button className={ghost} onClick={() => go(back)}>
            ← 戻る
          </button>
        )}
        <h1 className="arcade text-3xl font-black text-emerald-400">{title}</h1>
        <ConnectionBadge />
      </header>
      {children}
    </main>
  );
}

function connLabel(s: ConnectionState): string {
  switch (s.status) {
    case 'connected': return '接続中';
    case 'connecting': return '接続処理中…';
    case 'reconnecting': return `再接続中 (${s.attempt})`;
    case 'error': return `エラー: ${s.message}`;
    default: return '未接続';
  }
}

function ConnectionBadge() {
  const { mode, boardState } = useStore();
  return (
    <span className="ml-auto flex items-center gap-2">
      <span className="rounded-full bg-zinc-800 px-3 py-1 text-sm">
        {mode === 'simulator' ? 'SIMULATOR' : 'DARTSLIVE HOME'} · {connLabel(boardState)}
      </span>
    </span>
  );
}

function Home() {
  const go = useStore((s) => s.go);
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-8 p-6 text-center">
      <h1 className="arcade text-6xl font-black text-emerald-400">DARTS PLATFORM</h1>
      <p className="text-zinc-400">DARTSLIVE HOME / シミュレーターで遊べるオリジナルダーツゲーム</p>
      <div className="grid w-full gap-3 sm:grid-cols-2">
        <button className={`${primary} text-xl`} onClick={() => go('select')}>▶ ゲームを始める</button>
        <button className={ghost} onClick={() => go('connect')}>ボード接続</button>
        <button className={ghost} onClick={() => go('stats')}>戦績・統計</button>
        <button className={ghost} onClick={() => go('debug')}>SDK デバッグ</button>
      </div>
      <button className="text-sm text-zinc-500 underline" onClick={() => void document.documentElement.requestFullscreen?.()}>
        フルスクリーン
      </button>
    </main>
  );
}

function Select() {
  const selectGame = useStore((s) => s.selectGame);
  return (
    <Shell title="ゲーム選択" back="home">
      <div className="grid gap-4 sm:grid-cols-2">
        {registry.list().map((m) => (
          <button key={m.id} onClick={() => selectGame(m.id)} className="rounded-2xl border border-zinc-700 bg-zinc-900 p-6 text-left hover:border-emerald-400">
            <div className="arcade text-3xl font-black">{m.name}</div>
            <div className="text-emerald-300">{m.tagline}</div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-400">
              {m.rules.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </button>
        ))}
      </div>
    </Shell>
  );
}

function Setup() {
  const { draft, setDraft, startGame } = useStore();
  const m = registry.get(draft.gameId)!;
  const names = draft.playerNames;
  return (
    <Shell title={`${m.name} 設定`} back="select">
      <section className="space-y-3">
        <h2 className="text-xl font-bold">プレイヤー（1〜{MAX_PLAYERS}人）</h2>
        {names.map((n, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="h-6 w-6 rounded-full" style={{ background: PLAYER_COLORS[i] }} />
            <input
              className="rounded-lg bg-zinc-800 px-3 py-2"
              value={n}
              maxLength={12}
              onChange={(e) => setDraft({ playerNames: names.map((x, j) => (j === i ? e.target.value : x)) })}
            />
            {names.length > 1 && <button className={ghost} onClick={() => setDraft({ playerNames: names.filter((_, j) => j !== i) })}>削除</button>}
          </div>
        ))}
        {names.length < MAX_PLAYERS && (
          <button className={ghost} onClick={() => setDraft({ playerNames: [...names, `PLAYER ${names.length + 1}`] })}>＋ 追加</button>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold">ルール</h2>
        <label className="flex items-center gap-3">
          ラウンド数
          <input type="number" min={1} max={30} className="w-24 rounded-lg bg-zinc-800 px-3 py-2" value={draft.rounds}
            onChange={(e) => setDraft({ rounds: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} />
        </label>
        {Object.entries(draft.config).map(([k, v]) => (
          <label key={k} className="flex items-center gap-3">
            {k}
            <input type="number" className="w-24 rounded-lg bg-zinc-800 px-3 py-2" value={v}
              onChange={(e) => setDraft({ config: { ...draft.config, [k]: Number(e.target.value) } })} />
          </label>
        ))}
      </section>
      <button className={`${primary} self-start text-xl`} onClick={startGame}>START</button>
    </Shell>
  );
}

function Connect() {
  const { mode, setMode, connectDevice, boardState, simSigma, setSigma } = useStore();
  const supported = WebBluetoothTransport.isSupported();
  return (
    <Shell title="ボード接続" back="home">
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="space-y-3 rounded-2xl bg-zinc-900 p-6">
          <h2 className="text-xl font-bold">シミュレーター {mode === 'simulator' && '✓'}</h2>
          <p className="text-sm text-zinc-400">実機なしで遊べます。盤面クリックで投球。</p>
          <label className="block text-sm">投球精度（ばらつき σ = {simSigma}mm、小さいほど上手い）
            <input type="range" min={5} max={80} value={simSigma} onChange={(e) => setSigma(Number(e.target.value))} className="w-full" />
          </label>
          <button className={primary} onClick={() => void setMode('simulator')}>シミュレーターを使う</button>
        </section>
        <section className="space-y-3 rounded-2xl bg-zinc-900 p-6">
          <h2 className="text-xl font-bold">DARTSLIVE HOME {mode === 'device' && '✓'}</h2>
          <p className="text-sm text-zinc-400">
            Chrome の Web Bluetooth で直接接続します。⚠ セグメント対応表は未検証です（実機での確認が必要）。
            公式アプリが接続中だと接続できません。
          </p>
          {!supported && <p className="text-amber-400">このブラウザは Web Bluetooth 非対応です。Chrome を使ってください。</p>}
          <button className={primary} disabled={!supported} onClick={() => void connectDevice()}>実機に接続</button>
          <p className="text-sm">{connLabel(boardState)}</p>
        </section>
      </div>
    </Shell>
  );
}

function Play() {
  const { session, module, lastSegment, simulator, mode, send, go, boardState, autoChange, setAutoChange } = useStore();
  if (!session || !module) return null;
  const { state, setup } = session;
  const scores = module.scores(state.game, setup);
  const overlay = overlays[module.id]?.(state.game as never, state.currentPlayer);
  const needChange = state.throwsInTurn.length >= 3;
  const isSim = mode === 'simulator';

  return (
    <main className="mx-auto grid min-h-screen max-w-7xl gap-6 p-4 lg:grid-cols-[1fr_minmax(0,640px)]">
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <button className={ghost} onClick={() => confirm('ゲームを中断しますか？') && go('home')}>中断</button>
          <div className="arcade text-2xl font-black text-emerald-400">{module.name}</div>
          <div className="text-xl">ROUND {Math.min(state.round, setup.rounds)} / {setup.rounds}</div>
          <ConnectionBadge />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {setup.playerNames.map((n, i) => (
            <div key={i} className="rounded-2xl border-4 bg-zinc-900 p-4" style={{ borderColor: i === state.currentPlayer ? PLAYER_COLORS[i] : 'transparent' }}>
              <div className="text-lg font-bold" style={{ color: PLAYER_COLORS[i] }}>{n}</div>
              <div className="text-7xl font-black tabular-nums">{scores[i]}</div>
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-zinc-900 p-4">
          <div className="mb-2 text-lg">
            <b style={{ color: PLAYER_COLORS[state.currentPlayer] }}>{setup.playerNames[state.currentPlayer]}</b> の番
          </div>
          <div className="flex gap-3">
            {[0, 1, 2].map((i) => {
              const t = state.throwsInTurn[i];
              return (
                <div key={i} className="flex h-20 w-28 items-center justify-center rounded-xl bg-zinc-800 text-3xl font-black">
                  {t ? (t.kind === 'miss' ? 'MISS' : segmentLabel(t.segment)) : '—'}
                </div>
              );
            })}
          </div>
          {needChange && <div className="mt-3 animate-pulse text-xl text-amber-300">ダーツを抜いて CHANGE を押してください</div>}
          {boardState.status !== 'connected' && <div className="mt-3 text-amber-400">ボードが接続されていません</div>}
        </div>
        <div className="flex flex-wrap gap-3">
          <button className={ghost} onClick={() => send({ type: 'undo' })} disabled={session.history.length === 0}>↩ 取り消し</button>
          <button className={ghost} onClick={() => (isSim ? simulator.submitMiss() : send({ type: 'throw', throw: { kind: 'miss' } }))}>MISS</button>
          <button className={primary} onClick={() => (isSim ? simulator.submitChange() : send({ type: 'endTurn' }))}>CHANGE</button>
          {isSim && (
            <>
              <button className={ghost} onClick={() => simulator.throwRandom()}>🎲 ランダム投球</button>
              <label className="flex items-center gap-2 text-sm text-zinc-400">
                <input type="checkbox" checked={autoChange} onChange={(e) => setAutoChange(e.target.checked)} />
                3投後に自動CHANGE
              </label>
              <button className={ghost} onClick={() => simulator.throwAimed({ kind: 'bull', ring: 'inner' })}>🎯 BULL 狙い</button>
            </>
          )}
        </div>
        <EventLog />
        {overlay?.legend && <p className="text-xs text-zinc-500">{overlay.legend}</p>}
      </section>
      <section>
        <BoardSvg
          className="w-full"
          highlight={lastSegment}
          targetColors={overlay?.colors}
          targetNotes={overlay?.notes}
          onSegmentClick={isSim ? (s) => simulator.throwAt(s) : undefined}
        />
      </section>
    </main>
  );
}

function EventLog() {
  const log = useStore((s) => s.eventLog);
  return (
    <div className="max-h-40 overflow-auto rounded-xl bg-zinc-900 p-3 font-mono text-xs text-zinc-400">
      {log.length === 0 && 'イベント履歴'}
      {log.map((e, i) => (
        <div key={i}>
          {new Date(e.timestamp).toLocaleTimeString()} [{e.source}]{' '}
          {e.type === 'change' ? 'CHANGE' : e.throw.kind === 'miss' ? 'MISS' : segmentLabel(e.throw.segment)}
        </div>
      ))}
    </div>
  );
}

function ResultTable({ result, names }: { result: GameResult; names: string[] }) {
  return (
    <ol className="space-y-3">
      {result.ranking.map((r) => (
        <li key={r.playerIndex} className="flex items-center gap-4 rounded-2xl bg-zinc-900 p-4 text-3xl font-black">
          <span className="w-12 text-emerald-400">{r.rank}位</span>
          <span style={{ color: PLAYER_COLORS[r.playerIndex] }}>{names[r.playerIndex]}</span>
          <span className="ml-auto tabular-nums">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}

function Result() {
  const { session, module, go, startGame } = useStore();
  if (!session || !module) return null;
  const result = resultOf(module, session);
  return (
    <Shell title="RESULT">
      <p className="arcade text-4xl font-black text-amber-300">
        {result.winners.length > 1 ? 'DRAW' : `WINNER: ${session.setup.playerNames[result.winners[0]!]}`}
      </p>
      <ResultTable result={result} names={session.setup.playerNames} />
      <div className="flex gap-3">
        <button className={primary} onClick={startGame}>もう一度</button>
        <button className={ghost} onClick={() => go('home')}>ホームへ</button>
      </div>
    </Shell>
  );
}

function Stats() {
  const [records, setRecords] = useState<GameRecord[] | null>(null);
  useEffect(() => { void loadRecords().then(setRecords); }, []);
  const wins = new Map<string, number>();
  records?.forEach((r) => r.result.winners.forEach((w) => wins.set(r.setup.playerNames[w]!, (wins.get(r.setup.playerNames[w]!) ?? 0) + 1)));
  return (
    <Shell title="戦績・統計" back="home">
      {records === null ? 'loading…' : records.length === 0 ? <p className="text-zinc-400">まだ対局がありません。</p> : (
        <>
          <div className="flex flex-wrap gap-3">
            {[...wins].map(([n, w]) => <span key={n} className="rounded-full bg-zinc-800 px-4 py-2">{n}: {w}勝</span>)}
          </div>
          <ul className="space-y-2">
            {records.map((r) => (
              <li key={r.id} className="rounded-xl bg-zinc-900 p-3 text-sm">
                {new Date(r.finishedAt).toLocaleString()} · {r.setup.gameId} · {r.setup.rounds}R ·{' '}
                {r.result.ranking.map((x) => `${x.rank}位 ${r.setup.playerNames[x.playerIndex]}(${x.score})`).join(' / ')}
              </li>
            ))}
          </ul>
        </>
      )}
    </Shell>
  );
}

function Debug() {
  const { getDevice, eventLog, boardState } = useStore();
  const [, force] = useState(0);
  const device = getDevice();
  useEffect(() => device?.onRawPacket(() => force((n) => n + 1)), [device]);
  return (
    <Shell title="SDK デバッグ" back="home">
      <p>状態: {connLabel(boardState)}</p>
      <h2 className="text-xl font-bold">Raw Packet（実機）</h2>
      <pre className="max-h-64 overflow-auto rounded-xl bg-zinc-900 p-3 text-xs">
        {device ? [...device.getRawLog()].reverse().map((p) => `${p.timestamp} ${p.bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ')}`).join('\n') || '(受信なし)' : '(実機未接続)'}
      </pre>
      <h2 className="text-xl font-bold">正規化イベント</h2>
      <pre className="max-h-64 overflow-auto rounded-xl bg-zinc-900 p-3 text-xs">{eventLog.map((e) => JSON.stringify(e)).join('\n') || '(なし)'}</pre>
    </Shell>
  );
}

export function App() {
  const screen = useStore((s) => s.screen);
  switch (screen) {
    case 'select': return <Select />;
    case 'setup': return <Setup />;
    case 'connect': return <Connect />;
    case 'play': return <Play />;
    case 'result': return <Result />;
    case 'stats': return <Stats />;
    case 'debug': return <Debug />;
    default: return <Home />;
  }
}
