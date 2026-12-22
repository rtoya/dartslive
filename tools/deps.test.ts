import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const graph = new Map<string, string[]>();
for (const dir of ['packages', 'apps']) {
  for (const name of readdirSync(join(root, dir))) {
    const f = join(root, dir, name, 'package.json');
    if (!existsSync(f)) continue;
    const p = JSON.parse(readFileSync(f, 'utf8'));
    graph.set(p.name, Object.keys({ ...p.dependencies }).filter((d) => d.startsWith('@darts/')));
  }
}

describe('パッケージ依存', () => {
  it('循環依存がない', () => {
    const state = new Map<string, 'visiting' | 'done'>();
    const visit = (n: string, path: string[]): void => {
      if (state.get(n) === 'done') return;
      if (state.get(n) === 'visiting') throw new Error(`循環: ${[...path, n].join(' -> ')}`);
      state.set(n, 'visiting');
      for (const d of graph.get(n) ?? []) visit(d, [...path, n]);
      state.set(n, 'done');
    };
    expect(() => [...graph.keys()].forEach((n) => visit(n, []))).not.toThrow();
  });
  it('ゲームパッケージ同士は依存しない', () => {
    for (const [n, deps] of graph) {
      if (n.startsWith('@darts/game-') && n !== '@darts/game-engine') {
        expect(deps.filter((d) => d.startsWith('@darts/game-') && d !== '@darts/game-engine')).toEqual([]);
      }
    }
  });
  it('game-engine は SDK / UI / シミュレーターに依存しない', () => {
    expect(graph.get('@darts/game-engine')).toEqual(['@darts/board-core']);
  });
});
