import { describe, expect, it } from 'vitest';
import { CAUTION_REASON_MAX, CAUTION_WARNING_MAX, validateCaution } from './caution';

describe('validateCaution', () => {
  it('needs a warning', () => {
    expect(validateCaution(' ', '')).toEqual({ warning: 'Enter a warning' });
    expect(validateCaution('Call the CSO first', '')).toEqual({});
  });
  it('checks the lengths cluster-notebook allows, after trimming', () => {
    expect(validateCaution(' ' + 'x'.repeat(CAUTION_WARNING_MAX) + ' ', '')).toEqual({});
    expect(validateCaution('x'.repeat(CAUTION_WARNING_MAX + 1), '')).toEqual({ warning: `${CAUTION_WARNING_MAX} characters at most` });
    expect(validateCaution('ok', 'x'.repeat(CAUTION_REASON_MAX + 1))).toEqual({ reason: '1,000 characters at most' });
  });
});
