import { dayLabel, linkedPart, linkName, type Line, type LocalDate } from "../domain";

/** What a row shows: the line's kind, text and fields, saved or (in the add box) about to be. */
export type Shown = Pick<Line, "kind" | "listItem" | "words" | "todo" | "date" | "waitOn" | "link">;

/**
 * A line's text as the row says it, in one string, for what can only take words (a tick box's name, Where's choice):
 * "Waiting on Dan about the quote", "Pay by · Tue 12 Jan".
 */
export function lineSays(line: Shown, today: LocalDate): string {
  const said = [linkName(line), line.date && dayLabel(line.date, today)].filter(Boolean).join(" · ");
  return line.kind === "waitingOn" ? `Waiting on ${line.waitOn} ${said}`.trimEnd() : said;
}

/**
 * The row's words, the same on the page and in the add box's preview (P19): a list item's bullet, "Waiting on Dan",
 * the text or its link, then a dated line's day ("Pay by · Tue 12 Jan"), and the small print under it. The preview's
 * link isn't one yet (`linked` false), so a tap there never leaves the typing.
 */
export function LineShown({ line, today, meta, linked = true }: { line: Shown; today: LocalDate; meta: readonly string[]; linked?: boolean }) {
  const name = linkName(line);
  return (
    <>
      {line.listItem && <span aria-hidden="true">• </span>}
      {line.kind === "waitingOn" && `Waiting on ${line.waitOn}${name && " "}`}
      {line.link ? <LinkTo url={line.link.url} name={name} linked={linked} /> : name}
      {line.date && (
        <>
          {name && " · "}
          <span className="day">{dayLabel(line.date, today)}</span>
        </>
      )}
      {meta.length > 0 && <span className="meta">{meta.join(" · ")}</span>}
    </>
  );
}

/** Only the name before a second address is the link; the rest stays words (ui test 4). */
export function LinkTo({ url, name, linked = true }: { url: string; name: string; linked?: boolean }) {
  const part = linkedPart(name);
  return (
    <>
      {linked ? (
        <a className="link-name" href={url} target="_blank" rel="noopener noreferrer">
          {part.linked}
        </a>
      ) : (
        <span className="link-name">{part.linked}</span>
      )}
      {part.rest && ` ${part.rest}`}
    </>
  );
}
