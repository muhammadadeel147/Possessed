# Requirements Document

> Written retrospectively on 2026-12-04 from the Stage 6 brief in the master prompt and the code that shipped. The build itself ran from the stage brief and the steering files, not from this document.

## Introduction

Rule-based fixers repair accessibility barriers that need no AI: low text contrast, unlabeled form fields, a missing page language, small click targets and clickable `div`s that are not buttons. Rules that cannot be fixed safely are reported with guidance for a person to act on. Every fix records what it changed and can undo it exactly, so exorcising a page restores its original markup.

The code lives in `packages/core/src/fixers/` (`types.ts`, `registry.ts`, `contrast.ts`, `form-label.ts`, `html-lang.ts`, `target-size.ts`, `report-only.ts`, `fake-button.ts`, `defaults.ts`) and `packages/core/src/color/` (`contrast-math.ts`, `adjust.ts`). The AI fixers in the same folder belong to the free-ai-layer spec.

## Requirements

### Requirement 1: Fixer contract and registry

**User Story:** As a maintainer, I want one contract for all fixers, so that the exorcism ritual and the Grimoire can treat them alike.

#### Acceptance Criteria

1. The system SHALL define `Fixer { id, handles, canFix(node, ctx), fix(node, ctx) }` and `FixResult { ruleId, selector, hhId?, before, after, source, needsReview, note?, undo }`.
2. WHEN a fixer snapshots an element THEN `before` and `after` SHALL be `outerHTML` truncated to 2,000 characters.
3. WHEN `FixerRegistry.tryFix(ruleId, node, ctx)` is called THEN the system SHALL use the fixer whose `handles` includes the rule, and otherwise the fixer with id `report-only`.
4. IF the chosen fixer's `canFix` returns false THEN `tryFix` SHALL return `null`.
5. WHEN a fixer changes an element THEN it SHALL only change or add attributes and SHALL NOT remove an existing one, because re-adding an attribute on undo moves it and breaks an exact restore.
6. WHEN `undo()` is called THEN the element's `outerHTML` SHALL equal its value before the fix.

### Requirement 2: Contrast maths

**User Story:** As a developer, I want accurate WCAG contrast numbers, so that a fix is judged the way axe judges it.

#### Acceptance Criteria

1. The system SHALL compute relative luminance with the sRGB threshold 0.04045 and the contrast ratio `(L1 + 0.05) / (L2 + 0.05)`.
2. WHEN `parseColour(css)` is called THEN the system SHALL parse any CSS colour with culori, including alpha, and return `null` for `transparent`, keywords such as `inherit`, and unparsable input.
3. WHEN `resolveBackground(el)` is called THEN the system SHALL walk the ancestors, stop at the first opaque background colour, composite semi-transparent ones, and use white as the final fallback.
4. IF an element or ancestor has a `background-image` (including gradients) THEN `resolveBackground` SHALL return `null`.
5. WHEN `isLargeText(el)` is called THEN it SHALL be true for a font size of 24 px or more, or 18.66 px or more with weight 700 or more.

### Requirement 3: Colour adjustment

**User Story:** As a designer, I want the smallest colour change that passes, so that the repaired page still looks like the original.

#### Acceptance Criteria

1. WHEN `fixContrast(fg, bg, target)` receives a pair that already meets the target THEN it SHALL return `fg` unchanged.
2. WHEN the pair fails THEN the system SHALL binary-search OKLCH lightness at fixed hue and chroma (reduced only by gamut clamping) for the colour nearest the original that reaches `target + 0.05`.
3. The search SHALL try the direction that suits the background first (toward black on a light background, toward white on a dark one), then the other direction.
4. IF the margin cannot be reached THEN the system SHALL retry with the bare target.
5. IF the target is unreachable in both directions THEN the system SHALL return `#000000` or `#ffffff`, whichever has the higher contrast with `bg`.
6. IF the target is reachable by black or white THEN the returned colour SHALL meet it.

### Requirement 4: Contrast fixer

**User Story:** As a developer, I want low-contrast text repaired in place, so that axe's `color-contrast` rule passes.

#### Acceptance Criteria

1. WHEN the rule is `color-contrast` or `color-contrast-enhanced` THEN `ContrastFixer` SHALL pick target 3.0 for large text and 4.5 otherwise.
2. WHEN fixing THEN the system SHALL set an inline `color` with `style.setProperty('color', value, 'important')`.
3. IF the background cannot be resolved THEN the result SHALL have `needsReview: true` and a note asking for a manual contrast check.
4. WHEN `undo()` is called THEN the `style` attribute SHALL be restored to its exact original text, or removed if there was none.

### Requirement 5: Form label, language and target size

**User Story:** As a developer, I want the common structural gaps filled with sensible values, so that I only review the uncertain ones.

#### Acceptance Criteria

1. WHEN `FormLabelFixer` handles `label` or `select-name` on an input, select or textarea THEN it SHALL set `aria-label` from the placeholder, else the humanised `name` or `id` (`first_name` becomes "First Name"), else a wrapping label's text, else the previous text node, else "Field".
2. IF the name came only from `name`/`id`, or nothing was found, THEN `needsReview` SHALL be true. IF it came from the placeholder or nearby text THEN `needsReview` SHALL be false.
3. WHEN `HtmlLangFixer` handles `html-has-lang` or `valid-lang` on `<html>` THEN it SHALL set `lang` from Chrome's `LanguageDetector` if available and confident, else `"en"`, with `needsReview: true`.
4. WHEN `TargetSizeFixer` handles `target-size` THEN it SHALL set `min-width` and `min-height` to 24px and, for an element smaller than 24px in either dimension, `inline-flex` with centring and padding to make up the difference.
5. WHEN any of these fixers is undone THEN the attribute it added SHALL be removed, or the previous value restored, and `outerHTML` SHALL match the original.

### Requirement 6: Report-only fixer

**User Story:** As a developer, I want issues that need human judgement listed with guidance, so that nothing is silently ignored or wrongly "fixed".

#### Acceptance Criteria

1. WHEN a rule is `heading-order`, `region`, `bypass`, `skip-link`, or a listed `landmark-*` rule, or has no fixer, THEN `ReportOnlyFixer` SHALL return a `FixResult` with source `rule`, `needsReview: true`, and a note with a link.
2. The fixer SHALL make no DOM change, and `after` SHALL equal `before`.

### Requirement 7: Fake-button fix and default registry

**User Story:** As a keyboard user, I want clickable `div`s to be operable, so that they can be reached and activated without a mouse.

#### Acceptance Criteria

1. WHEN `FakeButtonFixer` fixes a `div` or `span` with no `role` and no `tabindex` THEN it SHALL add `role="button"`, `tabindex="0"` and a keydown listener that calls `click()` on Enter or Space, with `needsReview: true`.
2. WHEN undone THEN the added attributes and listener SHALL be removed.
3. WHEN `findFakeButtons(doc)` is called THEN it SHALL return leaf-like `div`/`span` elements with an `onclick` attribute or `cursor: pointer` and their own text, outside `<possessed-root>`.
4. WHEN `applyRuleFixers(doc)` is called THEN the system SHALL audit, apply the matching fixer to every violation node that has an element, handle `image-alt` first, skip links already named through an image, then fix fake buttons, and return all results.
