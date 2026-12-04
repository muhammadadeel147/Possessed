import type { FixSource } from '@possessed/core';

/** Fix-source badge colours from design-system.md (text meets 4.5:1 on crypt). */
const STYLE: Record<FixSource, { label: string; icon: string; className: string }> = {
  rule: { label: 'rule', icon: '', className: 'text-bone border-bone' },
  'on-device': { label: 'on-device AI', icon: '🔒', className: 'text-ectoplasm border-ectoplasm' },
  cloud: { label: 'cloud AI', icon: '☁️', className: 'text-[#b3a6ff] border-[#b3a6ff]' },
  heuristic: { label: 'heuristic', icon: '⚠️', className: 'text-candle border-candle' },
  prebaked: { label: 'prebaked', icon: '📜', className: 'text-fog border-fog' },
};

export function SourceTag({ source }: { source: FixSource }) {
  const s = STYLE[source];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 text-xs font-semibold ${s.className}`}>
      {s.icon && <span aria-hidden="true">{s.icon}</span>}
      {s.label}
    </span>
  );
}
