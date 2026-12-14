import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { JobError, listenPrompt, readListen, send, type Request } from "./jobs.ts";
import { loadHousehold } from "./household.ts";
import { visibleTo } from "./privacy.ts";

const replying = (text: string) =>
  ({
    messages: {
      create: async () => ({ stop_reason: "end_turn", usage: { input_tokens: 1200, output_tokens: 300 }, content: [{ type: "text", text }] }),
    },
  }) as unknown as Anthropic;

test("a reply that is not JSON still reports what the call used", async () => {
  await assert.rejects(send(replying("not json {"), {} as Request), (error: unknown) => {
    assert.ok(error instanceof JobError);
    assert.deepEqual(error.usage, { inputTokens: 1200, outputTokens: 300 });
    return true;
  });
});

test("a JSON reply comes back parsed, with its usage", async () => {
  assert.deepEqual(await send(replying('{"a":1}'), {} as Request), { output: { a: 1 }, usage: { inputTokens: 1200, outputTokens: 300 } });
});

test("the Listen prompt gives each Thing its [id], so a Fact can name it", () => {
  const household = loadHousehold(new URL("../../evals/household.json", import.meta.url).pathname);
  const prompt = JSON.stringify(listenPrompt(household, { actorId: "sam", projectId: "p-car", text: "x" }).messages);
  for (const id of ["car", "smiths", "hilltop"]) assert.ok(prompt.includes(`[${id}]`), `missing [${id}]`);
});

const dentistCase = (actorId: string) => {
  const household = loadHousehold(new URL("../../evals/household.json", import.meta.url).pathname);
  return { view: visibleTo(household, actorId), input: { actorId, projectId: "p-dentist", text: "x" } };
};
const listenOutput = (eventId: string) => ({ facts: [], events: [], closeStepIds: [], newSteps: [], eventUpdates: [{ eventId, status: "missed" }] });

test("the Listen prompt gives each Event its [id], so a status change can name it", () => {
  const { view, input } = dentistCase("jo");
  const prompt = JSON.stringify(listenPrompt(view, input).messages);
  for (const id of ["e-dent-jo", "e-dent-sam"]) assert.ok(prompt.includes(`[${id}]`), `missing [${id}]`);
});

test("a Listen status change must name an Event on the Project in the Member's view", () => {
  const { view, input } = dentistCase("izzy");
  assert.deepEqual(readListen(listenOutput("e-dent-sam"), view, input).problems, []);
  assert.equal(readListen(listenOutput("e-21-birthday"), view, input).problems.length, 1); // hidden from Izzy
  assert.equal(readListen(listenOutput("e-made-up"), view, input).problems.length, 1);
});
