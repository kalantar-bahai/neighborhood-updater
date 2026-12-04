import { describe, expect, it } from 'vitest';
import { hostsPlusFacilitators } from './homeCount';

describe('hostsPlusFacilitators', () => {
  it('adds hosts and facilitators', () => {
    expect(hostsPlusFacilitators({ devotionalHosts: 3, educationalFacilitators: 2 })).toBe(5);
  });
  it('keeps a real zero', () => {
    expect(hostsPlusFacilitators({ devotionalHosts: 0, educationalFacilitators: 0 })).toBe(0);
  });
  it('is null without counts', () => {
    expect(hostsPlusFacilitators(null)).toBeNull();
    expect(hostsPlusFacilitators(undefined)).toBeNull();
  });
});
