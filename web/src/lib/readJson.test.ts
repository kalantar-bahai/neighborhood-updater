import { describe, expect, test } from 'vitest';
import { readJson } from './readJson';

describe('readJson', () => {
  test('gives the body of a successful answer', async () => {
    expect(await readJson(new Response('{"a":1}'), 'Failed')).toEqual({ a: 1 });
  });
  test('throws the answer\'s own error message', async () => {
    await expect(readJson(new Response('{"error":"Access denied"}', { status: 403 }), 'Failed')).rejects.toThrow('Access denied');
  });
  test('throws the fallback when a failure has no message', async () => {
    await expect(readJson(new Response('{}', { status: 500 }), 'Failed to load people')).rejects.toThrow('Failed to load people');
  });
  test.each([500, 200])('throws the fallback, not a parse error, when the body is not JSON (%i)', async status => {
    await expect(readJson(new Response('<html>oops</html>', { status }), 'The move failed')).rejects.toThrow('The move failed');
  });
});
