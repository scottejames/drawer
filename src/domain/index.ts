// The pure core: every rule that must be exactly right lives here (ENGINEERING §1).
// No React or AWS imports, so it can be tested exhaustively on its own.
// Exports grow with what the handler and the app import.
export { checkIdeaWords, decide, withinClockWindow, type Accepted, type Change, type Command, type Decision, type Reason } from "./decide";
export { idFrom, inviteHashFrom, newId, serverTime, type ActivityId, type CircleId, type IdeaId, type InviteHash, type PersonId, type ServerTime } from "./ids";
export { checkName, circlesInvitedTo, cleanName, decideJoin, emailFrom, workingInviteTo, nameKey, inviteWorks, secondsOf, type JoinDecision, type Joining, type JoinRefusal, type JoinSnapshot, type MakeInvite } from "./joining";
export { ideaStates, verbs } from "./records";
export type { Activity, Circle, CircleSnapshot, Idea, IdeaActivity, IdeaFields, IdeaState, Invite, Member, MemberActivity, Verb } from "./records";
export { isCurrentMember, newestFirst, visibleIdeas, type IdeasView } from "./visibility";
