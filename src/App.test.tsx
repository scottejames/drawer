import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { App } from "./App";

afterEach(cleanup);

test("opens on Projects, with the three tabs in order and Projects' panel showing", () => {
  render(<App />);

  const tabs = screen.getAllByRole("tab");
  expect(tabs.map((tab) => tab.textContent)).toEqual(["Ideas", "Projects", "Ask"]);
  expect(screen.getByRole("tab", { name: "Projects", selected: true })).toBeDefined();
  expect(screen.getByRole("tabpanel", { name: "Projects" })).toBeDefined();
});

test("only the selected tab is a Tab stop", () => {
  render(<App />);

  const tabStops = screen.getAllByRole("tab").map((tab) => tab.tabIndex);
  expect(tabStops).toEqual([-1, 0, -1]);
});

test("clicking a tab selects it and shows its panel", () => {
  render(<App />);

  fireEvent.click(screen.getByRole("tab", { name: "Ask" }));

  expect(screen.getByRole("tab", { name: "Ask", selected: true })).toBeDefined();
  expect(screen.getByRole("tabpanel", { name: "Ask" })).toBeDefined();
});

test("arrow keys move selection and focus between tabs, wrapping at the ends", () => {
  render(<App />);

  fireEvent.keyDown(screen.getByRole("tab", { name: "Projects" }), { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "Ask", selected: true })).toBe(document.activeElement);

  fireEvent.keyDown(screen.getByRole("tab", { name: "Ask" }), { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "Ideas", selected: true })).toBe(document.activeElement);

  fireEvent.keyDown(screen.getByRole("tab", { name: "Ideas" }), { key: "ArrowLeft" });
  expect(screen.getByRole("tab", { name: "Ask", selected: true })).toBe(document.activeElement);
});
