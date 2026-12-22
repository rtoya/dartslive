import type { GameModule } from './types';

/** ゲームモジュールの登録簿。アプリ側で register するだけでゲームが追加できる。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any>;

export class GameRegistry {
  private modules = new Map<string, AnyGameModule>();
  register(module: AnyGameModule): this {
    if (this.modules.has(module.id)) throw new Error(`ゲーム ID が重複: ${module.id}`);
    this.modules.set(module.id, module);
    return this;
  }
  get(id: string): AnyGameModule | undefined {
    return this.modules.get(id);
  }
  list(): AnyGameModule[] {
    return [...this.modules.values()];
  }
}
