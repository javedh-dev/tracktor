import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { sendWebhook } from '#server/services/notification-provider-http.helper';

const send = (url: string) => sendWebhook({ url, method: 'POST', authType: 'none' }, {});

it.each([
  'http://169.254.169.254/latest/meta-data',
  'http://[::ffff:169.254.169.254]/',
  'http://[fd00:ec2::254]/',
  'http://2852039166/'
])('refuses %s', async (url) => {
  expect(await send(url)).toEqual({
    success: false,
    error: 'This destination address is not allowed'
  });
});

it('still reaches local targets but does not follow their redirects', async () => {
  const paths: string[] = [];
  const server = createServer((request, response) => {
    paths.push(request.url!);
    response.writeHead(request.url === '/moved' ? 302 : 200, { Location: '/elsewhere' }).end();
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  expect(await send(`${base}/ok`)).toEqual({ success: true });
  expect(await send(`${base}/moved`)).toMatchObject({ success: false });
  expect(paths).toEqual(['/ok', '/moved']);
  server.close();
});
