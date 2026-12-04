import { describe, it, expect } from 'vitest';
import { DEFAULT_CLOUD_ENDPOINT, EXTENSION_DEFAULTS } from './settings-store';

describe('extension defaults', () => {
  it('keeps cloud AI off until the user opts in (privacy rule)', () => {
    expect(EXTENSION_DEFAULTS.cloud).toBe(false);
  });

  it('points the cloud tier at the public HTTPS function, ready for opt-in', () => {
    expect(DEFAULT_CLOUD_ENDPOINT).toMatch(/^https:\/\/[^/]+\/api$/);
    expect(EXTENSION_DEFAULTS.cloudEndpoint).toBe(DEFAULT_CLOUD_ENDPOINT);
  });
});
