/**
 * Fixer types — the contract every fixer must satisfy.
 */

export type FixSource = 'rule' | 'on-device' | 'cloud' | 'heuristic' | 'prebaked';

export interface FixResult {
  ruleId: string;
  selector: string;
  /** data-hh-id when fixing a Haunted Hollow element */
  hhId?: string;
  /** Snapshot of outerHTML before the fix (truncated to 2,000 chars) */
  before: string;
  /** Snapshot of outerHTML after the fix */
  after: string;
  source: FixSource;
  needsReview: boolean;
  note?: string;
  /**
   * Restore the element exactly. Fixes must change or add attributes, never
   * remove an existing one: re-adding it on undo moves it to the end of the tag,
   * so outerHTML no longer matches (caught by the exorcism undo property test).
   */
  undo: () => void;
}

export interface FixerContext {
  doc: Document;
  /** The axe rule that flagged the node, when known. */
  ruleId?: string;
}

export interface Fixer {
  /** Unique fixer id */
  readonly id: string;
  /** axe rule IDs this fixer handles */
  readonly handles: string[];
  canFix(node: Element, ctx: FixerContext): boolean;
  fix(node: Element, ctx: FixerContext): Promise<FixResult>;
}
