import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App";

test("shows the three tabs, Ideas first and selected", () => {
  render(<App />);

  const tabs = screen.getAllByRole("tab");
  expect(tabs.map((tab) => tab.textContent)).toEqual(["Ideas", "Projects", "Ask"]);
  expect(screen.getByRole("tab", { name: "Ideas", selected: true })).toBeDefined();
});
