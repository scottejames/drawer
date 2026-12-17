import {
  idFrom,
  inviteHashFrom,
  lineKinds,
  localDateFrom,
  pasteLimit,
  present,
  positionFrom,
  type ActivityId,
  type CircleId,
  type HideTillTomorrow,
  type Command,
  type IdeaId,
  type LineId,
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
function pageCommandFrom(envelope: { id: ActivityId; circleId: CircleId }, sent: Sent): PageCommand | HideTillTomorrow | undefined {
  const projectId = idFrom<ProjectId>(sent["projectId"]);
  if (projectId === undefined) return undefined;
  const page = { ...envelope, projectId };
  const lineId = idFrom<LineId>(sent["lineId"]);
  const ideaId = idFrom<IdeaId>(sent["ideaId"]);
  const title = sent["title"];
  const shown = shownFrom(sent);
  // Optional, so left out is fine; anything else sent (null included) must read, or the command is refused.
  const lastChange = idFrom<ActivityId>(sent["lastChange"]);
  const seen = sent["lastChange"] === undefined || lastChange !== undefined;
  const untick = sent["untick"] === undefined || sent["untick"] === true;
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
    case "changeLine":
      return lineId && shown && seen && untick
        ? { type: "changeLine", ...page, lineId, ...shown, ...(lastChange && { lastChange }), ...(sent["untick"] === true ? { untick: true as const } : {}) }
        : undefined;
    case "changeDate": {
      const from = localDateFrom(sent["from"]);
      const date = localDateFrom(sent["date"]);
      const dateText = sent["dateText"];
      return lineId && from && date && typeof dateText === "string" ? { type: "changeDate", ...page, lineId, from, date, dateText } : undefined;
    }
    case "tickLine":
    case "untickLine":
    case "dropLine":
    case "bringBackLine":
    case "chase":
    case "stopWaiting":
    case "hideTillTomorrow":
    case "undoHide":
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

/** A new line, alone or in a paste: its id, place, words and kind as the label showed, and its link. */
function pastedLineFrom(sent: Sent): PastedLine | undefined {
  const lineId = idFrom<LineId>(sent["lineId"]);
  const position = positionFrom(sent["position"]);
  const shown = shownFrom(sent);
  // Optional; the core checks it's an address a line may link to.
  const url = sent["url"];
  const link = url === undefined || typeof url === "string";
  return lineId && shown && position && link ? { lineId, ...shown, position, ...(typeof url === "string" && { url }) } : undefined;
}

/**
 * The words, kind and fields the label showed. `listItem` is true or left out, as the core stores it; each field is
 * left out or reads (null doesn't). The core checks they fit the kind (`fieldsFit`).
 */
function shownFrom(sent: Sent) {
  const words = sent["words"];
  const kind = lineKinds.find((one) => one === sent["kind"]);
  const listItem = sent["listItem"];
  const fields = {
    todo: idFrom<PersonId>(sent["todo"]),
    date: localDateFrom(sent["date"]),
    dateText: typeof sent["dateText"] === "string" ? sent["dateText"] : undefined,
    waitOn: typeof sent["waitOn"] === "string" ? sent["waitOn"] : undefined,
  };
  const read = Object.entries(fields).every(([name, value]) => sent[name] === undefined || value !== undefined);
  if (typeof words !== "string" || kind === undefined || (listItem !== undefined && listItem !== true) || !read) return undefined;
  return present({ words, kind, listItem: listItem === true ? (true as const) : undefined, ...fields });
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    // Unreadable JSON is refused like any other malformed command.
    return undefined;
  }
}
