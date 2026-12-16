import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, test } from "vitest";
import { fetchTitle, isPublicAddress, titleIn } from "./link-title";

// The server fetches a bare link's title once (Scott, 16 Dec, Q11): public http and https only, at most 3 s, the
// start of the page only, never to a private address, even by a redirect. Plain code.
describe("which addresses the server may fetch from", () => {
  test.each(["8.8.8.8", "151.101.1.69", "2606:4700::6810:84e5", "::ffff:8.8.8.8"])("%s is public", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  test.each([
    "10.0.0.1",
    "172.16.5.4",
    "172.31.255.255",
    "192.168.1.1",
    "127.0.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::a00:1",
    "not an address",
  ])("%s is private, loopback, link-local or not an address, so it's refused", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe("the title in a page", () => {
  test.each([
    ["<html><head><title>Eastwick Farm | Pitchup</title></head>", "Eastwick Farm | Pitchup"],
    ['<TITLE lang="en">\n  Fish &amp; Chips &#8211; Millbrook &lt;3 &#x2019;s\n</TITLE>', "Fish & Chips – Millbrook <3 ’s"],
    ["<title></title>", undefined],
    ["<title>cut off before it ends", undefined],
    ["<p>no title</p>", undefined],
  ])("%j", (html, title) => {
    expect(titleIn(html)).toBe(title);
  });

  test("a long title is cut to 200 characters", () => {
    expect(titleIn(`<title>${"a".repeat(500)}</title>`)).toHaveLength(200);
  });
});

describe("fetching it", () => {
  let server: Server | undefined;
  afterEach(() => server?.close());

  /** A web server on this machine, which the test calls public, at "site.test"; "router.test" is a private one. */
  async function site(answer: Parameters<typeof createServer>[1]) {
    server = createServer(answer);
    await new Promise<void>((listening) => server?.listen(0, "127.0.0.1", listening));
    const { port } = server.address() as AddressInfo;
    const resolve = async (host: string) => ({ "site.test": ["127.0.0.1"], "router.test": ["192.168.1.1"], "mixed.test": ["127.0.0.1", "10.0.0.1"] })[host] ?? [];
    const publicAddress = (ip: string) => ip === "127.0.0.1" || isPublicAddress(ip);
    return { url: `http://site.test:${port}`, port, options: { resolve, publicAddress, limits: { ms: 500 } } };
  }

  test("reads the title from the start of the page", async () => {
    const { url, options } = await site((_request, response) => response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<title>Eastwick Farm</title>"));
    expect(await fetchTitle(`${url}/camping`, options)).toBe("Eastwick Farm");
  });

  test("a private address, typed or found by name, is never fetched", async () => {
    let asked = 0;
    const { port, options } = await site((_request, response) => (asked++, response.end("<title>Inside</title>")));
    expect(await fetchTitle(`http://127.0.0.1:${port}/`, { ...options, publicAddress: isPublicAddress })).toBeUndefined();
    expect(await fetchTitle(`http://router.test:${port}/`, options)).toBeUndefined();
    // Any private address among a name's addresses is enough to refuse it.
    expect(await fetchTitle(`http://mixed.test:${port}/`, options)).toBeUndefined();
    expect(await fetchTitle(`http://[::1]:${port}/`, options)).toBeUndefined();
    expect(asked).toBe(0);
  });

  test("only http and https", async () => {
    const { options } = await site((_request, response) => response.end());
    expect(await fetchTitle("ftp://site.test/", options)).toBeUndefined();
    expect(await fetchTitle("file:///etc/passwd", options)).toBeUndefined();
  });

  test("a redirect is followed only to a public address", async () => {
    const { url, port, options } = await site((request, response) => {
      if (request.url === "/moved") return response.writeHead(301, { location: "/here" }).end();
      if (request.url === "/inside") return response.writeHead(302, { location: `http://router.test:${port}/admin` }).end();
      if (request.url === "/loop") return response.writeHead(302, { location: "/loop" }).end();
      response.writeHead(200, { "content-type": "text/html" }).end("<title>Here</title>");
    });
    expect(await fetchTitle(`${url}/moved`, options)).toBe("Here");
    expect(await fetchTitle(`${url}/inside`, options)).toBeUndefined();
    expect(await fetchTitle(`${url}/loop`, options)).toBeUndefined();
  });

  test("gives up at the time limit", async () => {
    const { url, options } = await site(() => {
      // Never answers.
    });
    const started = Date.now();
    expect(await fetchTitle(url, options)).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1500);
  });

  test("reads only the start of the page: a title past the size cap isn't read, and the rest isn't fetched", async () => {
    let sent = 0;
    const { url, options } = await site((_request, response) => {
      response.writeHead(200, { "content-type": "text/html" });
      const more = () => {
        while (sent < 4_000_000 && response.write("x".repeat(16_384))) sent += 16_384;
        if (sent < 4_000_000) response.once("drain", more);
        else response.end("<title>Too far</title>");
      };
      more();
    });
    expect(await fetchTitle(url, options)).toBeUndefined();
    expect(sent).toBeLessThan(4_000_000);
  });

  test("a page that isn't HTML has no title", async () => {
    const { url, options } = await site((_request, response) => response.writeHead(200, { "content-type": "application/pdf" }).end("<title>Not a page</title>"));
    expect(await fetchTitle(url, options)).toBeUndefined();
  });
});
