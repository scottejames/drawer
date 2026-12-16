// A web address on a line (Scott, 16 Dec, Q9 to Q13): read once, as the line is typed, and stored as a field, apart
// from the line's kind (P19). Plain code.
import type { Line } from "./records";

/** A line's link: its address and, for a line that's only a link, the page's title, fetched by the server (up to 3 tries). */
export interface Link {
  url: string;
  /** Set once by the server; "" when it found none, so it's never fetched again. */
  title?: string;
  /** The server's tries that couldn't reach the site; after the third, the title is "" (review 6). */
  tries?: number;
}

/** Longer than any address a person would type or paste, and short enough to store. */
const longestUrl = 2000;
const address = /https?:\/\/[^\s<>"]+/iu;
/** Punctuation that ends a sentence, rather than the address: one set, so the rules below can't drift (slop 4). */
const ending = "[.,;:!?'’”]";
const trailing = new RegExp(`${ending}$`, "u");
const onlyEnding = new RegExp(`^${ending}+$`, "u");
/** Words after the address that join the words before it with no space: an ending, then a space, or a closing bracket. */
const joins = new RegExp(`^(?:${ending}(?:\\s|$)|[)\\]}])`, "u");
/**
 * Marks that wrap an address, left round nothing once it's taken out: brackets, quotes and a pasted email's <…>
 * (ui test 4, re-checks 5 and 7). Not a single quote, which can't be told from an apostrophe ("Kit's").
 */
const wraps: Record<string, string> = { "(": ")", "[": "]", "<": ">", '"': '"', "“": "”" };
const closes: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

/** http or https, a site (a name or an IP address, with no user name before it), an optional port, then the rest. */
const shape = /^https?:\/\/([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*|\[[\da-f:.]+\])(?::(\d{1,5}))?(?:[/?#]\S*)?$/iu;

/** Whether this is an address a line may link to: http or https only, with a site, and a port that is one. */
export function urlWorks(url: string): boolean {
  const port = shape.exec(url)?.[2];
  return url.length <= longestUrl && shape.test(url) && (port === undefined || Number(port) <= 65535);
}

/** The address without what ends the sentence round it: a full stop, or a bracket it doesn't open itself. */
function withoutTrailing(found: string): string {
  let url = found;
  for (;;) {
    const last = url.at(-1) ?? "";
    const opens = closes[last];
    const count = (mark: string) => url.split(mark).length - 1;
    const unopened = opens !== undefined && count(opens) < count(last);
    if (!trailing.test(last) && !unopened) return url;
    url = url.slice(0, -1);
  }
}

/** The first web address in the words, and the words without it; the other words are its name. Only one per line. */
export function linkIn(words: string): { words: string; url?: string } {
  const found = address.exec(words);
  if (found === null) return { words };
  const url = withoutTrailing(found[0]);
  if (!urlWorks(url)) return { words };
  let before = words.slice(0, found.index);
  let after = words.slice(found.index + url.length);
  // Brackets or quotes left empty go, and so does punctuation that only ended the address (ui test 4). A Markdown link,
  // "[Docs](https://…)", leaves its words.
  const opened = before.at(-1) ?? "";
  if (wraps[opened] !== undefined && after.startsWith(wraps[opened])) {
    [before, after] = [before.slice(0, -1), after.slice(1)];
    if (opened === "(") before = before.replace(/\[([^\]]*)\]$/u, "$1");
  }
  [before, after] = [before.trimEnd(), after.trimStart()];
  if (onlyEnding.test(after)) after = "";
  const joined = before === "" || after === "" || joins.test(after) ? `${before}${after}` : `${before} ${after}`;
  return { words: joined, url };
}

/** The site an address is on, as a name: "pitchup.com". */
export function siteName(url: string): string {
  const site = shape.exec(url)?.[1];
  return site === undefined ? url : site.toLowerCase().replace(/^www\./u, "");
}

/** What a link shows: the words typed with it, or the page's title, or the site name. */
export function linkName(line: Pick<Line, "words" | "link">): string {
  return line.link === undefined ? line.words : line.words || line.link.title || siteName(line.link.url);
}

/** A link's name split where another address starts: only the words before it are the link, the rest plain. */
export function linkedPart(name: string): { linked: string; rest: string } {
  const at = name.search(/https?:\/\//iu);
  return at <= 0 ? { linked: name, rest: "" } : { linked: name.slice(0, at).trimEnd(), rest: name.slice(at) };
}

/** Whether the server should fetch this line's title: a bare link (no name typed) whose title was never fetched. */
export function needsTitle(line: Pick<Line, "words" | "link">): boolean {
  return line.link !== undefined && line.words === "" && line.link.title === undefined;
}
