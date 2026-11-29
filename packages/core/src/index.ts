/**
 * Possessed Core — public API
 * Framework-agnostic accessibility possession engine.
 */

export type { SpiritId, Spirit, SpiritContext } from './spirits/types';
export type { MotionPolicy } from './host/motion';
export type { SpeechPort } from './host/speech-port';
export type { DrainMode } from './spirits/drain';
export type { Violation, AuditResult, AuditOptions, ViolationNode } from './audit/axe';
export type { ScoreBreakdown, ImpactBreakdown } from './audit/score';

export { SpiritRegistry } from './spirits/registry';
export { Fog } from './spirits/fog';
export { Drain } from './spirits/drain';
export { Tunnel } from './spirits/tunnel';
export { Scramble } from './spirits/scramble';
export { Tremor } from './spirits/tremor';
export { Void } from './spirits/void/void';
export { createMotionPolicy, flashGuard } from './host/motion';
export { getPossessedHost, destroyPossessedHost, PossessedHost } from './host/possessed-host';
export { BrowserSpeech, FakeSpeech } from './host/speech-port';
export { SafetyNotice, MemoryStorage } from './host/safety-notice';
export type { SafetyChoice, StoragePort } from './host/safety-notice';
export { runAudit } from './audit/axe';
export { possessionLevel, breakdown } from './audit/score';
export { intensitiesFromAudit } from './audit/spirit-coupling';
export { EventBus } from './exorcism/events';
export type { PossessionEvent } from './exorcism/events';
export { FixerRegistry } from './fixers/registry';
export { ContrastFixer } from './fixers/contrast';
export { FormLabelFixer } from './fixers/form-label';
export { HtmlLangFixer } from './fixers/html-lang';
export { TargetSizeFixer } from './fixers/target-size';
export { ReportOnlyFixer } from './fixers/report-only';
export { FakeButtonFixer, findFakeButtons } from './fixers/fake-button';
export { createDefaultFixerRegistry, applyRuleFixers } from './fixers/defaults';
export type { RegistryOptions } from './fixers/defaults';
export { createImageAltFixer, createAccessibleNameFixer } from './fixers/ai-fixers';
export type { AiFixerOptions } from './fixers/ai-fixers';
export { buildImageRequest, buildElementRequest } from './fixers/ai-context';

// AI layer
export type { AiSource, AiAnswer, AiProvider, ImageRequest, ElementRequest, PreparedImage } from './ai/types';
export { TieredAi } from './ai/describe';
export type { TieredAnswer, TieredAiOptions } from './ai/describe';
export { altTextPrompt, nameElementPrompt, postProcess, isGeneric, ALT_MAX, NAME_MAX, GENERIC_WORDS } from './ai/prompts';
export { MemoryCache, KeyValueCache, IndexedDbCache, createWebCache } from './ai/cache';
export type { CachePort, KeyValueStore } from './ai/cache';
export { prepareImage } from './ai/image-prep';
export { sha256Hex } from './ai/hash';
export { PrebakedProvider } from './ai/providers/prebaked';
export type { PrebakedEntry, PrebakedMap } from './ai/providers/prebaked';
export { OnDeviceProvider } from './ai/providers/on-device';
export type { Availability, LanguageModelApi, LanguageModelSession } from './ai/providers/on-device';
export { CloudProvider } from './ai/providers/cloud';
export { HeuristicProvider, humaniseFilename } from './ai/providers/heuristic';
export type { Fixer, FixResult, FixSource, FixerContext } from './fixers/types';
export { fixContrast } from './color/adjust';
export { relativeLuminance, contrastRatio, parseColour, resolveBackground, isLargeText } from './color/contrast-math';

import type { SpiritId, SpiritContext } from './spirits/types';
import { getPossessedHost, destroyPossessedHost } from './host/possessed-host';
import { createMotionPolicy } from './host/motion';
import type { MotionPolicy } from './host/motion';
import type { SpeechPort } from './host/speech-port';
import { SpiritRegistry } from './spirits/registry';
import { Fog } from './spirits/fog';
import { Drain } from './spirits/drain';
import { Tunnel } from './spirits/tunnel';
import { Scramble } from './spirits/scramble';
import { Tremor } from './spirits/tremor';
import { Void } from './spirits/void/void';
import type { PossessedHost } from './host/possessed-host';
import { EventBus } from './exorcism/events';
import { runAudit } from './audit/axe';
import { possessionLevel } from './audit/score';
import { intensitiesFromAudit } from './audit/spirit-coupling';

export interface PossessionOptions {
  calmMode?: boolean;
  speech?: SpeechPort;
  /** Auto mode: run an audit on possess and set spirit intensities automatically. */
  autoAudit?: boolean;
}

export interface Possession {
  host: PossessedHost;
  spirits: SpiritRegistry;
  motion: MotionPolicy;
  events: EventBus;
  context: (signal: AbortSignal) => SpiritContext;
  /**
   * Run an audit and update spirit intensities.
   * Emits audit:start, audit:done, level:change, spirit:intensity / spirit:banished.
   */
  audit(): Promise<number>;
  destroy(): void;
}

export function createPossession(
  doc: Document,
  options: PossessionOptions = {},
): Possession {
  const host = getPossessedHost(doc);
  const motion = createMotionPolicy(options.calmMode ?? false);
  const registry = new SpiritRegistry();
  const events = new EventBus();

  registry.register(new Fog());
  registry.register(new Drain());
  registry.register(new Tunnel());
  registry.register(new Scramble());
  registry.register(new Tremor());
  registry.register(new Void());

  const context = (signal: AbortSignal): SpiritContext => ({
    doc,
    host,
    motion,
    signal,
    ...(options.speech !== undefined ? { speech: options.speech } : {}),
  });

  let currentLevel = 0;

  async function audit(): Promise<number> {
    events.emit('audit:start', { type: 'audit:start' });
    const result = await runAudit(doc);
    events.emit('audit:done', { type: 'audit:done', result });

    const level = possessionLevel(result.violations);
    if (level !== currentLevel) {
      events.emit('level:change', { type: 'level:change', level, prev: currentLevel });
      currentLevel = level;
    }

    const intensities = intensitiesFromAudit(result.violations);
    for (const [id, intensity] of Object.entries(intensities) as [SpiritId, number][]) {
      if (intensity === 0) {
        events.emit('spirit:banished', { type: 'spirit:banished', id });
      } else {
        events.emit('spirit:intensity', { type: 'spirit:intensity', id, intensity });
      }
    }

    return level;
  }

  return {
    host,
    spirits: registry,
    motion,
    events,
    context,
    audit,
    destroy() {
      registry.exorciseAll();
      motion.destroy();
      events.clear();
      destroyPossessedHost(doc);
    },
  };
}
