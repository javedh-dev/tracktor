import { unlink, writeFile } from 'fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { insertUpload } = vi.hoisted(() => ({
  insertUpload: vi.fn().mockResolvedValue(undefined)
}));
vi.mock('fs/promises', () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
  unlink: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('#server/services/access', () => ({
  requestAccess: () => ({ id: 'system', role: 'admin', isActive: true })
}));
vi.mock('#server/db', () => ({
  db: { insert: () => ({ values: insertUpload }) }
}));
vi.mock('#server/config/logger', () => ({ default: { error: vi.fn() } }));

import { POST } from '../routes/api/files/+server';

describe('POST /api/files', () => {
  beforeEach(() => vi.clearAllMocks());

  function upload() {
    const body = new FormData();
    body.append('file', new File(['x'], 'car.png', { type: 'image/png' }));
    return POST({
      request: new Request('http://localhost/api/files', { method: 'POST', body })
    } as Parameters<typeof POST>[0]);
  }

  it('returns the filename where uploadFile() reads it (res.data.filename)', async () => {
    const response = await upload();
    const payload = await response.json();
    expect(payload.data.filename).toMatch(/car\.png$/);
  });

  it('removes the file if the upload record cannot be saved', async () => {
    insertUpload.mockRejectedValueOnce(new Error('Database insert failed'));

    await expect(upload()).rejects.toMatchObject({ status: 500 });
    expect(unlink).toHaveBeenCalledExactlyOnceWith(vi.mocked(writeFile).mock.calls[0][0]);
  });

  it('leaves existing files alone if exclusive creation fails', async () => {
    vi.mocked(writeFile).mockRejectedValueOnce(
      Object.assign(new Error('File exists'), { code: 'EEXIST' })
    );

    await expect(upload()).rejects.toMatchObject({ status: 500 });
    expect(insertUpload).not.toHaveBeenCalled();
    expect(unlink).not.toHaveBeenCalled();
  });
});
