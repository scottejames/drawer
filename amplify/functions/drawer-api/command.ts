import {
  idFrom,
  inviteHashFrom,
  lineKinds,
  localDateFrom,
  moveLimit,
  pasteLimit,
  present,
  positionFrom,
  type ActivityId,
  type CircleId,
  type Command,
  type IdeaId,
  type LineId,
  type MovedLine,
  type PageCommand,
  type PastedLine,
  type PersonId,
  type ProjectId,
} from "../../../src/domain";

type Sent = Record<string, unknown>;

/**
 * The command in an `act` request, or undefined if it isn't one. Only the fields a command
 * has are copied, so nothing else the client sent reaches the domain core.
 */
export function commandFrom(sent: unknown): Command | undefined {
  const fields = typeof sent === "string" ? parsed(sent) : sent;
  if (typeof fields !== "object" || fields === null) return undefined;
  const { type, id, circleId, ideaId, text, activityId, email, tokenHash } = fields as Sent;
  const named = { id: idFrom<ActivityId>(id), circleId: idFrom<CircleId>(circleId) };
  if (named.id === undefined || named.circleId === undefined) return undefined;
  const envelope = { id: named.id, circleId: named.circleId };
  const idea = idFrom<IdeaId>(ideaId);
  switch (type) {
    case "captureIdea":
      return idea !== undefined && typeof text === "string" ? { type, ...envelope, ideaId: idea, text } : undefined;
    case "archiveIdea":
      return idea !== undefined ? { type, ...envelope, ideaId: idea } : undefined;
    case "takeBack": {
      const earlier = idFrom<ActivityId>(activityId);
      return earlier !== undefined ? { type, ...envelope, activityId: earlier } : undefined;
    }
    case "invite": {
      const hash = inviteHashFrom(tokenHash);
      return hash !== undefined && typeof email === "string" ? { type, ...envelope, email, tokenHash: hash } : undefined;
    }
    default:
      return pageCommandFrom(envelope, fields as Sent);
  }
}

/** A command on a Project's page. Every one names its Project, because a line is stored under it. */
function pageCommandFrom(envelope: { id: ActivityId; circleId: CircleId }, sent: Sent): PageCommand | undefined {
  const projectId = idFrom<ProjectId>(sent["projectId"]);
  if (projectId === undefined) return undefined;
  const page = { ...envelope, projectId };
  const lineId = idFrom<LineId>(sent["lineId"]);
  const ideaId = idFrom<IdeaId>(sent["ideaId"]);
  const title = sent["title"];
  // Optional, so left out is fine; anything else sent (null included) must read, or the command is refused.
  const lastChange = idFrom<ActivityId>(sent["lastChange"]);
  const seen = sent["lastChange"] === undefined || lastChange !== undefined;
  switch (sent["type"]) {
    case "renameProject":
      return typeof title === "string" && seen ? { type: "renameProject", ...page, title, ...(lastChange && { lastChange }) } : undefined;
    case "addLine": {
      const line = pastedLineFrom(sent);
      return line && { type: "addLine", ...page, ...line };
    }
    case "addLines": {
      const sentLines: unknown = sent["lines"];
      // Refused before any read: each line costs one.
      if (!Array.isArray(sentLines) || sentLines.length === 0 || sentLines.length > pasteLimit) return undefined;
      const lines = sentLines.map((each: unknown) => (typeof each === "object" && each !== null ? pastedLineFrom(each as Sent) : undefined));
      return lines.every((line) => line !== undefined) ? { type: "addLines", ...page, lines } : undefined;
    }
    case "moveLines": {
      const sentLines: unknown = sent["lines"];
      // Refused before any read, as a paste is.
      if (!Array.isArray(sentLines) || sentLines.length === 0 || sentLines.length > moveLimit) return undefined;
      const lines = sentLines.map((each: unknown) => (typeof each === "object" && each !== null ? movedLineFrom(each as Sent) : undefined));
      return lines.every((line) => line !== undefined) ? { type: "moveLines", ...page, lines } : undefined;
    }
    case "changeLine": {
      // The menu's one Save: never the kind.
      const fields = fieldsFrom(sent);
      return lineId && fields && seen ? { type: "changeLine", ...page, lineId, ...fields, ...(lastChange && { lastChange }) } : undefined;
    }
    case "tickLine":
    case "untickLine":
    case "dropLine":
    case "bringBackLine":
    case "chase":
    case "stopWaiting":
      return lineId ? { type: sent["type"], ...page, lineId } : undefined;
    case "makeProject":
      return ideaId ? { type: "makeProject", ...page, ideaId } : undefined;
    case "archiveProject":
    case "bringBackProject":
      return { type: sent["type"], ...page };
    default:
      return undefined;
  }
}

/**
 * A new line, alone or in a paste, as the preview showed it (`readLine`): its id, place, kind and list mark, and its
 * text and fields. `listItem` is true or left out, as the core stores it.
 */
function pastedLineFrom(sent: Sent): PastedLine | undefined {
  const lineId = idFrom<LineId>(sent["lineId"]);
  const position = positionFrom(sent["position"]);
  const kind = lineKinds.find((one) => one === sent["kind"]);
  const listItem = sent["listItem"];
  const fields = fieldsFrom(sent);
  if (!lineId || !position || kind === undefined || (listItem !== undefined && listItem !== true) || !fields) return undefined;
  return { lineId, position, kind, ...(listItem === true && { listItem: true as const }), ...fields };
}

/** One line of a move: its id, the key it has now and its new one. */
function movedLineFrom(sent: Sent): MovedLine | undefined {
  const lineId = idFrom<LineId>(sent["lineId"]);
  const from = positionFrom(sent["from"]);
  const to = positionFrom(sent["to"]);
  return lineId && from && to && { lineId, from, to };
}

/**
 * A line's text and the fields a kind may have: each left out or readable (null isn't). The core checks they fit the
 * kind (`lineWorks`), and that an address is one a line may link to.
 */
function fieldsFrom(sent: Sent) {
  const words = sent["words"];
  const fields = {
    todo: idFrom<PersonId>(sent["todo"]),
    date: localDateFrom(sent["date"]),
    waitOn: typeof sent["waitOn"] === "string" ? sent["waitOn"] : undefined,
    url: typeof sent["url"] === "string" ? sent["url"] : undefined,
  };
  const read = Object.entries(fields).every(([name, value]) => sent[name] === undefined || value !== undefined);
  return typeof words === "string" && read ? { words, ...present(fields) } : undefined;
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    // Unreadable JSON is refused like any other malformed command.
    return undefined;
  }
}
