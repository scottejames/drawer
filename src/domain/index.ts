// The pure core: every rule that must be exactly right lives here (ENGINEERING §1).
// No React or AWS imports, so it can be tested exhaustively on its own.
// Exports grow with what the handler and the app import (PR 3 onwards).
export { decide, type Command, type Decision } from "./decide";
export { visibleIdeas, type IdeasView } from "./visibility";
