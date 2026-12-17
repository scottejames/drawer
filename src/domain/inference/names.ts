// The names in a line (ADR 0005, rows 6 and 8): who it's for, and who it's waiting on. Read once, as it's typed.
import { nameKey } from "../joining";
import type { PersonId } from "../ids";
import type { Member } from "../records";

export type Named = Pick<Member, "personId" | "name" | "leftAt">;

/**
 * Who the line is for: "@Jo" anywhere ("@" starting a word) or "Jo to" at the start, for a current Member, whole
 * names only ("@Jo" isn't Joe), in any case. With several, the first in the line; at one place, the longest name.
 */
export function todoIn(words: string, members: readonly Named[]): PersonId | undefined {
  const typed = words.normalize("NFC");
  const found = members
    .filter((member) => member.leftAt === undefined)
    .flatMap((member) => {
      const name = escaped(member.name);
      const at = new RegExp(String.raw`(?:^|\s)@${name}(?![\p{L}\p{N}_])|^${name}\s+to(?!\S)`, "iu").exec(typed);
      return at ? [{ personId: member.personId, at: at.index, length: member.name.length }] : [];
    });
  return found.toSorted((a, b) => a.at - b.at || b.length - a.length)[0]?.personId;
}

const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

const waitingMarker = /^waiting\s+(?:on|for)\s+/iu;
/** Where a name stops (old cue 1): a comma, or one of these words. */
const nameEnd = /,|\s(?:to|about|for|re|since|until)(?!\S)/iu;

/**
 * "waiting on Dan …" or "waiting for Dan …" at the start (old cue 1's rules, kept 16 Dec). The name stops at a comma,
 * to, about, for, re, since or until, and is at most 4 words, except "the …", kept whole. It counts only if it starts
 * with a capital, is a current Member's name, or starts with "the". `words` are what follow the marker, name first.
 */
export function waitingOnIn(words: string, members: readonly Named[]): { waitOn: string; words: string } | undefined {
  const marker = waitingMarker.exec(words);
  if (marker === null) return undefined;
  const rest = words.slice(marker[0].length);
  const upToEnd = rest.slice(0, nameEnd.exec(rest)?.index ?? rest.length).trim();
  const whole = /^the\s/iu.test(upToEnd);
  const waitOn = whole ? upToEnd : (/^\S+(?:\s+\S+){0,3}/u.exec(upToEnd)?.[0] ?? "");
  const member = members.some((each) => each.leftAt === undefined && nameKey(each.name) === nameKey(waitOn));
  return waitOn !== "" && (whole || member || /^\p{Lu}/u.test(waitOn)) ? { waitOn, words: rest } : undefined;
}
