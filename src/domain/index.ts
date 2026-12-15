// The pure core: every rule that must be exactly right lives here (ENGINEERING §1).
// No React or AWS imports, so it can be tested exhaustively on its own.
// Exports grow with what the handler and the app import.
export { checkIdeaWords, decide, withinClockWindow, type Accepted, type Change, type Command, type Decision, type Reason } from "./decide";
export { idFrom, newId, serverTime, type ActivityId, type CircleId, type IdeaId, type PersonId, type ServerTime } from "./ids";
export { ideaStates, verbs } from "./records";
export type { Activity, Circle, CircleSnapshot, Idea, IdeaFields, IdeaState, Member, Verb } from "./records";
export { isCurrentMember, newestFirst, visibleIdeas, type IdeasView } from "./visibility";
