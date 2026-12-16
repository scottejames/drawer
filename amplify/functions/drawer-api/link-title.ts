// A bare link's title, fetched once by the server (Scott, 16 Dec, Q11). Plain code, no AI. The safety rules: public
// http and https only, never a private, loopback or link-local address (typed, found by name, or redirected to), at
// most 3 seconds in all, and only the start of the page.
import { lookup } from "node:dns/promises";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import { urlWorks } from "../../../src/domain";

export const titleLimits = { ms: 3000, bytes: 64 * 1024, redirects: 3, chars: 200 };

/** Every range that isn't the public internet: private, loopback, link-local, shared, multicast, reserved, NAT64. */
const notPublic = new BlockList();
for (const [network, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) {
  notPublic.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) {
  notPublic.addSubnet(network, prefix, "ipv6");
}

/** Whether the server may connect to this IP address. An IPv4 address written inside IPv6 is checked as itself. */
export function isPublicAddress(ip: string): boolean {
  const inside = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/iu.exec(ip)?.[1];
  if (inside !== undefined) return isPublicAddress(inside);
  const family = isIP(ip);
  return family !== 0 && !notPublic.check(ip, family === 4 ? "ipv4" : "ipv6");
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** The page's `<title>`, its entities read and its spaces tidied, at most 200 characters; none if it's empty. */
export function titleIn(html: string): string | undefined {
  const found = /<title[^>]*>([\s\S]*?)<\/title>/iu.exec(html)?.[1];
  const title = found
    ?.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (whole, name: string) => {
      if (name.startsWith("#")) return String.fromCodePoint(Number.parseInt(name.slice(name[1] === "x" ? 2 : 1), name[1] === "x" ? 16 : 10));
      return entities[name.toLowerCase()] ?? whole;
    })
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, titleLimits.chars);
  return title === "" ? undefined : title;
}

interface Fetching {
  /** Every address a name has. */
  resolve?: (host: string) => Promise<string[]>;
  publicAddress?: (ip: string) => boolean;
  limits?: Partial<typeof titleLimits>;
}

const everyAddress = async (host: string) => (await lookup(host, { all: true })).map(({ address }) => address);

/** The page's title, or none: refused, too slow, not HTML, or no title in its start. Never throws. */
export async function fetchTitle(url: string, { resolve = everyAddress, publicAddress = isPublicAddress, limits }: Fetching = {}): Promise<string | undefined> {
  const { ms, bytes, redirects } = { ...titleLimits, ...limits };
  const signal = AbortSignal.timeout(ms);
  let next = url;
  try {
    for (let hop = 0; hop <= redirects; hop++) {
      const address = await addressOf(next, resolve, publicAddress);
      if (address === undefined) return undefined;
      const response = await get(next, address, signal);
      const moved = response.statusCode !== undefined && response.statusCode >= 300 && response.statusCode < 400 ? response.headers.location : undefined;
      if (moved !== undefined) {
        response.destroy();
        next = new URL(moved, next).href;
        continue;
      }
      const html = response.statusCode === 200 && /html/iu.test(response.headers["content-type"] ?? "");
      return html ? titleIn(await startOf(response, bytes)) : (response.destroy(), undefined);
    }
  } catch {
    // Unreachable, refused, too slow or malformed: the link keeps its site name.
  }
  return undefined;
}

/** The one address to connect to, only if the URL is http or https and every address its site has is public. */
async function addressOf(url: string, resolve: (host: string) => Promise<string[]>, publicAddress: (ip: string) => boolean): Promise<string | undefined> {
  if (!urlWorks(url)) return undefined;
  const host = new URL(url).hostname.replace(/^\[|\]$/gu, "");
  const addresses = isIP(host) === 0 ? await resolve(host) : [host];
  return addresses.length > 0 && addresses.every(publicAddress) ? addresses[0] : undefined;
}

/** Connects to the address already checked, so the name can't be looked up again to somewhere else. */
function get(url: string, address: string, signal: AbortSignal): Promise<IncomingMessage> {
  const { protocol, hostname, port, pathname, search, host } = new URL(url);
  const request = protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((answered, failed) => {
    request(
      // The certificate is checked against the site's name, not the address.
      { host: address, port, path: `${pathname}${search}`, headers: { host, accept: "text/html", "user-agent": "Drawer link title" }, ...(isIP(hostname) === 0 && { servername: hostname }), signal },
      answered,
    )
      .on("error", failed)
      .end();
  });
}

/** At most `bytes` of the page, stopping early once its title has ended. */
async function startOf(response: IncomingMessage, bytes: number): Promise<string> {
  const read: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    read.push(chunk as Buffer);
    size += (chunk as Buffer).length;
    if (size >= bytes || /<\/title>/iu.test((chunk as Buffer).toString("latin1"))) break;
  }
  response.destroy();
  return Buffer.concat(read).subarray(0, bytes).toString("utf8");
}
