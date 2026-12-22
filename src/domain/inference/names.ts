// The names in a line as it's typed: who a Tick is for, and who a line is waiting on. Read once, on Add.
import type { PersonId } from "../ids";
import type { Member } from "../records";
import { atEnd, isBlank, without } from "../words";

export type Named = Pick<Member, "personId" | "name" | "leftAt">;

/** The longest current Member's name that `text` starts with, whole ("Jo" isn't the start of "Joe"), in any case. */
function memberAtStart(text: string, members: readonly Named[]): Named | undefined {
  return members
    .filter((member) => member.leftAt === undefined && new RegExp(String.raw`^${escaped(member.name)}(?![\p{L}\p{N}_])`, "iu").test(text))
    .toSorted((a, b) => b.name.length - a.name.length)[0];
}

const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

/** An "@" that starts a word, so an email address holds none. */
const at = /(?<=^|\s)@/gu;

/**
 * Who a line is for: the first "@Name" of a current Member, and that name as typed. It comes out of the words whole at
 * the end; anywhere else only its "@" does ("Ask @Jo for the key" is "Ask Jo for the key", for Jo), so the words never
 * lose who to ask. Any "@word" that isn't a Member's name stays as typed, and `notRead` says so.
 */
export function forWhom(words: string, members: readonly Named[]): { todo?: PersonId; name?: string; words: string; notRead: string[] } {
  let found: { todo: PersonId; index: number; name: string } | undefined;
  const notRead: string[] = [];
  for (const { index } of words.matchAll(at)) {
    const member = memberAtStart(words.slice(index + 1), members);
    if (member === undefined) {
      const name = /^[\p{L}\p{N}_]+/u.exec(words.slice(index + 1))?.[0];
      if (name !== undefined) notRead.push(`${name} isn't a Member`);
    } else found ??= { todo: member.personId, index, name: words.slice(index + 1, index + 1 + member.name.length) };
  }
  if (found === undefined) return { words, notRead };
  const { todo, index, name } = found;
  const [before, after] = [words.slice(0, index), words.slice(index + 1 + name.length)];
  return { todo, name, words: atEnd(before, after) ? without(before, after) : before + name + after, notRead };
}

const waitingMarker = /^waiting\s+(?:on|for)\s+/iu;

/**
 * "waiting on Dan …" or "waiting for Dan …" at the start. The name is a current Member's, else "the" and the next
 * word, else the next word; punctuation right after it goes with it. The rest is the line's text, and the menu fixes a
 * name read short. None without a name.
 */
export function waitingOnIn(words: string, members: readonly Named[]): { waitOn: string; words: string } | undefined {
  const marker = waitingMarker.exec(words);
  if (marker === null) return undefined;
  const rest = words.slice(marker[0].length);
  const member = memberAtStart(rest, members);
  const waitOn = member ? rest.slice(0, member.name.length) : (/^(?:the\s+)?[^\s,;:.!?]+/iu.exec(rest)?.[0] ?? "");
  // No name: none typed, "the" alone, nothing visible, or a web address, which stays the line's link.
  if (isBlank(waitOn) || /^the$/iu.test(waitOn) || /^(?:the\s+)?https?:\/\//iu.test(rest)) return undefined;
  return { waitOn, words: rest.slice(waitOn.length).replace(/^[,;:.!?]+/u, "").trim() };
}
