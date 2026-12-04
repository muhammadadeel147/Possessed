/**
 * export-markdown.ts — a readable Grimoire: summary table, then each fix with
 * its rule, WCAG criteria, selector, source badge, a before/after diff and the
 * review flag. Ends with an honest disclaimer.
 */

import { createTwoFilesPatch } from 'diff';
import type { Grimoire, GrimoireFix, GrimoireUnresolved } from './report';
import { DISCLAIMER, SOURCE_BADGE, ZERO_LEVEL_MESSAGE } from './copy';

const OPEN_TAG = /^<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/;
const ATTR = /([^\s=>/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;

/** Lay an opening tag out one attribute per line, so a diff shows only the changed attributes. */
function explodeOpeningTag(html: string): { text: string; rest: string } | null {
  const m = OPEN_TAG.exec(html);
  if (!m) return null;
  const attrs = [...(m[2] ?? '').matchAll(ATTR)].map((a) => (a[2] === undefined ? a[1]! : `${a[1]}=${a[2]}`));
  const lines = [`<${m[1]}`, ...attrs.map((a) => `  ${a}`), m[3] ? '/>' : '>'];
  return { text: lines.join('\n'), rest: html.slice(m[0].length) };
}

/**
 * Unified diff of before/after HTML. When only the opening tag changed (every
 * Possessed fix), the diff is trimmed to the changed attributes.
 * Returns null when nothing changed.
 */
export function htmlDiff(before: string, after: string): string | null {
  if (before === after) return null;
  const a = explodeOpeningTag(before);
  const b = explodeOpeningTag(after);
  let oldText: string;
  let newText: string;
  if (a && b && a.rest === b.rest) {
    const tail = a.rest.trim() ? '\n  …' : '';
    oldText = a.text + tail;
    newText = b.text + tail;
  } else {
    oldText = before;
    newText = after;
  }
  const patch = createTwoFilesPatch('before', 'after', oldText + '\n', newText + '\n', undefined, undefined, { context: 2 });
  return patch
    .split('\n')
    .filter((line) => !/^={10,}$/.test(line) && !line.startsWith('\\ No newline'))
    .map((line) => line.replace(/^(---|\+\+\+) (before|after)\t?$/, '$1 $2'))
    .join('\n')
    .trimEnd();
}

/** A code fence longer than any backtick run inside the content. */
function fence(content: string, lang = ''): string {
  const longest = Math.max(2, ...[...content.matchAll(/`+/g)].map((m) => m[0].length));
  const ticks = '`'.repeat(longest + 1);
  return `${ticks}${lang}\n${content}\n${ticks}`;
}

function code(s: string): string {
  return s.includes('`') ? `\`\` ${s} \`\`` : `\`${s}\``;
}

function cell(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function fixSection(f: GrimoireFix, n: number): string {
  const lines = [
    `### ${n}. ${f.ruleId} · ${f.impact}`,
    '',
    `- **Element:** ${code(f.selector)}${f.hhId ? ` (${code(`data-hh-id="${f.hhId}"`)})` : ''}`,
    `- **WCAG:** ${f.wcag.length ? f.wcag.join(', ') : '—'}`,
    `- **Source:** ${SOURCE_BADGE[f.source]}`,
    `- **Review:** ${f.needsReview ? '⚠️ needs human review' : '✓ rule-based change'}`,
  ];
  if (f.note) lines.push(`- **Note:** ${f.note.replace(/\r?\n/g, ' ')}`);
  lines.push('');
  const diff = htmlDiff(f.before, f.after);
  lines.push(diff ? fence(diff, 'diff') : '_No DOM change._');
  return lines.join('\n');
}

function unresolvedItem(u: GrimoireUnresolved): string {
  const kind = u.lesserHaunting ? 'lesser haunting' : `WCAG ${u.wcag.join(', ') || '—'}`;
  const count = `${u.nodes.length} element${u.nodes.length === 1 ? '' : 's'}`;
  const head = `- **${u.ruleId}** (${u.impact}, ${kind}): ${u.description} ${count}. [How to fix](${u.helpUrl})`;
  const shown = u.nodes.slice(0, 5).map((nd) => `  - ${code(nd.selector || nd.html.slice(0, 80))}`);
  if (u.nodes.length > 5) shown.push(`  - …and ${u.nodes.length - 5} more`);
  return [head, ...shown].join('\n');
}

export function exportMarkdown(g: Grimoire): string {
  const wcagLeft = g.unresolved.filter((u) => !u.lesserHaunting).length;
  const remaining =
    g.levelAfter === 0
      ? ZERO_LEVEL_MESSAGE
      : `${wcagLeft} spirit${wcagLeft === 1 ? '' : 's'} remain${wcagLeft === 1 ? 's' : ''}.`;

  const sources = Object.entries(g.stats.bySource)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${SOURCE_BADGE[s as keyof typeof SOURCE_BADGE]} ${n}`)
    .join(' · ') || '—';
  const impacts = Object.entries(g.stats.byImpact)
    .filter(([, n]) => n > 0)
    .map(([i, n]) => `${i} ${n}`)
    .join(' · ') || '—';

  const out = [
    `# Grimoire: ${g.title || g.url}`,
    '',
    g.url,
    '',
    `The page was **${g.levelBefore}% possessed** before the exorcism and **${g.levelAfter}% possessed** after it. ${remaining}`,
    ...(g.cancelled ? ['', '_The exorcism was stopped before it finished._'] : []),
    '',
    '| | |',
    '|---|---|',
    `| Started | ${cell(g.startedAt)} |`,
    `| Finished | ${cell(g.finishedAt)} |`,
    `| Fixes applied | ${g.stats.fixes} |`,
    `| Need human review | ${g.stats.needsReview} |`,
    `| By source | ${cell(sources)} |`,
    `| By impact | ${cell(impacts)} |`,
    `| Still unresolved | ${g.unresolved.length} rule${g.unresolved.length === 1 ? '' : 's'} |`,
    '',
    '## Fixes',
    '',
    g.fixes.length ? g.fixes.map((f, i) => fixSection(f, i + 1)).join('\n\n') : '_No fixes were applied._',
    '',
    ...(g.alsoCleansed.length
      ? [
          '### Also cleansed',
          '',
          ...g.alsoCleansed.map(
            (a) =>
              `- **${a.ruleId}** · ${a.impact} · ${code(a.selector)}` +
              `${a.hhId ? ` (${code(`data-hh-id="${a.hhId}"`)})` : ''}: ${a.reason}`,
          ),
          '',
        ]
      : []),
    '## Spirits that need a human exorcist',
    '',
    g.unresolved.length
      ? g.unresolved.map(unresolvedItem).join('\n')
      : '_Automated checks found nothing more. That is not the same as accessible; see below._',
    '',
    '---',
    '',
    `_${DISCLAIMER}_`,
    '',
  ];
  return out.join('\n');
}
