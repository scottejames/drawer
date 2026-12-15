import { useRef, useState, type KeyboardEvent } from "react";

const tabs = ["Ideas", "Projects", "Ask"] as const;
type Tab = (typeof tabs)[number];

const panelId = "tab-panel";
const tabId = (tab: Tab) => `tab-${tab}`;
const arrowSteps: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

export function App() {
  // SPEC §5: the app opens on Projects.
  const [selected, setSelected] = useState<Tab>("Projects");
  const tabButtons = useRef(new Map<Tab, HTMLButtonElement>());

  function moveWithArrows(event: KeyboardEvent, from: Tab) {
    const step = arrowSteps[event.key];
    if (step === undefined) return;
    const next = tabs[(tabs.indexOf(from) + step + tabs.length) % tabs.length] ?? from;
    setSelected(next);
    tabButtons.current.get(next)?.focus();
  }

  return (
    <>
      <div role="tablist" aria-label="Drawer">
        {tabs.map((tab) => (
          <button
            key={tab}
            ref={(button) => {
              if (button) tabButtons.current.set(tab, button);
            }}
            type="button"
            role="tab"
            id={tabId(tab)}
            aria-selected={tab === selected}
            aria-controls={panelId}
            tabIndex={tab === selected ? 0 : -1}
            onClick={() => setSelected(tab)}
            onKeyDown={(event) => moveWithArrows(event, tab)}
          >
            {tab}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(selected)} tabIndex={0} />
    </>
  );
}
