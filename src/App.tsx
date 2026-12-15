const tabs = ["Ideas", "Projects", "Ask"] as const;

export function App() {
  return (
    <div role="tablist" aria-label="Drawer">
      {tabs.map((tab) => (
        <button key={tab} type="button" role="tab" aria-selected={tab === "Ideas"}>
          {tab}
        </button>
      ))}
    </div>
  );
}
