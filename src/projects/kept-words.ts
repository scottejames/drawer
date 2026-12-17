import { localDateFrom, type Command, type Escape, type LineId, type LocalDate, type ProjectId } from "../domain";

/**
 * Words typed and not yet added or saved, kept on this phone, so leaving a page never asks and never loses them
 * (Scott, 16 Dec, review 7 #4): one for a page's add box, one for each line being changed.
 */
type Box = { circleId: Command["circleId"]; projectId: ProjectId; line?: LineId };

const keyFor = ({ circleId, projectId, line }: Box) => `drawer.typed.${circleId}.${projectId}.${line ?? "add"}`;

export function keptWords(box: Box): string | undefined {
  try {
    return localStorage.getItem(keyFor(box)) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * What a line's menu had besides its words, kept with them: the words it opened with, a day picked (so a past one is
 * still the date), and a tap on the label. So a reload, or a Save the server refused, finds the menu as it was.
 */
export interface KeptMenu {
  opened?: string;
  picked?: LocalDate;
  escape?: Escape;
}

const escapes: readonly (Escape | undefined)[] = ["plain", "tick", "date", "keepPlain"];

export function keptMenu(box: Box): KeptMenu {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(`${keyFor(box)}.menu`) ?? "{}");
    const { opened, picked, escape } = typeof kept === "object" && kept !== null ? (kept as Record<string, unknown>) : {};
    const tapped = escapes.find((each) => each === escape);
    return { ...(typeof opened === "string" && { opened }), ...(localDateFrom(picked) && { picked: localDateFrom(picked) }), ...(tapped && { escape: tapped }) };
  } catch {
    return {};
  }
}

/** Keeps these words, and for a line's menu what it had with them, or forgets both when there are none. A phone that won't store them only loses this. */
export function keepWords(box: Box, words: string | undefined, menu: KeptMenu = {}): void {
  try {
    if (words === undefined) localStorage.removeItem(keyFor(box));
    else localStorage.setItem(keyFor(box), words);
    if (words === undefined || Object.keys(menu).length === 0) localStorage.removeItem(`${keyFor(box)}.menu`);
    else localStorage.setItem(`${keyFor(box)}.menu`, JSON.stringify(menu));
  } catch {
    // Storage full or refused (a private window): the words are still in the box.
  }
}
