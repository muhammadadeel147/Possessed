import type { Fixer, FixerContext, FixResult } from './types';

export class FixerRegistry {
  private _fixers = new Map<string, Fixer>();

  register(fixer: Fixer): void {
    this._fixers.set(fixer.id, fixer);
  }

  /** Find a fixer for the given axe rule id. */
  forRule(ruleId: string): Fixer | null {
    for (const fixer of this._fixers.values()) {
      if (fixer.handles.includes(ruleId)) return fixer;
    }
    return null;
  }

  get(id: string): Fixer | undefined {
    return this._fixers.get(id);
  }

  get all(): Fixer[] {
    return [...this._fixers.values()];
  }

  /** Try to fix a node. Falls through to the report-only fixer on unknown rules. */
  async tryFix(
    ruleId: string,
    node: Element,
    ctx: FixerContext,
  ): Promise<FixResult | null> {
    const fixer = this.forRule(ruleId) ?? this.get('report-only') ?? null;
    if (!fixer) return null;
    const withRule: FixerContext = { ...ctx, ruleId };
    if (!fixer.canFix(node, withRule)) return null;
    return fixer.fix(node, withRule);
  }
}
