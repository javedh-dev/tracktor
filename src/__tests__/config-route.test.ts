import { expect, it, vi } from 'vitest';

const updateAppConfig = vi.hoisted(() => vi.fn(async () => []));
vi.mock('#server/services/configService', () => ({
  getAppConfigs: vi.fn(async () => [{ key: 'featurePucc' }]),
  updateAppConfig
}));
vi.mock('#server/config/logger', () => ({ default: { error: vi.fn() } }));
import { PUT } from '../routes/api/config/+server';

const put = (key: string) =>
  PUT({
    request: new Request('http://localhost', {
      method: 'PUT',
      body: JSON.stringify([{ key, value: 'x' }])
    })
  } as never);

it('writes settings and stored keys but creates no other key', async () => {
  expect((await put('customCss')).status).toBe(200);
  expect((await put('featurePucc')).status).toBe(200);
  await expect(put('attacker_injected_key')).rejects.toMatchObject({ status: 400 });
  expect(updateAppConfig).toHaveBeenCalledTimes(2);
});
