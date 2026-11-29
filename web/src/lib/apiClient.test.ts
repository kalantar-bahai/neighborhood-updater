import { afterEach, describe, expect, test, vi } from 'vitest';
import { adminRead, adminWrite, createIndividual, readJson, readJsonLenient, readJsonStrict, sendJson } from './apiClient';

const answer = (body: string, status = 200) => new Response(body, { status });
const HTML = '<html>oops</html>';

function stubFetch(result: Response | Error) {
  const fetch = vi.fn(async () => { if (result instanceof Error) throw result; return result; });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('sendJson', () => {
  test('sends the method, the JSON header and the body', async () => {
    const fetch = stubFetch(answer('{}'));
    await sendJson('/api/x', 'PATCH', { a: 1, b: null });
    expect(fetch).toHaveBeenCalledWith('/api/x', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"a":1,"b":null}' });
  });
  test('sends a string body as it is', async () => {
    const fetch = stubFetch(answer('{}'));
    await sendJson('/api/x', 'POST', '{"a":1}');
    expect(fetch).toHaveBeenCalledWith('/api/x', expect.objectContaining({ body: '{"a":1}' }));
  });
});

const readers = [['readJson', readJson], ['readJsonStrict', readJsonStrict], ['readJsonLenient', readJsonLenient]] as const;

describe.each(readers)('%s', (_name, read) => {
  test('gives the body of a successful answer', async () => {
    expect(await read(answer('{"a":1}'), 'Failed')).toEqual({ a: 1 });
  });
  test('throws the answer\'s own error message', async () => {
    await expect(read(answer('{"error":"Access denied"}', 403), 'Failed')).rejects.toThrow('Access denied');
  });
  test('throws the fallback when a failure has no message', async () => {
    await expect(read(answer('{}', 500), 'Failed to load people')).rejects.toThrow('Failed to load people');
  });
});

describe('a body that is not JSON', () => {
  test.each([500, 200])('readJson throws the fallback (%i)', async status => {
    await expect(readJson(answer(HTML, status), 'The move failed')).rejects.toThrow('The move failed');
  });
  test.each([500, 200])('readJsonStrict throws the parse error (%i)', async status => {
    await expect(readJsonStrict(answer(HTML, status), 'Save failed')).rejects.toThrow(SyntaxError);
  });
  test('readJsonLenient throws the fallback on a failed status', async () => {
    await expect(readJsonLenient(answer(HTML, 500), 'Could not save that.')).rejects.toThrow('Could not save that.');
  });
  test('readJsonLenient reads as {} on a successful status', async () => {
    expect(await readJsonLenient(answer(HTML), 'Failed')).toEqual({});
  });
});

const admin = [
  ['adminRead', () => adminRead('/api/admin/x', "Couldn't load places")],
  ['adminWrite', () => adminWrite('/api/admin/x', 'POST', { a: 1 }, "Couldn't load places")],
] as const;

describe.each(admin)('%s', (_name, ask) => {
  test('worked: no error, and the body', async () => {
    stubFetch(answer('{"places":[]}'));
    expect(await ask()).toEqual({ data: { places: [] }, error: '' });
  });
  test.each([403, 200])('the answer\'s own error, also on a successful status (%i)', async status => {
    stubFetch(answer('{"error":"Access denied","code":"X"}', status));
    expect(await ask()).toEqual({ data: { error: 'Access denied', code: 'X' }, error: 'Access denied' });
  });
  test('a failure with no message', async () => {
    stubFetch(answer('{}', 500));
    expect((await ask()).error).toBe("Couldn't load places.");
  });
  test('no answer at all', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    expect(await ask()).toEqual({ data: {}, error: "Couldn't load places. Please try again." });
  });
  test('a JSON null body counts as no answer', async () => {
    stubFetch(answer('null'));
    expect((await ask()).error).toBe("Couldn't load places. Please try again.");
  });
});

describe('an admin body that is not JSON', () => {
  test.each([500, 200])('on a read counts as no answer (%i)', async status => {
    stubFetch(answer(HTML, status));
    expect((await adminRead('/api/admin/x', "Couldn't load places")).error).toBe("Couldn't load places. Please try again.");
  });
  test('on a write with a failed status gives the short message', async () => {
    stubFetch(answer(HTML, 500));
    expect(await adminWrite('/api/admin/x', 'POST', {}, "Couldn't add the role")).toEqual({ data: {}, error: "Couldn't add the role." });
  });
  test('on a write with a successful status counts as done', async () => {
    stubFetch(answer(HTML));
    expect((await adminWrite('/api/admin/x', 'POST', {}, "Couldn't add the role")).error).toBe('');
  });
});

describe('createIndividual', () => {
  test('posts the nucleus and name, and gives the new person', async () => {
    const fetch = stubFetch(answer('{"id":"p1","name":"Test Person"}'));
    expect(await createIndividual('Alpha', 'Test Person')).toEqual({ id: 'p1', name: 'Test Person' });
    expect(fetch).toHaveBeenCalledWith('/api/individuals', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"nucleus":"Alpha","name":"Test Person"}',
    });
  });
  test('throws "Create failed" when a failure has no message', async () => {
    stubFetch(answer('{}', 500));
    await expect(createIndividual('Alpha', 'Test Person')).rejects.toThrow('Create failed');
  });
  test('lets a network failure through', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    await expect(createIndividual('Alpha', 'Test Person')).rejects.toThrow('Failed to fetch');
  });
});
