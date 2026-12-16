import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LoadFailed, Toast, useTapsWatched } from "./notices";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("something that couldn't load is tried again on coming back online, or back to the app (live check, 16 Dec)", () => {
  const onRetry = vi.fn();
  render(<LoadFailed onRetry={onRetry}>Couldn't load.</LoadFailed>);
  dispatchEvent(new Event("online"));
  expect(onRetry).toHaveBeenCalledTimes(1);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onRetry).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledTimes(3);
});

test("Try again changes something, so it's an outlined button (Scott, 16 Dec)", () => {
  render(<LoadFailed onRetry={vi.fn()}>Couldn't load.</LoadFailed>);
  expect(screen.getByRole("button", { name: "Try again" }).className).toBe("btn btn-secondary btn-compact");
});

test("it's tried again on the window's focus too (ui re-check 5, #4)", () => {
  const onRetry = vi.fn();
  render(<LoadFailed onRetry={onRetry}>Couldn't load.</LoadFailed>);
  dispatchEvent(new Event("focus"));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test("asked to, it's tried once more by itself after a while, only while it's showing (ui re-check 5, #4)", () => {
  vi.useFakeTimers();
  try {
    const onRetry = vi.fn();
    const { unmount } = render(
      <LoadFailed onRetry={onRetry} retryAfterMs={30_000}>
        Couldn't load.
      </LoadFailed>,
    );
    vi.advanceTimersByTime(29_000);
    expect(onRetry).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(onRetry).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(onRetry).toHaveBeenCalledTimes(1);
    unmount();

    const gone = vi.fn();
    render(
      <LoadFailed onRetry={gone} retryAfterMs={30_000}>
        Couldn't load.
      </LoadFailed>,
    ).unmount();
    vi.advanceTimersByTime(30_000);
    expect(gone).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

/** Puts each element with this class at `top` px down a 768 px screen (jsdom's). */
function placed(at: Record<string, number>) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const top = Object.entries(at).find(([name]) => this.classList.contains(name))?.[1] ?? -100;
    return { top, bottom: top + 48 } as DOMRect;
  });
}

// As in the round-10 prototype: the toast never covers an open form, nor what was just tapped (ui check, 16 Dec).
test("the toast sits at the bottom, unless the add box or an editor is in the lower half of the screen; then at the top", () => {
  placed({ "add-box": 200 });
  render(
    <>
      <form className="add-box" />
      <Toast text="Added." />
    </>,
  );
  expect(screen.getByRole("status").classList.contains("toast-top")).toBe(false);
  cleanup();

  placed({ "line-editor": 600 });
  render(
    <>
      <div className="line-editor" />
      <Toast text="Changed." />
    </>,
  );
  expect(screen.getByRole("status").classList.contains("toast-top")).toBe(true);
});

function TapsWatched() {
  useTapsWatched();
  return null;
}

test("nor the line just tapped, low on the screen", () => {
  placed({ line: 700 });
  render(
    <ul>
      <TapsWatched />
      <li className="line">
        <button type="button">Tick Ring Smiths Garage</button>
      </li>
    </ul>,
  );
  fireEvent.click(screen.getByRole("button"));

  render(<Toast text="Ticked." />);

  expect(screen.getByRole("status").classList.contains("toast-top")).toBe(true);
});

test("taps are watched only while the app is shown (review nit: a listener at import ran in every test file)", () => {
  placed({ line: 700 });
  const { unmount } = render(<TapsWatched />);
  unmount();
  render(
    <ul>
      <li className="line">
        <button type="button">Tick Ring Smiths Garage</button>
      </li>
    </ul>,
  );
  fireEvent.click(screen.getByRole("button"));

  render(<Toast text="Ticked." />);

  expect(screen.getByRole("status").classList.contains("toast-top")).toBe(false);
});

test("and it moves as the page scrolls", () => {
  placed({ "add-box": 200 });
  render(
    <>
      <form className="add-box" />
      <Toast text="Added." />
    </>,
  );
  placed({ "add-box": 650 });
  fireEvent.scroll(window);
  expect(screen.getByRole("status").classList.contains("toast-top")).toBe(true);
});
