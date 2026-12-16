import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, test } from "vitest";
import { fetchTitle, isPublicAddress, ipv4First, titleIn } from "./link-title";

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
    "::7f00:1",
    "2002:7f00:1::1",
    "2001:db8::1",
    "not an address",
  ])("%s is private, loopback, link-local or not an address, so it's refused", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

test("a name's addresses, IPv4 first, each with its family", () => {
  expect(ipv4First(["2001:4860::1", "8.8.8.8", "2001:4860::2", "8.8.4.4"])).toEqual([
    { address: "8.8.8.8", family: 4 },
    { address: "8.8.4.4", family: 4 },
    { address: "2001:4860::1", family: 6 },
    { address: "2001:4860::2", family: 6 },
  ]);
});

describe("the title in a page", () => {
  const utf8 = (html: string) => Buffer.from(html, "utf8");
  test.each([
    ["<html><head><title>Eastwick Farm | Pitchup</title></head>", "Eastwick Farm | Pitchup"],
    ['<TITLE lang="en">\n  Fish &amp; Chips &#8211; Millbrook &lt;3 &#x2019;s\n</TITLE>', "Fish & Chips – Millbrook <3 ’s"],
    // Every named entity, not just a few (review 5, finding 13).
    ["<title>Pitchup &ndash; Caf&eacute; &rsquo;n&rsquo; sites</title>", "Pitchup – Café ’n’ sites"],
    // A code point that can't be one is dropped, not the whole title.
    ["<title>Eastwick &#99999999;Farm&#xD800;</title>", "Eastwick Farm"],
    ["<title></title>", ""],
    ["<title>cut off before it ends", ""],
    ["<p>no title</p>", ""],
  ])("%j", (html, title) => {
    expect(titleIn(utf8(html), undefined)).toBe(title);
  });

  test("a long title is cut to 200 characters", () => {
    expect(titleIn(utf8(`<title>${"a".repeat(500)}</title>`), undefined)).toHaveLength(200);
  });

  test("the character set from the header, or a meta tag, else UTF-8", () => {
    const latin1 = Buffer.from("<title>Caf\xe9 Millbrook</title>", "latin1");
    expect(titleIn(latin1, "text/html; charset=ISO-8859-1")).toBe("Café Millbrook");
    expect(titleIn(Buffer.concat([Buffer.from('<meta charset="windows-1252">'), latin1]), "text/html")).toBe("Café Millbrook");
    expect(titleIn(utf8("<title>Café</title>"), "text/html; charset=no-such-set")).toBe("Café");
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
    // "router.test" is private, but this machine answers it, so a missed check would reach the server.
    const resolve = async (host: string) =>
      ({ "site.test": ["127.0.0.1"], "router.test": ["::ffff:127.0.0.1"], "mixed.test": ["127.0.0.1", "10.0.0.1"], "dual.test": ["2001:db8::1", "127.0.0.3", "127.0.0.1"] })[host] ?? [];
    const publicAddress = (ip: string) => ["127.0.0.1", "127.0.0.3", "2001:db8::1"].includes(ip) || isPublicAddress(ip);
    return { url: `http://site.test:${port}`, port, options: { resolve, publicAddress, limits: { ms: 500 } } };
  }

  test("reads the title from the start of the page", async () => {
    const { url, options } = await site((_request, response) => response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<title>Eastwick Farm</title>"));
    expect(await fetchTitle(`${url}/camping`, options)).toBe("Eastwick Farm");
  });

  // A refusal is an answer, stored as "" so it's never asked again; only an unreachable site (undefined) is.
  test("a private address, typed or found by name, is never fetched", async () => {
    let asked = 0;
    const { port, options } = await site((_request, response) => (asked++, response.end("<title>Inside</title>")));
    expect(await fetchTitle(`http://127.0.0.1:${port}/`, { ...options, publicAddress: isPublicAddress })).toBe("");
    expect(await fetchTitle(`http://router.test:${port}/`, options)).toBe("");
    // Any private address among a name's addresses is enough to refuse it.
    expect(await fetchTitle(`http://mixed.test:${port}/`, options)).toBe("");
    expect(await fetchTitle(`http://[::1]:${port}/`, options)).toBe("");
    expect(asked).toBe(0);
  });

  test("only http and https", async () => {
    const { options } = await site((_request, response) => response.end());
    expect(await fetchTitle("ftp://site.test/", options)).toBe("");
    expect(await fetchTitle("file:///etc/passwd", options)).toBe("");
  });

  test("a redirect is followed only to a public address", async () => {
    let inside = 0;
    let loops = 0;
    const { url, port, options } = await site((request, response) => {
      if (request.url === "/moved") return response.writeHead(301, { location: "/here" }).end();
      if (request.url === "/inside") return response.writeHead(302, { location: `http://router.test:${port}/admin` }).end();
      if (request.url === "/loop") return (loops++, response.writeHead(302, { location: "/loop" }).end());
      if (request.url === "/admin") inside++;
      response.writeHead(200, { "content-type": "text/html" }).end("<title>Here</title>");
    });
    expect(await fetchTitle(`${url}/moved`, options)).toBe("Here");
    expect(await fetchTitle(`${url}/inside`, options)).toBe("");
    expect(inside).toBe(0);
    expect(await fetchTitle(`${url}/loop`, options)).toBe("");
    // The first ask and 3 redirects, then no more.
    expect(loops).toBe(4);
  });

  // IPv4 first (the sort) only saves time where IPv6 hangs, which this machine can't show: a live check.
  test("each address in turn: one that doesn't answer isn't the end", async () => {
    const { port, options } = await site((_request, response) => response.writeHead(200, { "content-type": "text/html" }).end("<title>Dual</title>"));
    expect(await fetchTitle(`http://dual.test:${port}/`, { ...options, limits: { ms: 2000 } })).toBe("Dual");
  });

  test("gives up at the time limit, and that can be tried again later", async () => {
    const { url, options } = await site(() => {
      // Never answers.
    });
    const started = Date.now();
    expect(await fetchTitle(url, options)).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1500);
  });

  test("the time limit covers looking the name up", async () => {
    const { port, options } = await site((_request, response) => response.end());
    const slow = () => new Promise<string[]>((found) => setTimeout(() => found(["127.0.0.1"]), 5000));
    const started = Date.now();
    expect(await fetchTitle(`http://site.test:${port}/`, { ...options, resolve: slow })).toBeUndefined();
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
    expect(await fetchTitle(url, options)).toBe("");
    expect(sent).toBeLessThan(4_000_000);
  });

  test.each([
    [503, undefined],
    [500, undefined],
    [404, ""],
    [403, ""],
  ])("a %i answer: a server error can pass, so it's asked again later (undefined); any other is final (\"\")", async (status, title) => {
    const { url, options } = await site((_request, response) => response.writeHead(status, { "content-type": "text/html" }).end("<title>Oops</title>"));
    expect(await fetchTitle(url, options)).toBe(title);
  });

  test("a page that isn't HTML has no title", async () => {
    const { url, options } = await site((_request, response) => response.writeHead(200, { "content-type": "application/pdf" }).end("<title>Not a page</title>"));
    expect(await fetchTitle(url, options)).toBe("");
  });
});
