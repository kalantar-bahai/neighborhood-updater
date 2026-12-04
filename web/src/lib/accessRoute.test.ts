import { describe, test, expect, vi, beforeEach } from 'vitest';
import { ClusterNotebookCodedError } from './clusterNotebook';
import * as cn from './clusterNotebook';
import { removeAccessReply } from './accessRoute';

vi.mock('./clusterNotebook', async (orig) => ({ ...(await orig<typeof import('./clusterNotebook')>()), removeAccess: vi.fn() }));
const removeAccess = vi.mocked(cn.removeAccess);

describe('removeAccessReply', () => {
  beforeEach(() => { removeAccess.mockReset(); });

  test('passes the result through', async () => {
    removeAccess.mockResolvedValue(true);
    expect(await removeAccessReply('i1', true)).toEqual({ removed: true });
    expect(removeAccess).toHaveBeenCalledWith('i1', true);
    removeAccess.mockResolvedValue(false);
    expect(await removeAccessReply('i1', false)).toEqual({ removed: false });
  });

  test('LOGIN_NOT_DELETED: access is removed, with a warning to delete the login by hand', async () => {
    removeAccess.mockRejectedValue(new ClusterNotebookCodedError('m', 'LOGIN_NOT_DELETED', 'u'));
    expect(await removeAccessReply('i1', false))
      .toEqual({ removed: true, warning: 'Access removed; delete the login in the Clerk dashboard.' });
  });

  test('any other error is thrown', async () => {
    const err = new ClusterNotebookCodedError('m', 'SELF_LOCKOUT', 'u');
    removeAccess.mockRejectedValue(err);
    await expect(removeAccessReply('i1', false)).rejects.toBe(err);
  });
});
