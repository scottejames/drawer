import { describe, expect, test } from "vitest";
import { linkedPart, linkIn, linkName, needsTitle, siteName, urlWorks } from "./links";

// Scott, 16 Dec (Q9 to Q13): a web address on a line is its link; the rest of the words are its name.
describe("the link on a line", () => {
  test.each([
    ["Book the campsite https://pitchup.com/sites/123", "Book the campsite", "https://pitchup.com/sites/123"],
    ["https://pitchup.com/sites/123 for the campsite", "for the campsite", "https://pitchup.com/sites/123"],
    ["See https://pitchup.com/x, it's cheapest", "See, it's cheapest", "https://pitchup.com/x"],
    // The words as typed, the address taken out and the spaces tidied; empty brackets and the full stop it ended
    // go too (ui test 4, #6).
    ["Campsite (https://pitchup.com/x).", "Campsite", "https://pitchup.com/x"],
    ["Link: https://example.com — done", "Link: — done", "https://example.com"],
    ["See https://pitchup.com/x.", "See", "https://pitchup.com/x"],
    ["Book (https://pitchup.com/x) today", "Book today", "https://pitchup.com/x"],
    // Quotes and Markdown's brackets left round nothing go too (ui re-check 5, #3).
    ['See "https://pitchup.com/x" for prices', "See for prices", "https://pitchup.com/x"],
    ["See “https://pitchup.com/x”", "See", "https://pitchup.com/x"],
    ["[Docs](https://example.com/docs)", "Docs", "https://example.com/docs"],
    ["Read [the docs](https://example.com/docs) first", "Read the docs first", "https://example.com/docs"],
    // A pasted email's <…> and a bare [https://…] go too (review 7, #8); a quote that opens words after it stays.
    ["Docs <https://x.example.com/a>", "Docs", "https://x.example.com/a"],
    ["[https://x.example.com/a]", "", "https://x.example.com/a"],
    ["Read https://x.example.com/a 'Gate' first", "Read 'Gate' first", "https://x.example.com/a"],
    // Curly quotes end a sentence as straight ones do (slop 4, #3).
    ["See “https://x.example.com/a”.", "See", "https://x.example.com/a"],
    ["https://pitchup.com/sites/123", "", "https://pitchup.com/sites/123"],
    ["HTTP://Pitchup.com", "", "HTTP://Pitchup.com"],
  ])("%j: the name is the other words, the address a field", (typed, words, url) => {
    expect(linkIn(typed)).toEqual({ words, url });
  });

  test.each([
    ["Wiki https://en.example.org/wiki/Gate_(fence)", "https://en.example.org/wiki/Gate_(fence)", "Wiki"],
    ["(see https://a.example.com/x_(y))", "https://a.example.com/x_(y)", "(see)"],
    ["Map https://a.example.com/[1]", "https://a.example.com/[1]", "Map"],
  ])("%j: an address keeps its balanced brackets", (typed, url, words) => {
    expect(linkIn(typed)).toEqual({ words, url });
  });

  test.each([
    ["Compare and https://b.example.com", "Compare and", "https://b.example.com"],
    ["Campsite", "Campsite", ""],
    ["https://b.example.com", "https://b.example.com", ""],
  ])("%j: only the words before another address are the link", (name, linked, rest) => {
    expect(linkedPart(name)).toEqual({ linked, rest });
  });

  test("only the first address is the link; the others stay as typed", () => {
    expect(linkIn("Compare https://a.example.com and https://b.example.com")).toEqual({ words: "Compare and https://b.example.com", url: "https://a.example.com" });
  });

  test.each(["https://pitchup.com:70000/x", "Book the campsite", "pitchup.com", "https://jo@pitchup.com/x", "https://pitchup..com", "ftp://files.example.com/a", "mailto:jo@example.com", "javascript:alert(1)", "https://"])("%j has no link", (typed) => {
    expect(linkIn(typed)).toEqual({ words: typed });
  });

  test("an address that's too long to be one isn't a link", () => {
    const long = `https://example.com/${"a".repeat(2000)}`;
    expect(linkIn(long)).toEqual({ words: long });
    expect(urlWorks(long)).toBe(false);
  });
});

describe("the name a link shows", () => {
  const url = "https://www.pitchup.com/sites/123";
  test("the words typed with it, then the page's title, then the site name", () => {
    expect(linkName({ words: "Book the campsite", link: { url, title: "Pitchup: Eastwick Farm" } })).toBe("Book the campsite");
    expect(linkName({ words: "", link: { url, title: "Pitchup: Eastwick Farm" } })).toBe("Pitchup: Eastwick Farm");
    expect(linkName({ words: "", link: { url } })).toBe("pitchup.com");
    // Fetched and no title found: stored as "", so it's never fetched again.
    expect(linkName({ words: "", link: { url, title: "" } })).toBe("pitchup.com");
  });

  test.each([
    ["https://www.pitchup.com/a", "pitchup.com"],
    ["http://shop.example.com:8080/x", "shop.example.com"],
  ])("the site name of %s is %s", (address, name) => {
    expect(siteName(address)).toBe(name);
  });
});

describe("whether the server fetches a link's title", () => {
  const url = "https://pitchup.com/x";
  test("only for a bare link, once: never over a name someone typed, and never again", () => {
    expect(needsTitle({ words: "", link: { url } })).toBe(true);
    expect(needsTitle({ words: "Campsite", link: { url } })).toBe(false);
    expect(needsTitle({ words: "", link: { url, title: "Pitchup" } })).toBe(false);
    expect(needsTitle({ words: "", link: { url, title: "" } })).toBe(false);
    expect(needsTitle({ words: "" })).toBe(false);
  });
});
