import { describe, expect, it, vi } from 'vitest';

const originalBytes = new Uint8Array([0x00, 0x01, 0x02]);

vi.mock('fs/promises', () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn(async () => originalBytes)
}));

import { POST } from '../routes/api/files/+server';
import { GET } from '../routes/api/files/[filename]/+server';

describe('POST /api/files', () => {
  it('returns the filename where uploadFile() reads it (res.data.filename)', async () => {
    const body = new FormData();
    body.append('file', new File(['x'], 'car.png', { type: 'image/png' }));

    const response = await POST({
      request: new Request('http://localhost/api/files', { method: 'POST', body })
    } as Parameters<typeof POST>[0]);

    const payload = await response.json();
    expect(payload.data.filename).toMatch(/car\.png$/);
  });
});

describe('GET /api/files/[filename]', () => {
  it.each([
    ['photo.HEIC', 'image/heic'],
    ['photo.heif', 'image/heif']
  ])('serves %s as an original attachment', async (filename, contentType) => {
    const response = await GET({
      params: { filename },
      url: new URL(`http://localhost/api/files/${filename}`)
    } as Parameters<typeof GET>[0]);

    expect(response.headers.get('Content-Type')).toBe(contentType);
    expect(response.headers.get('Content-Disposition')).toBe(`attachment; filename="${filename}"`);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(originalBytes);
  });
});
