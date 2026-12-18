import type { Command, ProjectId } from "../domain";

/**
 * Words typed in a page's add box and not yet added, kept on this phone, so leaving a page never asks and never loses
 * them (Scott, 16 Dec, review 7 #4). Only the add box's: a line's menu keeps nothing on the phone (#95, Q4).
 */
type Box = { circleId: Command["circleId"]; projectId: ProjectId };

const keyFor = ({ circleId, projectId }: Box) => `drawer.typed.${circleId}.${projectId}.add`;

export function keptWords(box: Box): string | undefined {
  try {
    return localStorage.getItem(keyFor(box)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Keeps these words, or forgets them when there are none. A phone that won't store them only loses this. */
export function keepWords(box: Box, words: string | undefined): void {
  try {
    if (words === undefined) localStorage.removeItem(keyFor(box));
    else localStorage.setItem(keyFor(box), words);
  } catch {
    // Storage full or refused (a private window): the words are still in the box.
  }
}
