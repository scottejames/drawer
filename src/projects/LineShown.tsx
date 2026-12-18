import { dayLabel, linkName, type Line, type Link, type LocalDate } from "../domain";

/** What a row shows of a line, saved or (in the add box) about to be: its kind, text and fields, its link apart. */
export type Row = Pick<Line, "kind" | "listItem" | "words" | "todo" | "date" | "waitOn">;

/**
 * A line's text as the row says it, in one string, for what can only take words (a tick box's name, Where's choice):
 * "Waiting on Dan about the quote", "Pay by · Tue 12 Jan".
 */
export function lineSays(line: Row & Pick<Line, "link">, today: LocalDate): string {
  const said = [linkName(line), line.date && dayLabel(line.date, today)].filter(Boolean).join(" · ");
  return line.kind === "waitingOn" ? `Waiting on ${line.waitOn} ${said}`.trimEnd() : said;
}

/**
 * The row's words, the same on the page and in the add box's preview (P19): a list item's bullet, "Waiting on Dan",
 * the text or its link, then a dated line's day ("Pay by · Tue 12 Jan"), and the small print under it. The preview's
 * link isn't one yet (`linked` false), so a tap there never leaves the typing.
 */
export function LineShown({ line, link, today, meta, linked = true }: { line: Row; link: Link | undefined; today: LocalDate; meta: readonly string[]; linked?: boolean }) {
  const name = linkName({ words: line.words, link });
  return (
    <>
      {line.listItem && <span aria-hidden="true">• </span>}
      {line.kind === "waitingOn" && `Waiting on ${line.waitOn}${name && " "}`}
      {link ? <LinkTo url={link.url} name={name} linked={linked} /> : name}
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

/** A link's name, as it is, opening its page in a new tab. */
export function LinkTo({ url, name, linked = true }: { url: string; name: string; linked?: boolean }) {
  return linked ? (
    <a className="link-name" href={url} target="_blank" rel="noopener noreferrer">
      {name}
    </a>
  ) : (
    <span className="link-name">{name}</span>
  );
}
