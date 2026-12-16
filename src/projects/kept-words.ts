import type { Command, LineId, ProjectId } from "../domain";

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

/** Keeps these words, or forgets them when there are none. A phone that won't store them only loses this. */
export function keepWords(box: Box, words: string | undefined): void {
  try {
    if (words === undefined) localStorage.removeItem(keyFor(box));
    else localStorage.setItem(keyFor(box), words);
  } catch {
    // Storage full or refused (a private window): the words are still in the box.
  }
}
