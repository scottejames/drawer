// A bare link's title, fetched by the server, up to 3 tries (Scott, 16 Dec, Q11; review 6). Plain code, no AI. The safety rules: public
// http and https only, never a private, loopback or link-local address (typed, found by name, or redirected to), at
// most 3 seconds in all (the name's lookup too), and only the start of the page.
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage, type RequestOptions } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import { decodeHTML } from "entities/decode";
import { urlWorks } from "../../../src/domain";

const titleLimits = { ms: 3000, bytes: 64 * 1024, redirects: 3, chars: 200 };

/**
 * Every range that isn't the public internet: private, loopback, link-local, shared, multicast and reserved IPv4;
 * IPv6 loopback, the IPv4-compatible and NAT64 forms, 6to4, documentation, unique-local, link-local and multicast.
 * BlockList checks an IPv4-mapped IPv6 address (::ffff:a.b.c.d) as its IPv4 address.
 */
const notPublic = new BlockList();
for (const [network, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) {
  notPublic.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [["::", 96], ["64:ff9b::", 96], ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) {
  notPublic.addSubnet(network, prefix, "ipv6");
}

/** Whether the server may connect to this IP address. */
export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  return family !== 0 && !notPublic.check(ip, family === 4 ? "ipv4" : "ipv6");
}

/** The character set a page says it's in, by its header or a meta tag; UTF-8 if it names none this can read. */
function decoderFor(page: Buffer, contentType: string | undefined): TextDecoder {
  const named = /charset=["']?([\w-]+)/iu.exec(contentType ?? "")?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/iu.exec(page.toString("latin1"))?.[1];
  try {
    return new TextDecoder(named ?? "utf-8");
  } catch {
    return new TextDecoder("utf-8");
  }
}

/** The page's `<title>`, its entities read and its spaces tidied, at most 200 characters; "" if it has none. */
export function titleIn(page: Buffer, contentType: string | undefined): string {
  const found = /<title[^>]*>([\s\S]*?)<\/title>/iu.exec(decoderFor(page, contentType).decode(page))?.[1] ?? "";
  // A code point that can't be one decodes as U+FFFD, and is dropped rather than shown.
  return decodeHTML(found).replaceAll("�", "").replace(/\s+/gu, " ").trim().slice(0, titleLimits.chars);
}

interface Fetching {
  /** Every address a name has. */
  resolve?: (host: string) => Promise<string[]>;
  publicAddress?: (ip: string) => boolean;
  limits?: Partial<typeof titleLimits>;
}

const everyAddress = (host: string) =>
  new Promise<string[]>((found, failed) => dnsLookup(host, { all: true }, (error, addresses) => (error ? failed(error) : found(addresses.map(({ address }) => address)))));

/** A name's addresses, IPv4 first: a Lambda may have no IPv6 way out (review 5, finding 6). */
export function ipv4First(addresses: string[]): LookupAddress[] {
  return addresses.map((address) => ({ address, family: isIP(address) })).sort((a, b) => a.family - b.family);
}

/** Why the site said nothing: refused here, or it answered with no title. Stored as "", and never asked again. */
class NoTitle extends Error {}

/**
 * The page's title; "" when there's none to have (refused, not HTML, no title in its start); undefined when the site
 * couldn't be reached in time, so it can be asked again later. Never throws.
 */
export async function fetchTitle(url: string, { resolve = everyAddress, publicAddress = isPublicAddress, limits }: Fetching = {}): Promise<string | undefined> {
  const { ms, bytes, redirects } = { ...titleLimits, ...limits };
  const signal = AbortSignal.timeout(ms);
  let next = url;
  try {
    for (let hop = 0; hop <= redirects; hop++) {
      const response = await get(next, signal, resolve, publicAddress);
      const status = response.statusCode ?? 0;
      const moved = status >= 300 && status < 400 ? response.headers.location : undefined;
      const type = response.headers["content-type"];
      if (status === 200 && /html/iu.test(type ?? "")) return titleIn(await startOf(response, bytes), type);
      response.destroy();
      // A server error may pass, so it's asked again later; any other answer is final.
      if (status >= 500) return undefined;
      if (moved === undefined) return "";
      next = new URL(moved, next).href;
    }
    return "";
  } catch (error) {
    return error instanceof NoTitle ? "" : undefined;
  }
}

/**
 * Asks for the page. The name is looked up by the request itself (`lookup`), with every address checked, IPv4 first;
 * the socket then connects to those addresses only, trying each in turn (Node's default, `autoSelectFamily`), so the name can't be looked up again to
 * somewhere else. Node skips `lookup` for an address typed as one, so that's checked first.
 */
function get(url: string, signal: AbortSignal, resolve: (host: string) => Promise<string[]>, publicAddress: (ip: string) => boolean): Promise<IncomingMessage> {
  if (!urlWorks(url)) return Promise.reject(new NoTitle());
  const { protocol, hostname } = new URL(url);
  const typed = hostname.replace(/^\[|\]$/gu, "");
  if (isIP(typed) !== 0 && !publicAddress(typed)) return Promise.reject(new NoTitle());
  const lookup: RequestOptions["lookup"] = (host, options, answer) => {
    resolve(host).then(
      (addresses) => {
        if (addresses.length === 0 || !addresses.every(publicAddress)) return answer(new NoTitle(), "", 4);
        const checked = ipv4First(addresses);
        const first = checked[0] as LookupAddress;
        return options.all ? answer(null, checked) : answer(null, first.address, first.family);
      },
      (error: Error) => answer(error, "", 4),
    );
  };
  const request = protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((answered, failed) => {
    request(url, { lookup, signal, headers: { accept: "text/html", "user-agent": "Drawer link title" } }, answered)
      .on("error", (error) => failed(error instanceof NoTitle || (error as { cause?: unknown }).cause instanceof NoTitle ? new NoTitle() : error))
      .end();
  });
}

/** At most `bytes` of the page, stopping early once its title has ended. */
async function startOf(response: IncomingMessage, bytes: number): Promise<Buffer> {
  const read: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    read.push(chunk as Buffer);
    size += (chunk as Buffer).length;
    if (size >= bytes || /<\/title>/iu.test((chunk as Buffer).toString("latin1"))) break;
  }
  response.destroy();
  return Buffer.concat(read).subarray(0, bytes);
}
