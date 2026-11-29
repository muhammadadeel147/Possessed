/**
 * axe.ts — runs axe-core against a document and normalises results.
 *
 * Rules:
 * - Excludes <possessed-root> from all scans.
 * - Tags: wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa (required).
 * - Best-practice pass runs separately and is marked as "lesser hauntings".
 * - Supports AbortSignal and element-scoped re-audits.
 */

import axe from 'axe-core';

export interface ViolationNode {
  selector: string;
  html: string;
  /** May be null when the element has been removed from the DOM. */
  target: Element | null;
}

export interface Violation {
  id: string;
  impact: 'critical' | 'serious' | 'moderate' | 'minor';
  description: string;
  helpUrl: string;
  wcag: string[];
  nodes: ViolationNode[];
  /** true when this violation comes from the best-practice pass */
  lesserHaunting: boolean;
}

export interface AuditResult {
  violations: Violation[];
  /** Milliseconds the audit took */
  duration: number;
  /** URL of the audited document */
  url: string;
}

export interface AuditOptions {
  /** Restrict audit to this element and its descendants. */
  scope?: Element;
  signal?: AbortSignal;
}

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const;
const BEST_PRACTICE_TAGS = ['best-practice'] as const;

/** Extract WCAG success criteria references from an axe rule. */
function extractWcag(tags: string[]): string[] {
  return tags
    .filter((t) => /^wcag\d{3,}/.test(t))
    .map((t) => {
      const digits = t.replace('wcag', '');
      // e.g. "wcag143" → "1.4.3"
      return digits.length >= 3
        ? `${digits[0]}.${digits[1]}.${digits.slice(2)}`
        : t;
    });
}

function normaliseImpact(
  impact: axe.ImpactValue | undefined,
): Violation['impact'] {
  if (impact === 'critical') return 'critical';
  if (impact === 'serious') return 'serious';
  if (impact === 'moderate') return 'moderate';
  return 'minor';
}

function normaliseViolations(
  results: axe.Result[],
  lesserHaunting: boolean,
): Violation[] {
  return results.map((r): Violation => ({
    id: r.id,
    impact: normaliseImpact(r.impact),
    description: r.description,
    helpUrl: r.helpUrl,
    wcag: extractWcag(r.tags),
    lesserHaunting,
    nodes: r.nodes.map((n): ViolationNode => ({
      selector: Array.isArray(n.target) ? n.target.join(' ') : String(n.target),
      html: n.html,
      target: n.element ?? null,
    })),
  }));
}

/** Runs axe against a document or scoped element. */
async function runAxe(
  doc: Document,
  scope: Element | Document,
  tags: readonly string[],
  signal?: AbortSignal,
): Promise<axe.AxeResults> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  return new Promise<axe.AxeResults>((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }

    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', onAbort, { once: true });

    // axe.run expects a context (element or document) and options
    const context: axe.ElementContext = scope instanceof Element
      ? { include: [scope], exclude: [['possessed-root']] }
      : { exclude: [['possessed-root']] };

    axe.run(
      context,
      {
        runOnly: { type: 'tag', values: tags as string[] },
        // Without this, result nodes carry no live element reference.
        elementRef: true,
      },
      (err, results) => {
        signal?.removeEventListener('abort', onAbort);
        if (err) { reject(err); return; }
        resolve(results);
      },
    );
  });
}

/**
 * runAudit — full audit with WCAG + best-practice passes.
 */
export async function runAudit(
  doc: Document,
  options: AuditOptions = {},
): Promise<AuditResult> {
  const start = performance.now();
  const scope = options.scope ?? doc;

  // axe-core allows only one run at a time, so the passes must be sequential.
  const wcagResults = await runAxe(doc, scope, WCAG_TAGS, options.signal);
  const bpResults = await runAxe(doc, scope, BEST_PRACTICE_TAGS, options.signal);

  const violations: Violation[] = [
    ...normaliseViolations(wcagResults.violations, false),
    ...normaliseViolations(bpResults.violations, true),
  ];

  return {
    violations,
    duration: performance.now() - start,
    url: doc.URL ?? '',
  };
}
