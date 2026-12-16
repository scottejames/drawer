import { cleanup, render } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, expect, test } from "vitest";
import { LoadFailed } from "../notices";
import { useRefresh } from "./refresh";

afterEach(cleanup);

/** Comes back to the app during the commit that shows `n`, before React's passive effects run, as a slow phone can. */
function BackNow({ n }: { n: number }) {
  useLayoutEffect(() => {
    if (n === 2) document.dispatchEvent(new Event("visibilitychange"));
  }, [n]);
  return null;
}

// The flaky App test (Jo joins on her phone): the refresh used the callback from before the invite was shown, so
// coming back to the app at once did nothing. The callback must be the one from what's on screen.
test("coming back to the app straight after a change uses the callback for what's now on screen", () => {
  const called: number[] = [];
  function Screen({ n }: { n: number }) {
    useRefresh(() => called.push(n));
    return null;
  }
  const { rerender } = render(
    <>
      <Screen n={1} />
      <BackNow n={1} />
    </>,
  );
  rerender(
    <>
      <Screen n={2} />
      <BackNow n={2} />
    </>,
  );
  expect(called).toEqual([2]);
});

test("the same for a load error's retry", () => {
  const called: number[] = [];
  const { rerender } = render(
    <>
      <LoadFailed onRetry={() => called.push(1)}>Couldn't load.</LoadFailed>
      <BackNow n={1} />
    </>,
  );
  rerender(
    <>
      <LoadFailed onRetry={() => called.push(2)}>Couldn't load.</LoadFailed>
      <BackNow n={2} />
    </>,
  );
  expect(called).toEqual([2]);
});
