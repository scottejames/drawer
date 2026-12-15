// Fails when the JavaScript the phone must load before first paint is over budget (ENGINEERING §9).
// "Initial" means what dist/index.html asks for up front: module scripts and modulepreloads.
// Lazy-loaded chunks are not counted.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const LIMIT_BYTES = 200 * 1000;
const dist = "dist";

const html = readFileSync(join(dist, "index.html"), "utf8");
const initialScripts = [
  ...html.matchAll(/<script[^>]*\ssrc="([^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*\shref="([^"]+\.js)"/g),
].flatMap((match) => (match[1] ? [match[1]] : []));

if (initialScripts.length === 0) {
  console.error("Bundle check: no scripts found in dist/index.html; did the build change shape?");
  process.exit(1);
}

let total = 0;
for (const script of initialScripts) {
  const gzipped = gzipSync(readFileSync(join(dist, script))).length;
  total += gzipped;
  console.log(`${script}: ${(gzipped / 1000).toFixed(1)} KB gzipped`);
}

const summary = `Initial JS: ${(total / 1000).toFixed(1)} KB gzipped (limit ${LIMIT_BYTES / 1000} KB)`;
if (total > LIMIT_BYTES) {
  console.error(`FAIL ${summary}`);
  process.exit(1);
}
console.log(`pass ${summary}`);
