import * as RadixSwitch from '@radix-ui/react-switch';
import * as RadixSlider from '@radix-ui/react-slider';
import { useId } from 'react';
import type { ReactNode } from 'react';
import type { FixSource } from '@possessed/core';
import { SOURCE_BADGE } from '@possessed/core';

export function Switch(props: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** Render the label visually (otherwise it is only for assistive tech). */
  showLabel?: boolean;
  description?: ReactNode;
}) {
  const id = useId();
  const descId = `${id}-desc`;
  return (
    <div className="sc-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
      {props.showLabel !== false && (
        <div>
          <label htmlFor={id} style={{ fontWeight: 600 }}>{props.label}</label>
          {props.description && <p id={descId} className="sc-muted">{props.description}</p>}
        </div>
      )}
      <RadixSwitch.Root
        id={id}
        className="sc-switch"
        checked={props.checked}
        onCheckedChange={props.onChange}
        disabled={props.disabled ?? false}
        {...(props.showLabel === false ? { 'aria-label': props.label } : {})}
        {...(props.description ? { 'aria-describedby': descId } : {})}
      >
        <RadixSwitch.Thumb className="sc-switch-thumb" />
      </RadixSwitch.Root>
    </div>
  );
}

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Called when the user lets go; use it for expensive updates. */
  onCommit?: (v: number) => void;
  disabled?: boolean;
  valueText?: (v: number) => string;
}) {
  return (
    <RadixSlider.Root
      className="sc-slider"
      min={props.min}
      max={props.max}
      step={props.step}
      value={[props.value]}
      disabled={props.disabled ?? false}
      onValueChange={(v) => props.onChange(v[0] ?? props.min)}
      onValueCommit={(v) => props.onCommit?.(v[0] ?? props.min)}
    >
      <RadixSlider.Track className="sc-slider-track">
        <RadixSlider.Range className="sc-slider-range" />
      </RadixSlider.Track>
      <RadixSlider.Thumb
        className="sc-slider-thumb"
        aria-label={props.label}
        {...(props.valueText ? { 'aria-valuetext': props.valueText(props.value) } : {})}
      />
    </RadixSlider.Root>
  );
}

export function SourceBadge({ source }: { source: FixSource }) {
  return <span className={`sc-badge sc-badge-${source}`}>{SOURCE_BADGE[source]}</span>;
}

export function ReviewBadge() {
  return <span className="sc-badge sc-badge-review">needs review</span>;
}
