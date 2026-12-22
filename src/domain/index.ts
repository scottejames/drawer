// The pure core: every rule that must be exactly right lives here (ENGINEERING §1).
// No React or AWS imports, so it can be tested exhaustively on its own.
// Exports grow with what the handler and the app import.
export { decide, withinClockWindow, type Accepted, type Change, type Command, type Decision, type Reason, type Reworded } from "./decide";
export { following, goesAfter, placedAt, placesFor, whereAfter, type Where } from "./adding";
export { applyAccepted } from "./applying";
export { dayLabel, homeTimeZone, localDateFrom, timeZoneFrom, todayIn, type LocalDate } from "./dates";
export { checkIdeaWords } from "./words";
export { linkName, needsTitle, siteName, urlWorks, type Link } from "./links";
export { idFrom, inviteHashFrom, newId, serverTime, timeOf, type ActivityId, type CircleId, type IdeaId, type InviteHash, type LineId, type PersonId, type ProjectId, type ServerTime } from "./ids";
export { readPaste, readTyped, splitPaste, type Pasted, type Reading, type TypedLine } from "./inference/read-line";
export { checkName, circlesInvitedTo, cleanName, decideJoin, emailFrom, joinStep, workingInviteTo, nameKey, inviteWorks, secondsOf, type JoinStep, type JoinDecision, type Joining, type JoinRefusal, type JoinSnapshot, type MakeInvite } from "./joining";
export { menuUndo } from "./menu-undo";
export { fieldWas, lineProblem, moveLimit, ownUndo, pasteLimit, sectionOf, type AddLine, type AddLines, type ArchiveProject, type ChangeLine, type LineProblem, type MakeProject, type MarkLine, type MovedLine, type MoveLines, type PageCommand, type PastedLine, type RenameProject, type WaitingOnAction } from "./pages";
export { byPosition, positionBetween, positionFrom, type Position } from "./position";
export { ideaStates, lineKinds, linesOf, pageVerbs, present, sameFields, verbs } from "./records";
export type { Activity, Circle, CircleSnapshot, EarlierWords, Idea, IdeaActivity, IdeaFields, IdeaState, Invite, Line, LineFields, LineKind, Mark, Member, MemberActivity, Moved, PageActivity, PageFields, Project, ProjectFields, Verb } from "./records";
export { changedSinceBy, keepingOpen, lastActionOnPage, isCurrentMember, lastActionOn, newestFirst, projectPage, visibleIdeas, visibleProjects, type IdeasView, type MemberName, type ListedProject, type PageView, type ProjectsView } from "./visibility";
export { erasuresFor, type Erasure, type Stored } from "./sweeping";
