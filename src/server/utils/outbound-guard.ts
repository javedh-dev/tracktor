import { lookup } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';

// Cloud metadata and link-local only: LAN, Docker and localhost targets are legitimate here.
const blocked = new BlockList();
blocked.addSubnet('169.254.0.0', 16, 'ipv4');
blocked.addAddress('100.100.100.200', 'ipv4'); // Alibaba Cloud metadata
blocked.addSubnet('fe80::', 10, 'ipv6');
blocked.addAddress('fd00:ec2::254', 'ipv6'); // AWS metadata

const blockedError = () => new Error('This destination address is not allowed');

const isBlocked = (address: string) =>
  isIP(address) !== 0 && blocked.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4');

/** DNS lookup that refuses blocked results, so the address checked is the address connected to. */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '');
    if (addresses.some(({ address }) => isBlocked(address))) return callback(blockedError(), '');
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** IP literals never reach a lookup function, so check them up front. */
export function assertAllowedHost(host: string): void {
  if (isBlocked(host.replace(/^\[|\]$/g, ''))) throw blockedError();
}
