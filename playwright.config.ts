import { defineConfig } from "@playwright/test";

const port = 4173;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env["CI"],
  reporter: process.env["CI"] ? "github" : "list",
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    {
      name: "phone",
      use: {
        channel: "chrome",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    // The e2e build runs against the in-memory fake backend (src/main.tsx), so no test reaches AWS.
    command: `vite build --mode e2e --outDir dist-e2e && vite preview --outDir dist-e2e --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    // Always a fresh build: a preview left running from older code must not pass for this one.
    reuseExistingServer: false,
  },
});
