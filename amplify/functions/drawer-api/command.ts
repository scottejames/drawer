import { idFrom, inviteHashFrom, type ActivityId, type CircleId, type Command, type IdeaId } from "../../../src/domain";

/**
 * The command in an `act` request, or undefined if it isn't one. Only the fields a command
 * has are copied, so nothing else the client sent reaches the domain core.
 */
export function commandFrom(sent: unknown): Command | undefined {
  const fields = typeof sent === "string" ? parsed(sent) : sent;
  if (typeof fields !== "object" || fields === null) return undefined;
  const { type, id, circleId, ideaId, text, activityId, email, tokenHash } = fields as Record<string, unknown>;
  const named = { id: idFrom<ActivityId>(id), circleId: idFrom<CircleId>(circleId) };
  if (named.id === undefined || named.circleId === undefined) return undefined;
  const envelope = { id: named.id, circleId: named.circleId };
  const idea = idFrom<IdeaId>(ideaId);
  switch (type) {
    case "captureIdea":
      return idea !== undefined && typeof text === "string" ? { type, ...envelope, ideaId: idea, text } : undefined;
    case "deleteIdea":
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
      return undefined;
  }
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    // Unreadable JSON is refused like any other malformed command.
    return undefined;
  }
}
