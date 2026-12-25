import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';

// #593 (cluster-notebook #639): the activity screens' person search (create flow, roster, Already here?) asks
// forCircle; the gathering picker (useDebouncedSearch) does not.
describe('forCircle in the person searches', () => {
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  test('the activity client sends forCircle=1', () => {
    expect(read('./ActivityUi.tsx')).toContain('apiFetch(`/api/individuals?${ownerParam(owner)}&search=${encodeURIComponent(query)}&forCircle=1`)');
  });
  test('the gathering picker does not', () => {
    expect(read('./useDebouncedSearch.ts')).not.toContain('forCircle');
  });
});
