// The line's menu has one Save (#25, #26, 17 Dec): the date picker writes into the words, so the box and its label
// always show what Save will do (Q14), and Save sends whatever changed, through the commands the server already checks.
import { datesIn, dateTextFor, type LocalDate } from "./dates";
import type { Inferred } from "./inference/infer";
import type { Line } from "./records";

/**
 * A date picked in the menu, written into the words in the box in place of the one date they have, whether or not the
 * label can use it (a wrong weekday, a past day), in its style; with none, or more than one, after the words, in the
 * style the line's date was typed (`typedAs`). None for a day the words can't say, so the box is left as it is.
 */
export function withDatePicked(text: string, typedAs: string, date: LocalDate, today: LocalDate): string | undefined {
  const found = datesIn(text);
  const [only] = found;
  if (only === undefined || found.length > 1) {
    const typed = dateTextFor(typedAs, date, today);
    return typed && `${text.trimEnd()} ${typed}`;
  }
  const typed = dateTextFor(only.text, date, today);
  return typed && text.slice(0, only.at) + typed + text.slice(only.at + only.text.length);
}

export type MenuSave = { send: "nothing" } | { send: "changeLine" } | { send: "changeDate"; from: LocalDate; date: LocalDate; dateText: string };

/**
 * What Save sends, against the line as the menu opened it. Nothing, if it reads as it did. Change date, if only the
 * date differs (picked, or typed in its place): its `from` keeps a date someone changed meanwhile, and it still lands on
 * words someone else fixed. Anything else is one change of the line, words, kind and date together, refused if anyone
 * has changed the line since (`lastChange`).
 */
export function menuSave(opened: Line, shown: Inferred): MenuSave {
  const sameKind = shown.kind === opened.kind && shown.listItem === opened.listItem;
  if (sameKind && shown.words === opened.words && shown.date === opened.date) return { send: "nothing" };
  const { date: from, dateText: wasTyped } = opened;
  const { date, dateText } = shown;
  const sameFields = sameKind && shown.todo === opened.todo && shown.waitOn === opened.waitOn;
  if (!sameFields || from === undefined || wasTyped === undefined || date === undefined || dateText === undefined || date === from) return { send: "changeLine" };
  const at = datesIn(opened.words).find((each) => each.text === wasTyped)?.at;
  const onlyTheDate = at !== undefined && opened.words.slice(0, at) + dateText + opened.words.slice(at + wasTyped.length) === shown.words;
  return onlyTheDate ? { send: "changeDate", from, date, dateText } : { send: "changeLine" };
}
