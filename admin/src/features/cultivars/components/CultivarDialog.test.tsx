import { describe, it, expect } from 'vitest';
import { shouldAutoCheckBrs } from './CultivarDialog';

describe('shouldAutoCheckBrs', () => {
  it('detects a BRS prefix', () => {
    expect(shouldAutoCheckBrs('BRS Quenia', false)).toBe(true);
  });

  it('is case insensitive', () => {
    expect(shouldAutoCheckBrs('brs quenia', false)).toBe(true);
  });

  it('ignores BRS elsewhere in the name', () => {
    expect(shouldAutoCheckBrs('Capim BRS', false)).toBe(false);
  });

  it('stops overriding once the admin has touched the checkbox', () => {
    expect(shouldAutoCheckBrs('BRS Quenia', true)).toBe(false);
  });
});
