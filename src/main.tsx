import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { amplifyBackend } from "./amplify-backend";
import "./app.css";

const container = document.getElementById("root");
if (!container) throw new Error("index.html has no #root element");

// Written by an Amplify sandbox or deploy and never committed, so CI builds without it: the glob then finds nothing.
const outputs = Object.values(import.meta.glob<{ default: unknown }>("/amplify_outputs.json", { eager: true }))[0]?.default;

// The end-to-end build (`vite build --mode e2e`) runs against the fake; every other build leaves it out.
const backend =
  import.meta.env.MODE === "e2e"
    ? // Kept in this browser's storage, so two pages here are two phones on one server, and a reload keeps it.
      (await import("./fake-backend")).fakeBackend({}, localStorage)
    : outputs === undefined
      ? undefined
      : amplifyBackend(outputs);

// The end-to-end tests read the fake's store and call its API directly, as a client guessing ids would.
if (import.meta.env.MODE === "e2e") Object.assign(window, { drawerFake: backend });

createRoot(container).render(
  <StrictMode>
    {backend ? (
      <App backend={backend} />
    ) : (
      <p>This copy of Drawer was built without amplify_outputs.json, so it can't reach the Drawer. See the README.</p>
    )}
  </StrictMode>,
);
