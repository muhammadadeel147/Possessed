import { describe, it, expect } from 'vitest';
import { createPossession } from './index';

describe('core bootstrap', () => {
  it('exports createPossession', () => {
    expect(typeof createPossession).toBe('function');
  });

  it('createPossession returns a Possession with all 6 spirits registered', () => {
    const possession = createPossession(document);
    expect(possession.spirits.get('fog')).toBeDefined();
    expect(possession.spirits.get('drain')).toBeDefined();
    expect(possession.spirits.get('tunnel')).toBeDefined();
    expect(possession.spirits.get('scramble')).toBeDefined();
    expect(possession.spirits.get('tremor')).toBeDefined();
    expect(possession.spirits.get('void')).toBeDefined();
    possession.destroy();
  });

  it('createPossession exposes an events bus', () => {
    const possession = createPossession(document);
    expect(typeof possession.events.on).toBe('function');
    expect(typeof possession.events.emit).toBe('function');
    possession.destroy();
  });

  it('createPossession exposes an audit() method', () => {
    const possession = createPossession(document);
    expect(typeof possession.audit).toBe('function');
    possession.destroy();
  });
});
