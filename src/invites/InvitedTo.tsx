import type { CircleNamed } from "../backend";

/**
 * What someone signed in with no Circle sees: the Circles their email is invited to, so they can join
 * without the link (it may be on another device), or, with none, how to get in.
 */
export function InvitedTo({ circles, onJoin }: { circles: readonly CircleNamed[]; onJoin: (circle: CircleNamed) => void }) {
  if (circles.length === 0) return <p>Ask someone for an invite.</p>;
  return (
    <ul className="invited" aria-label="Your invites">
      {circles.map((circle) => (
        <li key={circle.id}>
          <p>You're invited to {circle.name}.</p>
          <button type="button" className="btn btn-primary" onClick={() => onJoin(circle)}>
            Join {circle.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
