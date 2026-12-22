import { DynamoDBClient, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, test, vi } from "vitest";
import { decide, decideJoin, moveLimit, pasteLimit, positionBetween, serverTime, type Accepted, type ActivityId, type CircleSnapshot, type Command, type Decision, type Joining, type Line, type LocalDate, type PageActivity, type Position } from "../../../src/domain";
import { captureOf, commandId, archiveOf, home, homeWith, ideaBy, ideaId, inviteFor, jo, kit, lineId, lineOn, minutes, now, nowMs, nowSeconds, personId, positions, projectBy, projectId, sam, tokenHash, uuidv7At } from "../../../src/domain/fixtures";
import { joinTransaction, keys, tableRepository, transactionFor } from "./table";

const table = "DrawerTable";
const pk = `C#${home.id}`;

const capture: Command = { type: "captureIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(1), text: "Fix the gate" };
/** The Idea `capture` creates. */
const captured = { ...ideaBy(sam, 1), createdAt: now, text: "Fix the gate" };
const idea = ideaBy(sam, 1, "later");
const archiveIt: Command = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: idea.id };

function accepted(decision: Decision): Accepted {
  if (decision.outcome !== "accepted") throw new Error("expected the command to be accepted");
  return decision;
}

describe("the transaction for an accepted command", () => {
  test("a capture creates the Idea and the activity, each only if nothing has that key", () => {
    const decision = accepted(decide(capture, sam.personId, homeWith(), now));
    expect(transactionFor(table, decision)).toEqual({
      TransactItems: [
        {
          Put: {
            TableName: table,
            Item: { PK: pk, SK: `IDEA#${ideaId(1)}`, ...captured },
            ConditionExpression: "attribute_not_exists(PK)",
          },
        },
        {
          Put: {
            TableName: table,
            Item: { PK: pk, SK: `ACT#${capture.id}`, ...decision.activity },
            ConditionExpression: "attribute_not_exists(PK)",
          },
        },
        {
          ConditionCheck: {
            TableName: table,
            Key: { PK: pk, SK: `MEMBER#${sam.personId}` },
            ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)",
          },
        },
      ],
    });
  });

  test("every transaction holds only while its actor is still a Member", () => {
    const decision = accepted(decide(archiveIt, sam.personId, homeWith({ ideas: [idea] }), now));
    expect(transactionFor(table, decision).TransactItems?.at(-1)).toEqual({
      ConditionCheck: {
        TableName: table,
        Key: { PK: pk, SK: `MEMBER#${sam.personId}` },
        ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)",
      },
    });
  });

  test("an Archive sets the state and its own id only if the state is unchanged and no Archive id is there", () => {
    const decision = accepted(decide(archiveIt, sam.personId, homeWith({ ideas: [idea] }), now));
    expect(transactionFor(table, decision).TransactItems?.[0]).toEqual({
      Update: {
        TableName: table,
        Key: { PK: pk, SK: `IDEA#${idea.id}` },
        UpdateExpression: "SET #f0 = :after0, #f1 = :after1",
        ConditionExpression: "attribute_exists(PK) AND #f0 = :before0 AND attribute_not_exists(#f1)",
        ExpressionAttributeNames: { "#f0": "state", "#f1": "archivedIn" },
        ExpressionAttributeValues: { ":after0": "archived", ":after1": archiveIt.id, ":before0": "later" },
      },
    });
  });

  test("taking the Archive back restores the state and removes the Archive's id, only if both are still as it left them", () => {
    const archived = { ...idea, state: "archived" as const, archivedIn: archiveIt.id };
    const archive = { ...archiveOf(idea, "later", 2), after: { state: "archived" as const, archivedIn: archiveIt.id } };
    const undo: Command = { type: "takeBack", id: commandId(3), circleId: home.id, activityId: archive.id };
    const decision = accepted(decide(undo, sam.personId, homeWith({ ideas: [archived], activity: [archive] }), now));
    expect(transactionFor(table, decision).TransactItems?.[0]).toEqual({
      Update: {
        TableName: table,
        Key: { PK: pk, SK: `IDEA#${idea.id}` },
        UpdateExpression: "SET #f0 = :after0 REMOVE #f1",
        ConditionExpression: "attribute_exists(PK) AND #f0 = :before0 AND #f1 = :before1",
        ExpressionAttributeNames: { "#f0": "state", "#f1": "archivedIn" },
        ExpressionAttributeValues: { ":after0": "later", ":before0": "archived", ":before1": archiveIt.id },
      },
    });
  });

  test("the activity holds states and ids, never the words", () => {
    const decision = accepted(decide(capture, sam.personId, homeWith(), now));
    const activityPut = transactionFor(table, decision).TransactItems?.[1]?.Put?.Item;
    expect(JSON.stringify(activityPut)).not.toContain("Fix the gate");
  });
});

/** A document client whose every call is answered by `answer`, so nothing reaches AWS. */
function clientAnswering(answer: (command: unknown) => unknown) {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "eu-west-2" }));
  const send = vi.spyOn(client, "send").mockImplementation(async (command: unknown) => answer(command) as never);
  return { client, send };
}

describe("reading the table", () => {
  test("every read is strongly consistent, so a reload sees the write that beat ours", async () => {
    const { client, send } = clientAnswering(() => ({ Items: [] }));
    const repository = tableRepository(client, table);
    await repository.personFor("sub-sam");
    await repository.circlesOf(sam.personId);
    await repository.member(home.id, sam.personId);
    await repository.circle(home.id);
    await repository.circleOnly(home.id);
    await repository.ideas(home.id, "all");
    await repository.ideas(home.id, [idea.id]);
    await repository.activity(home.id, [commandId(1)]);
    await repository.invite(tokenHash(1));
    await repository.invitesFor("jo@example.com");
    await repository.joinedWith(sam.personId, tokenHash(1));
    await repository.nameTaken(home.id, "Jo");
    const reads = send.mock.calls.map(([command]) => command as GetCommand | QueryCommand);
    expect(reads.length).toBeGreaterThan(8);
    expect(reads.every((command) => command.input.ConsistentRead === true)).toBe(true);
  });

  test("reads every page of a long list of Ideas", async () => {
    const second = ideaBy(sam, 2);
    const { client } = clientAnswering((command) => {
      const { ExclusiveStartKey } = (command as QueryCommand).input;
      return ExclusiveStartKey === undefined
        ? { Items: [{ PK: pk, SK: `IDEA#${idea.id}`, ...idea }], LastEvaluatedKey: { PK: pk, SK: `IDEA#${idea.id}` } }
        : { Items: [{ PK: pk, SK: `IDEA#${second.id}`, ...second }] };
    });
    expect(await tableRepository(client, table).ideas(home.id, "all")).toEqual([idea, second]);
  });

  test("what a transaction writes reads back as the same records", async () => {
    const capturing = accepted(decide(capture, sam.personId, homeWith(), now));
    const items = new Map(
      transactionFor(table, capturing).TransactItems?.flatMap(({ Put }) => (Put ? [[`${Put.Item?.["SK"]}`, Put.Item]] : [])) ?? [],
    );
    const { client } = clientAnswering((command) => ({ Item: items.get(`${(command as GetCommand).input.Key?.["SK"]}`) }));
    const repository = tableRepository(client, table);
    expect(await repository.ideas(home.id, [ideaId(1)])).toEqual([captured]);
    expect(await repository.activity(home.id, [capture.id, commandId(99)])).toEqual([capturing.activity]);
  });

  test("an archived Idea and its Archive's activity read back with the Archive's id; an Idea that isn't archived reads without one", async () => {
    const archivedIdea = { ...idea, state: "archived" as const, archivedIn: archiveIt.id };
    const archive = { ...archiveOf(idea, "later", 2), after: { state: "archived" as const, archivedIn: archiveIt.id } };
    const older = ideaBy(sam, 2);
    const stored: Record<string, object> = {
      [`IDEA#${idea.id}`]: archivedIdea,
      [`IDEA#${older.id}`]: older,
      [`ACT#${archive.id}`]: archive,
    };
    const { client } = clientAnswering((command) => ({ Item: stored[`${(command as GetCommand).input.Key?.["SK"]}`] }));
    const repository = tableRepository(client, table);

    expect(await repository.ideas(home.id, [idea.id, older.id])).toEqual([archivedIdea, older]);
    expect(await repository.activity(home.id, [archive.id])).toEqual([archive]);
  });

  test("a take-back's activity reads back with its before and undoes", async () => {
    const undo = { ...archiveOf(idea, "unsorted", 3), verb: "takenBack" as const, undoes: commandId(2) };
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: `ACT#${undo.id}`, ...undo } }));
    expect(await tableRepository(client, table).activity(home.id, [undo.id])).toEqual([undo]);
  });

  test.each([
    ["an Idea with a state the core doesn't know", { ...idea, state: "binned" }],
    ["an Idea whose author isn't an id", { ...idea, createdBy: "Sam" }],
    ["an Idea with no words", { ...idea, text: undefined }],
  ])("refuses %s rather than trusting it", async (_what, stored) => {
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: `IDEA#${idea.id}`, ...stored } }));
    await expect(tableRepository(client, table).ideas(home.id, [idea.id])).rejects.toThrow(/Stored IDEA#/);
  });

  test("reads the Circle with its Members, including one who has left", async () => {
    const left = { ...sam, leftAt: now };
    const { client } = clientAnswering((command) =>
      command instanceof GetCommand
        ? { Item: { PK: pk, SK: "CIRCLE", ...home } }
        : { Items: [{ PK: pk, SK: `MEMBER#${left.personId}`, ...left }] },
    );
    expect(await tableRepository(client, table).circle(home.id)).toEqual({ circle: home, members: [left] });
  });

  test("reads one person's Member item by its key, and nothing for someone who has none", async () => {
    const { client, send } = clientAnswering((command) =>
      (command as GetCommand).input.Key?.["SK"] === `MEMBER#${sam.personId}`
        ? { Item: { PK: pk, SK: `MEMBER#${sam.personId}`, ...sam } }
        : {},
    );
    const repository = tableRepository(client, table);
    expect(await repository.member(home.id, sam.personId)).toEqual(sam);
    expect(await repository.member(home.id, kit)).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(2);
  });

  test("reads a Circle's own item alone, without its Members, and nothing for one that isn't there", async () => {
    const { client, send } = clientAnswering((command) => ((command as GetCommand).input.Key?.["PK"] === pk ? { Item: { PK: pk, SK: "CIRCLE", ...home } } : {}));
    const repository = tableRepository(client, table);
    expect(await repository.circleOnly(home.id)).toEqual(home);
    expect(send.mock.calls.map(([command]) => (command as GetCommand).input.Key)).toEqual([{ PK: pk, SK: "CIRCLE" }]);
    expect(await repository.circleOnly(uuidv7At(nowMs, 77))).toBeUndefined();
  });

  test.each([
    ["an empty time zone", { timeZone: "" }],
    ["a time zone this runtime doesn't know", { timeZone: "Home/Eastwick" }],
  ])("refuses a Circle with %s rather than guess whose today it is", async (_what, fields) => {
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: "CIRCLE", ...home, ...fields } }));
    await expect(tableRepository(client, table).circleOnly(home.id)).rejects.toThrow(/Stored CIRCLE has no readable timeZone/);
  });

  test("Home as stored before slice 3, with no time zone, is in London's: every read goes through these two (review of 3a, finding 1)", async () => {
    const { timeZone: _none, ...before } = home;
    const { client } = clientAnswering((command) => (command instanceof QueryCommand ? { Items: [] } : { Item: { PK: pk, SK: "CIRCLE", ...before } }));
    const repository = tableRepository(client, table);
    expect(await repository.circleOnly(home.id)).toEqual({ ...before, timeZone: "Europe/London" });
    expect(await repository.circle(home.id)).toEqual({ circle: { ...before, timeZone: "Europe/London" }, members: [] });
  });

  test("a Circle with no CIRCLE item is not there", async () => {
    const { client } = clientAnswering(() => ({ Items: [] }));
    expect(await tableRepository(client, table).circle(home.id)).toBeUndefined();
  });
});

describe("writing to the table", () => {
  const decision = accepted(decide(capture, sam.personId, homeWith(), now));

  test("sends the whole command as one transaction", async () => {
    const { client, send } = clientAnswering(() => ({}));
    expect(await tableRepository(client, table).write(decision)).toBe("written");
    expect(send).toHaveBeenCalledTimes(1);
    const [sent] = send.mock.calls[0] ?? [];
    expect(sent).toBeInstanceOf(TransactWriteCommand);
    expect((sent as TransactWriteCommand).input).toEqual(transactionFor(table, decision));
  });

  test.each(["ConditionalCheckFailed", "TransactionConflict"])("a cancelled transaction (%s) is a conflict", async (code) => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({
        message: "Transaction cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "None" }, { Code: code }],
      });
    });
    expect(await tableRepository(client, table).write(decision)).toBe("conflict");
  });

  test("a transaction cancelled for another reason (a bad item) is thrown, not retried", async () => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({
        message: "Transaction cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "ValidationError" }, { Code: "None" }],
      });
    });
    await expect(tableRepository(client, table).write(decision)).rejects.toThrow("Transaction cancelled");
  });

  test("any other failure is thrown, so the app shows an error", async () => {
    const { client } = clientAnswering(() => {
      throw new Error("Throttled");
    });
    await expect(tableRepository(client, table).write(decision)).rejects.toThrow("Throttled");
  });
});

describe("invites and joining in the table", () => {
  const making: Command = { type: "invite", id: commandId(4), circleId: home.id, email: "jo@example.com", tokenHash: tokenHash(1) };
  const invite = inviteFor("jo@example.com");
  const theo = personId(9);
  const joiningAs = (person: typeof theo | undefined): Joining => {
    const decision = decideJoin("Jo", { invite, email: "jo@example.com", person, nameTaken: false }, now, {
      person: theo,
      activity: uuidv7At(nowMs, 9),
    });
    if (decision.outcome !== "joined") throw new Error("expected the join to work");
    return decision.joining;
  };
  const put = (Item: Record<string, unknown>) => ({ Put: { TableName: table, Item, ConditionExpression: "attribute_not_exists(PK)" } });

  test("making an invite stores it under its hash, and a lookup under its email, each only if new, with expiresAt in seconds for TTL", () => {
    const decision = accepted(decide(making, sam.personId, homeWith(), now));
    const expiresAt = nowSeconds + 7 * 24 * 3600;
    expect(transactionFor(table, decision).TransactItems?.slice(0, 2)).toEqual([
      put({ PK: `INVITE#${tokenHash(1)}`, SK: "INVITE", ...invite, expiresAt }),
      put({ PK: "EMAIL#jo@example.com", SK: `INVITE#${tokenHash(1)}`, tokenHash: tokenHash(1), expiresAt }),
    ]);
  });

  test("joining as a new person: one transaction that uses up the unexpired invite and creates the name, Person, sign-in lookup, Member, membership and activity, each only if new", () => {
    const joining = joiningAs(undefined);
    expect(joinTransaction(table, joining, "sub-jo")).toEqual({
      TransactItems: [
        {
          Delete: {
            TableName: table,
            Key: { PK: `INVITE#${tokenHash(1)}`, SK: "INVITE" },
            ConditionExpression: "attribute_exists(PK) AND expiresAt > :now AND circleId = :circle AND email = :email",
            ExpressionAttributeValues: { ":now": nowSeconds, ":circle": home.id, ":email": "jo@example.com" },
          },
        },
        { Delete: { TableName: table, Key: { PK: "EMAIL#jo@example.com", SK: `INVITE#${tokenHash(1)}` } } },
        put({ PK: pk, SK: "NAME#jo", personId: theo }),
        put({ PK: `PERSON#${theo}`, SK: "PERSON", id: theo, createdAt: now }),
        put({ PK: "COGNITO#sub-jo", SK: "PERSON", personId: theo }),
        put({ PK: pk, SK: `MEMBER#${theo}`, circleId: home.id, personId: theo, name: "Jo" }),
        put({ PK: `PERSON#${theo}`, SK: `CIRCLE#${home.id}`, circleId: home.id, invite: tokenHash(1) }),
        put({ PK: pk, SK: `ACT#${joining.activity.id}`, ...joining.activity }),
      ],
    });
  });

  test("a name's key ignores invisible characters, case, extra spaces and how an accent is encoded", () => {
    expect(keys.name(home.id, " Zoe\u0308\u200b  Smith ")).toEqual({ PK: pk, SK: "NAME#zo\u00eb smith" });
  });

  test("the invite is used up only if it's still the one the decision read: same Circle, same email", () => {
    const useUp = joinTransaction(table, joiningAs(undefined), "sub-jo").TransactItems?.[0]?.Delete;
    expect(useUp?.ConditionExpression).toBe("attribute_exists(PK) AND expiresAt > :now AND circleId = :circle AND email = :email");
    expect(useUp?.ExpressionAttributeValues).toEqual({ ":now": nowSeconds, ":circle": home.id, ":email": "jo@example.com" });
  });

  test("joining as someone who already has a Person creates no second Person or lookup", () => {
    const items = joinTransaction(table, joiningAs(kit), "sub-kit").TransactItems ?? [];
    const keyOf = (item: (typeof items)[number]) => item.Put?.Item ?? item.Delete?.Key;
    expect(items.map((item) => `${keyOf(item)?.["PK"]} ${keyOf(item)?.["SK"]}`)).toEqual([
      `INVITE#${tokenHash(1)} INVITE`,
      `EMAIL#jo@example.com INVITE#${tokenHash(1)}`,
      `C#${home.id} NAME#jo`,
      `C#${home.id} MEMBER#${kit}`,
      `PERSON#${kit} CIRCLE#${home.id}`,
      `C#${home.id} ACT#${uuidv7At(nowMs, 9)}`,
    ]);
  });

  /** A table in memory that applies transactions without their conditions: enough to read back what was written. */
  function inMemoryTable(start: Record<string, unknown>[] = []) {
    const keyOf = (key: Record<string, unknown> | undefined) => `${key?.["PK"]} ${key?.["SK"]}`;
    const items = new Map(start.map((item) => [keyOf(item), item]));
    const { client } = clientAnswering((command) => {
      if (command instanceof TransactWriteCommand) {
        for (const item of command.input.TransactItems ?? []) {
          if (item.Delete) items.delete(keyOf(item.Delete.Key));
          if (item.Put?.Item) items.set(keyOf(item.Put.Item), item.Put.Item);
        }
        return {};
      }
      if (command instanceof QueryCommand) {
        const { ":pk": partition, ":prefix": prefix } = command.input.ExpressionAttributeValues ?? {};
        return { Items: [...items.values()].filter((item) => item["PK"] === partition && `${item["SK"]}`.startsWith(`${prefix}`)) };
      }
      return { Item: items.get(keyOf((command as GetCommand).input.Key)) };
    });
    return { items, repository: tableRepository(client, table) };
  }

  test("an invite is found by its email until it's used", async () => {
    const { repository } = inMemoryTable();
    expect(await repository.write(accepted(decide(making, sam.personId, homeWith(), now)))).toBe("written");
    const made = { ...invite, expiresAt: nowSeconds + 7 * 24 * 3600 };

    expect(await repository.invitesFor("jo@example.com")).toEqual([made]);
    expect(await repository.invitesFor("theo@example.com")).toEqual([]);
    const decision = decideJoin("Jo", { invite: made, email: "jo@example.com", nameTaken: false }, now, { person: theo, activity: uuidv7At(nowMs, 9) });
    if (decision.outcome !== "joined") throw new Error("expected the join to work");
    expect(await repository.join(decision.joining, "sub-jo")).toBe("written");
    expect(await repository.invitesFor("jo@example.com")).toEqual([]);
  });

  test("a lookup whose invite TTL has already removed finds nothing", async () => {
    const { repository } = inMemoryTable([{ PK: "EMAIL#jo@example.com", SK: `INVITE#${tokenHash(1)}`, tokenHash: tokenHash(1), expiresAt: nowSeconds }]);
    expect(await repository.invitesFor("jo@example.com")).toEqual([]);
  });

  test("what joining writes reads back: the invite is gone, the name is taken, and the membership names its invite", async () => {
    const { repository } = inMemoryTable([{ PK: `INVITE#${tokenHash(1)}`, SK: "INVITE", ...invite }]);
    expect(await repository.invite(tokenHash(1))).toEqual(invite);

    const joining = joiningAs(undefined);
    expect(await repository.join(joining, "sub-jo")).toBe("written");

    expect(await repository.invite(tokenHash(1))).toBeUndefined();
    expect(await repository.nameTaken(home.id, " JO ")).toBe(true);
    expect(await repository.nameTaken(home.id, "Theo")).toBe(false);
    expect(await repository.personFor("sub-jo")).toBe(theo);
    expect(await repository.joinedWith(theo, tokenHash(1))).toBe(home.id);
    expect(await repository.joinedWith(theo, tokenHash(2))).toBeUndefined();
    expect(await repository.circlesOf(theo)).toEqual([home.id]);
    expect(await repository.activity(home.id, [joining.activity.id])).toEqual([joining.activity]);
  });

  test("a membership the seed wrote, with no invite, was joined with none", async () => {
    const { client } = clientAnswering(() => ({ Items: [{ PK: `PERSON#${sam.personId}`, SK: `CIRCLE#${home.id}`, circleId: home.id }] }));
    expect(await tableRepository(client, table).joinedWith(sam.personId, tokenHash(1))).toBeUndefined();
  });

  test("an invite's activity reads back", async () => {
    const made = accepted(decide(making, sam.personId, homeWith(), now)).activity;
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: `ACT#${made.id}`, ...made } }));
    expect(await tableRepository(client, table).activity(home.id, [made.id])).toEqual([made]);
  });

  test.each([
    ["an invite whose expiry isn't a number", { ...invite, expiresAt: "soon" }],
    ["an invite whose hash isn't one", { ...invite, tokenHash: "abc" }],
  ])("refuses %s rather than trusting it", async (_what, stored) => {
    const { client } = clientAnswering(() => ({ Item: { PK: "INVITE#x", SK: "INVITE", ...stored } }));
    await expect(tableRepository(client, table).invite(tokenHash(1))).rejects.toThrow(/Stored INVITE/);
  });

  test("a join whose condition fails is a conflict, so it's reloaded and decided again", async () => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({ message: "Transaction cancelled", $metadata: {}, CancellationReasons: [{ Code: "ConditionalCheckFailed" }] });
    });
    expect(await tableRepository(client, table).join(joiningAs(undefined), "sub-jo")).toBe("conflict");
  });
});

describe("Project pages in the table (ADR 0003 §7, ADR 0006 D9)", () => {
  const project = projectBy(sam, 1, "Winter tyres");
  const projectSK = `PROJECT#${project.id}`;
  const lineSK = (n: number) => `${projectSK}#LINE#${lineId(n)}`;
  const tick = (n: number, fields: Partial<Line> = {}) => lineOn(project, n, { kind: "tick", words: `Tick ${n}`, ...fields });
  const page = (lines: Line[], more: Partial<CircleSnapshot> = {}) => homeWith({ projects: [project], lines, ...more });
  const marked = { by: jo.personId, at: serverTime(nowMs - 5 * minutes) };
  const on = { circleId: home.id, projectId: project.id };
  /** The update every page command makes to its Project: it becomes the newest action, only if no other got there first. */
  const touch = (id: ActivityId, extra: { set?: string; condition?: string; names?: object; values?: object } = {}) => ({
    Update: {
      TableName: table,
      Key: { PK: pk, SK: projectSK },
      UpdateExpression: `SET ${extra.set ?? ""}#lastActivity = :activity, #lastActivityAt = :at`,
      ConditionExpression: `attribute_exists(PK)${extra.condition ?? ""} AND #lastActivity = :was`,
      ExpressionAttributeNames: { ...extra.names, "#lastActivity": "lastActivity", "#lastActivityAt": "lastActivityAt" },
      ExpressionAttributeValues: { ...extra.values, ":activity": id, ":at": now, ":was": project.lastActivity },
    },
  });
  const items = (decision: Decision) => transactionFor(table, accepted(decision)).TransactItems ?? [];

  test("making a Project creates its header under PROJECT#, only if nothing has that key", () => {
    const samsIdea = ideaBy(sam, 1);
    const command: Command = { type: "makeProject", id: commandId(1), circleId: home.id, projectId: projectId(5), ideaId: samsIdea.id };
    const decision = accepted(decide(command, sam.personId, homeWith({ ideas: [samsIdea] }), now));
    expect(items(decision)[0]).toEqual({
      Put: { TableName: table, Item: { PK: pk, SK: `PROJECT#${projectId(5)}`, ...(decision.changes[0] as { project: object }).project }, ConditionExpression: "attribute_not_exists(PK)" },
    });
  });

  test("adding a line creates it under its Project, only if new, and moves the Project's newest action", () => {
    const command: Command = { type: "addLine", id: commandId(1), ...on, lineId: lineId(1), words: "Spares", kind: "plain", listItem: true, position: positions[0] as Position };
    const [line, update, activity] = items(decide(command, sam.personId, page([]), now));
    expect(line).toEqual({
      Put: {
        TableName: table,
        Item: { PK: pk, SK: lineSK(1), id: lineId(1), projectId: project.id, circleId: home.id, createdBy: sam.personId, createdAt: now, kind: "plain", listItem: true, words: "Spares", position: positions[0], earlier: [] },
        ConditionExpression: "attribute_not_exists(PK)",
      },
    });
    expect(update).toEqual(touch(commandId(1)));
    expect(activity?.Put?.Item).toMatchObject({ SK: `ACT#${commandId(1)}`, projectId: project.id, lineId: lineId(1) });
  });

  test.each([
    ["a tick sets the mark only if the line has none", "tickLine", tick(1), "SET #f0 = :after0", "attribute_exists(PK) AND attribute_not_exists(#f0)", { ":after0": { by: sam.personId, at: now } }],
    ["an untick removes it, with nothing to set, only if it's still the same mark", "untickLine", tick(1, { done: marked }), "REMOVE #f0", "attribute_exists(PK) AND #f0 = :before0", { ":before0": marked }],
  ] as const)("%s, and moves the Project's newest action only if no other got there first", (_what, type, line, update, condition, values) => {
    const command: Command = { type, id: commandId(1), ...on, lineId: lineId(1) };
    expect(items(decide(command, sam.personId, page([line]), now)).slice(0, 2)).toEqual([
      { Update: { TableName: table, Key: { PK: pk, SK: lineSK(1) }, UpdateExpression: update, ConditionExpression: condition, ExpressionAttributeNames: { "#f0": "done" }, ExpressionAttributeValues: values } },
      touch(commandId(1)),
    ]);
  });

  const campsite = { url: "https://pitchup.com/x", title: "Pitchup" };
  test.each([
    [
      "a later change needs `earlier` as the menu saw it: its length and its newest entry",
      tick(1, { words: "Fit chains", earlier: [{ words: "Tick 1", activityId: commandId(7) }] }),
      { lastChange: commandId(7), words: "Fit snow chains" },
      "SET #words = :words, #earlier = list_append(#earlier, :replaced)",
      "attribute_exists(PK) AND size(#earlier) = :earlierLength AND #earlier[0].#activityId = :lastChange",
      { "#words": "words", "#earlier": "earlier", "#activityId": "activityId" },
      { ":words": "Fit snow chains", ":replaced": [{ words: "Fit chains", activityId: commandId(1) }], ":earlierLength": 1, ":lastChange": commandId(7) },
    ],
    [
      "the first change needs `earlier` still empty, and a date added to a Tick needs it to have none yet",
      tick(1),
      { words: "Tick 1", date: "2027-01-09" as LocalDate },
      "SET #f0 = :after0, #words = :words, #earlier = list_append(#earlier, :replaced)",
      "attribute_exists(PK) AND attribute_not_exists(#f0) AND size(#earlier) = :earlierLength",
      { "#f0": "date", "#words": "words", "#earlier": "earlier" },
      { ":after0": "2027-01-09", ":words": "Tick 1", ":replaced": [{ words: "Tick 1", activityId: commandId(1) }], ":earlierLength": 0 },
    ],
    [
      "a Date's new day is a field, needing the old one still there, and its words are as they were (#95: no date in them)",
      lineOn(project, 1, { kind: "date", words: "Dentist", date: "2027-01-02" as LocalDate }),
      { words: "Dentist", date: "2027-01-09" as LocalDate },
      "SET #f0 = :after0, #words = :words, #earlier = list_append(#earlier, :replaced)",
      "attribute_exists(PK) AND #f0 = :before0 AND size(#earlier) = :earlierLength",
      { "#f0": "date", "#words": "words", "#earlier": "earlier" },
      { ":after0": "2027-01-09", ":before0": "2027-01-02", ":words": "Dentist", ":replaced": [{ words: "Dentist", activityId: commandId(1) }], ":earlierLength": 0 },
    ],
    [
      "a Waiting on's new name replaces the old one, which `earlier` keeps",
      lineOn(project, 1, { kind: "waitingOn", words: "about the quote", waitOn: "Dan", since: "2026-12-10" as LocalDate }),
      { words: "about the quote", waitOn: "Bob" },
      "SET #words = :words, #earlier = list_append(#earlier, :replaced), #waitOn = :waitOn",
      "attribute_exists(PK) AND size(#earlier) = :earlierLength",
      { "#words": "words", "#earlier": "earlier", "#waitOn": "waitOn" },
      { ":words": "about the quote", ":waitOn": "Bob", ":replaced": [{ words: "about the quote", waitOn: "Dan", activityId: commandId(1) }], ":earlierLength": 0 },
    ],
    [
      "a link's new address replaces the old link with no title, so it's fetched again; `earlier` keeps the old one, title and all",
      tick(1, { kind: "plain", words: "Campsite", link: campsite }),
      { words: "Campsite", url: "https://pitchup.com/y" },
      "SET #words = :words, #earlier = list_append(#earlier, :replaced), #link = :link",
      "attribute_exists(PK) AND size(#earlier) = :earlierLength",
      { "#words": "words", "#earlier": "earlier", "#link": "link" },
      { ":words": "Campsite", ":link": { url: "https://pitchup.com/y" }, ":replaced": [{ words: "Campsite", link: campsite, activityId: commandId(1) }], ":earlierLength": 0 },
    ],
    [
      "a link's new name keeps its address and title",
      tick(1, { kind: "plain", words: "Campsite", link: campsite }),
      { words: "Our campsite", url: campsite.url },
      "SET #words = :words, #earlier = list_append(#earlier, :replaced), #link = :link",
      "attribute_exists(PK) AND size(#earlier) = :earlierLength",
      { "#words": "words", "#earlier": "earlier", "#link": "link" },
      { ":words": "Our campsite", ":link": campsite, ":replaced": [{ words: "Campsite", link: campsite, activityId: commandId(1) }], ":earlierLength": 0 },
    ],
  ])("the menu's Save adds the old words to `earlier` (ADR 0006 D2), and never removes a Waiting on name or link (#95): %s", (_what, line, sent, update, condition, names, values) => {
    const command: Command = { type: "changeLine", id: commandId(1), ...on, lineId: lineId(1), ...sent };
    expect(items(decide(command, sam.personId, page([line]), now))[0]?.Update).toEqual({
      TableName: table,
      Key: { PK: pk, SK: lineSK(1) },
      UpdateExpression: update,
      ConditionExpression: condition,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    });
  });

  test("Undo of a new address puts the old link back, title and all, so it isn't fetched again", () => {
    const changing: PageActivity = { id: commandId(7), circleId: home.id, by: sam.personId, at: now, verb: "line.changed", projectId: project.id, lineId: lineId(1), before: {}, after: {}, reworded: true };
    const line = tick(1, { kind: "plain", words: "Campsite", link: { url: "https://pitchup.com/y" }, earlier: [{ words: "Campsite", link: campsite, activityId: changing.id }] });
    const command: Command = { type: "takeBack", id: commandId(8), circleId: home.id, activityId: changing.id };
    expect(items(decide(command, sam.personId, page([line], { activity: [changing] }), now))[0]?.Update).toMatchObject({
      UpdateExpression: "SET #words = :words, #earlier = list_append(#earlier, :replaced), #link = :link",
      ExpressionAttributeValues: { ":link": campsite, ":replaced": [{ words: "Campsite", link: { url: "https://pitchup.com/y" }, activityId: commandId(8) }] },
    });
  });

  test("a line's slice 3 fields, and an action's, read back as written", async () => {
    const line = lineOn(project, 1, {
      kind: "waitingOn", words: "Dan", waitOn: "Dan", since: "2026-12-10" as LocalDate, chased: "2026-12-12" as LocalDate, ended: marked,
      earlier: [{ words: "about the quote", waitOn: "Dan", activityId: commandId(7) }, { words: "Campsite", link: { url: "https://pitchup.com/x", title: "Pitchup", tries: 1 }, activityId: commandId(6) }],
    });
    const dated = lineOn(project, 2, { kind: "tick", words: "Book a van Jo", todo: jo.personId, date: "2027-01-09" as LocalDate });
    const action: PageActivity = { id: commandId(8), circleId: home.id, by: jo.personId, at: now, verb: "line.changed", projectId: project.id, lineId: line.id, before: { todo: jo.personId, date: "2027-01-09" as LocalDate }, after: { kind: "waitingOn", since: "2026-12-10" as LocalDate, chased: "2026-12-12" as LocalDate, ended: marked }, reworded: true };
    const stored: Record<string, object> = { [lineSK(1)]: line, [lineSK(2)]: dated, [`ACT#${action.id}`]: action };
    const { client } = clientAnswering((command) => ({ Item: stored[`${(command as GetCommand).input.Key?.["SK"]}`] }));
    const repository = tableRepository(client, table);
    expect(await repository.lines(home.id, project.id, [lineId(1), lineId(2)])).toEqual([line, dated]);
    expect(await repository.activity(home.id, [action.id])).toEqual([action]);
  });

  test.each([
    ["a date that isn't a day", { date: "2027-02-30" }],
    ["a To do that isn't a person", { todo: "Jo" }],
    ["a Waiting on name that isn't words", { waitOn: 7 }],
    ["an end with no time", { ended: { by: jo.personId } }],
    ["earlier words whose Waiting on name isn't words", { earlier: [{ words: "Tyres", waitOn: 12, activityId: commandId(7) }] }],
    ["earlier words whose link has no address", { earlier: [{ words: "Tyres", link: { title: "Pitchup" }, activityId: commandId(7) }] }],
  ])("refuses a stored line with %s", async (_what, fields) => {
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: lineSK(1), ...tick(1), ...fields } }));
    await expect(tableRepository(client, table).lines(home.id, project.id, [lineId(1)])).rejects.toThrow(/Stored PROJECT#/);
  });

  test("a rename sets the title on the Project in the same update that moves its newest action", () => {
    const command: Command = { type: "renameProject", id: commandId(1), ...on, title: "Snow tyres" };
    expect(items(decide(command, sam.personId, page([]), now))[0]).toEqual(
      touch(commandId(1), {
        set: "#title = :words, #earlier = list_append(#earlier, :replaced), ",
        condition: " AND size(#earlier) = :earlierLength",
        names: { "#title": "title", "#earlier": "earlier" },
        values: { ":words": "Snow tyres", ":replaced": [{ words: "Winter tyres", activityId: commandId(1) }], ":earlierLength": 0 },
      }),
    );
  });

  test("taking back making a Project hides it, only if it's still the newest action there", () => {
    const made = { ...project, lastActivity: commandId(7), lastActivityAt: now };
    const making = { id: commandId(7), circleId: home.id, by: sam.personId, at: now, verb: "project.created" as const, projectId: project.id, after: {} };
    const command: Command = { type: "takeBack", id: commandId(8), circleId: home.id, activityId: making.id };
    expect(items(decide(command, sam.personId, homeWith({ projects: [made], activity: [making] }), now))[0]?.Update).toMatchObject({
      UpdateExpression: "SET #f0 = :after0, #lastActivity = :activity, #lastActivityAt = :at",
      ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(#f0) AND #lastActivity = :was",
      ExpressionAttributeValues: { ":after0": now, ":was": commandId(7) },
    });
  });

  test("archiving sets who and when on the Project, only if nobody archived it meanwhile and it's still the newest action there", () => {
    const command: Command = { type: "archiveProject", id: commandId(8), circleId: home.id, projectId: project.id };
    expect(items(decide(command, jo.personId, homeWith({ projects: [project] }), now))[0]?.Update).toMatchObject({
      UpdateExpression: "SET #f0 = :after0, #lastActivity = :activity, #lastActivityAt = :at",
      ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(#f0) AND #lastActivity = :was",
      ExpressionAttributeNames: { "#f0": "archived" },
      ExpressionAttributeValues: { ":after0": { by: jo.personId, at: now } },
    });
  });

  test(`a paste of ${pasteLimit} lines is one transaction: every line only if new, the Project once, the action, and the Member check, inside DynamoDB's 100 items`, () => {
    const lines = Array.from({ length: pasteLimit }, (_, n) => ({ lineId: lineId(n), words: `Line ${n}`, kind: "plain" as const, position: positions[0] as Position }));
    const written = items(decide({ type: "addLines", id: commandId(1), ...on, lines }, sam.personId, page([]), now));

    expect(written).toHaveLength(pasteLimit + 3);
    expect(written.length).toBeLessThanOrEqual(100);
    expect(written.slice(0, pasteLimit).map((item) => [item.Put?.Item?.["SK"], item.Put?.ConditionExpression])).toEqual(lines.map((line) => [`${projectSK}#LINE#${line.lineId}`, "attribute_not_exists(PK)"]));
    expect(written[pasteLimit]).toEqual(touch(commandId(1)));
    expect(written[pasteLimit + 1]?.Put?.Item).toMatchObject({ SK: `ACT#${commandId(1)}`, verb: "lines.added", lineIds: lines.map((line) => line.lineId) });
  });

  test(`a move of ${moveLimit} lines is one transaction inside DynamoDB's 100 items: each line's key only while it's still where it was, the Project once, the action, and the Member check`, () => {
    const keysBefore = (high: Position, n: number) => Array.from({ length: n }).reduce<Position[]>((made) => [...made, positionBetween(made.at(-1), high)], []);
    const section = Array.from({ length: moveLimit - 1 }).reduce<Line[]>((made, _, n) => [...made, tick(n + 1, { position: positionBetween(made.at(-1)?.position ?? positions[1], undefined) })], [tick(0, { kind: "heading", words: "Packing", position: positions[1] as Position })]);
    const to = keysBefore(positions[1] as Position, moveLimit);
    const move: Command = { type: "moveLines", id: commandId(1), ...on, lines: section.map((line, n) => ({ lineId: line.id, from: line.position, to: to[n] as Position })) };
    const written = items(decide(move, sam.personId, page(section), now));

    expect(written).toHaveLength(moveLimit + 3);
    expect(written.length).toBeLessThanOrEqual(100);
    expect(written[1]).toEqual({
      Update: {
        TableName: table,
        Key: { PK: pk, SK: lineSK(1) },
        UpdateExpression: "SET #f0 = :after0",
        ConditionExpression: "attribute_exists(PK) AND #f0 = :before0",
        ExpressionAttributeNames: { "#f0": "position" },
        ExpressionAttributeValues: { ":after0": to[1], ":before0": section[1]?.position },
      },
    });
    expect(written[moveLimit]).toEqual(touch(commandId(1)));
    expect(written[moveLimit + 1]?.Put?.Item).toMatchObject({ SK: `ACT#${commandId(1)}`, verb: "line.moved", lineIds: section.map((line) => line.id), moved: section.map((line, n) => ({ from: line.position, to: to[n] })), before: {}, after: {} });
  });

  test("a move's action reads back with each line's keys; one whose keys aren't keys is refused", async () => {
    const moving: PageActivity = { id: commandId(8), circleId: home.id, by: jo.personId, at: now, verb: "line.moved", projectId: project.id, lineIds: [lineId(1), lineId(2)], before: {}, after: {}, moved: [{ from: positions[1] as Position, to: positions[3] as Position }, { from: positions[2] as Position, to: positions[4] as Position }] };
    const read = (stored: object) => tableRepository(clientAnswering(() => ({ Item: { PK: pk, SK: `ACT#${commandId(8)}`, ...stored } })).client, table).activity(home.id, [commandId(8)]);

    expect(await read(moving)).toEqual([moving]);
    await expect(read({ ...moving, moved: [{ from: positions[1], to: "A" }] })).rejects.toThrow(/Stored ACT#.* moved/);
  });

  test("no item written holds an undefined value, which the document client would refuse", () => {
    const samsIdea = ideaBy(sam, 1);
    const commands: Command[] = [
      { type: "makeProject", id: commandId(1), circleId: home.id, projectId: projectId(5), ideaId: samsIdea.id },
      { type: "addLine", id: commandId(1), ...on, lineId: lineId(2), words: "Milk", kind: "plain", position: positions[2] as Position },
      { type: "changeLine", id: commandId(1), ...on, lineId: lineId(1), words: "Milk" },
      { type: "dropLine", id: commandId(1), ...on, lineId: lineId(1) },
    ];
    for (const command of commands) {
      const written = JSON.stringify(items(decide(command, sam.personId, page([tick(1, { done: marked })], { ideas: [samsIdea] }), now)), (_key, value: unknown) => (value === undefined ? "UNDEFINED" : value));
      expect(written).not.toContain("UNDEFINED");
    }
  });

  test("what a page's transactions write reads back as the same Project, lines and activity", async () => {
    const stored = new Map<string, Record<string, unknown>>();
    const samsIdea = ideaBy(sam, 1);
    const sent: Command[] = [
      { type: "makeProject", id: commandId(1), circleId: home.id, projectId: projectId(5), ideaId: samsIdea.id },
      { type: "addLine", id: commandId(2), circleId: home.id, projectId: projectId(5), lineId: lineId(1), words: "Spares", kind: "plain", listItem: true, position: positions[0] as Position },
      { type: "addLine", id: commandId(3), circleId: home.id, projectId: projectId(5), lineId: lineId(2), words: "Fit chains", kind: "tick", position: positions[1] as Position },
      { type: "tickLine", id: commandId(4), circleId: home.id, projectId: projectId(5), lineId: lineId(2) },
      { type: "addLines", id: commandId(5), circleId: home.id, projectId: projectId(5), lines: [3, 4].map((n) => ({ lineId: lineId(n), words: `Line ${n}`, kind: "plain" as const, position: positions[n] as Position })) },
    ];
    let snapshot = homeWith({ ideas: [samsIdea] });
    const decisions = sent.map((command) => {
      const decision = accepted(decide(command, sam.personId, snapshot, now));
      for (const item of transactionFor(table, decision).TransactItems ?? []) if (item.Put?.Item) stored.set(`${item.Put.Item["SK"]}`, item.Put.Item);
      snapshot = applied(snapshot, decision);
      return decision;
    });
    const { client } = clientAnswering((command) => {
      if (command instanceof QueryCommand) {
        const { ":prefix": prefix } = command.input.ExpressionAttributeValues ?? {};
        return { Items: [...stored.values()].filter((item) => `${item["SK"]}`.startsWith(`${prefix}`)) };
      }
      return { Item: stored.get(`${(command as GetCommand).input.Key?.["SK"]}`) };
    });
    const repository = tableRepository(client, table);
    // Only the creates are kept here (an update isn't applied), so each record reads back as it was created.
    const created = decisions.flatMap((decision) => decision.changes);

    const madeLines = created.flatMap((change) => (change.kind === "createLine" ? [change.line] : []));
    expect(await repository.projectList(home.id)).toEqual({ projects: created.flatMap((change) => (change.kind === "createProject" ? [change.project] : [])), lines: madeLines });
    expect(await repository.lines(home.id, projectId(5), "all")).toEqual(madeLines);
    expect(await repository.activityOn(home.id, projectId(5))).toEqual(decisions.map((decision) => decision.activity));
  });

  test("reads a Project, a line and the page's activity by key, and nothing for ids that aren't there", async () => {
    const line = tick(1, { done: marked, earlier: [{ words: "Tyres", activityId: commandId(7) }], link: { url: "https://pitchup.com/x", title: "Pitchup" } });
    const ticking: PageActivity = { id: commandId(8), circleId: home.id, by: jo.personId, at: now, verb: "line.ticked", projectId: project.id, lineId: line.id, before: {}, after: { done: marked } };
    const archiving: PageActivity = { id: commandId(10), circleId: home.id, by: jo.personId, at: now, verb: "project.archived", projectId: project.id, before: {}, after: { archived: marked } };
    const archived = { ...project, archived: marked };
    const capturing = captureOf(ideaBy(sam, 1), 9);
    const stored: Record<string, object> = { [projectSK]: archived, [lineSK(1)]: line, [`ACT#${ticking.id}`]: ticking, [`ACT#${archiving.id}`]: archiving, [`ACT#${capturing.id}`]: capturing };
    const { client, send } = clientAnswering((command) =>
      command instanceof QueryCommand
        ? { Items: Object.entries(stored).filter(([sk]) => sk.startsWith(`${command.input.ExpressionAttributeValues?.[":prefix"]}`)).map(([SK, item]) => ({ PK: pk, SK, ...item })) }
        : { Item: stored[`${(command as GetCommand).input.Key?.["SK"]}`] },
    );
    const repository = tableRepository(client, table);

    expect(await repository.projects(home.id, [project.id, projectId(9)])).toEqual([archived]);
    expect(await repository.lines(home.id, project.id, [line.id, lineId(9)])).toEqual([line]);
    expect(await repository.activityOn(home.id, project.id)).toEqual([ticking, archiving]);
    expect(send.mock.calls.every(([command]) => (command as GetCommand | QueryCommand).input.ConsistentRead === true)).toBe(true);
  });

  test.each([
    ["a line of a kind there isn't", { kind: "event" }],
    ["a line whose position isn't a key", { position: "A" }],
    ["a line whose link has no address", { link: { title: "Pitchup" } }],
    ["a line whose tick has no time", { done: { by: jo.personId } }],
    ["a line whose earlier words have no activity", { earlier: [{ words: "Tyres" }] }],
  ])("refuses %s rather than trusting it", async (_what, fields) => {
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: lineSK(1), ...tick(1), ...fields } }));
    await expect(tableRepository(client, table).lines(home.id, project.id, [lineId(1)])).rejects.toThrow(/Stored PROJECT#/);
  });

  test("after a rollback, a later version's items and actions are left out, and the Projects list and page still read (§8a)", async () => {
    const ticking: PageActivity = { id: commandId(8), circleId: home.id, by: jo.personId, at: now, verb: "line.ticked", projectId: project.id, lineId: lineId(1), before: {}, after: { done: marked } };
    const stored = [
      { PK: pk, SK: projectSK, ...project },
      { PK: pk, SK: lineSK(1), ...tick(1) },
      { PK: pk, SK: `${projectSK}#LATER#1`, id: "1", text: "Kept by a later version" },
      { PK: pk, SK: `ACT#${ticking.id}`, ...ticking },
      { PK: pk, SK: `ACT#${commandId(9)}`, ...ticking, id: commandId(9), verb: "later.added" },
      { PK: pk, SK: `ACT#${commandId(10)}`, ...ticking, id: commandId(10), verb: "takenBack", lineId: undefined, noteId: "1" },
    ];
    const { client } = clientAnswering((command) =>
      command instanceof QueryCommand
        ? { Items: stored.filter(({ SK }) => SK.startsWith(`${command.input.ExpressionAttributeValues?.[":prefix"]}`)) }
        : { Item: stored.find(({ SK }) => SK === (command as GetCommand).input.Key?.["SK"]) },
    );
    const repository = tableRepository(client, table);
    expect(await repository.projectList(home.id)).toEqual({ projects: [project], lines: [tick(1)] });
    expect(await repository.activityOn(home.id, project.id)).toEqual([ticking]);
    // An Undo naming one finds nothing.
    expect(await repository.activity(home.id, [ticking.id, commandId(9), commandId(10)])).toEqual([ticking]);
  });

  test("one stored line that can't be read leaves the rest of the Projects list, and is logged (review, 16 Dec)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const stored = [
      { PK: pk, SK: projectSK, ...project },
      { PK: pk, SK: lineSK(1), ...tick(1), kind: "event" },
      { PK: pk, SK: lineSK(2), ...tick(2) },
    ];
    const { client } = clientAnswering(() => ({ Items: stored }));
    expect(await tableRepository(client, table).projectList(home.id)).toEqual({ projects: [project], lines: [tick(2)] });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/Skipped .*LINE#/u), expect.anything());
    log.mockRestore();
  });

  test.each([
    ["isn't a list", lineId(1)],
    ["holds something that isn't a line id", [lineId(1), "LINE#2"]],
  ])("refuses a paste's action whose lines %s", async (_what, lineIds) => {
    const pasting = { PK: pk, SK: `ACT#${commandId(8)}`, id: commandId(8), circleId: home.id, by: jo.personId, at: now, verb: "lines.added", projectId: project.id, lineIds, after: {} };
    const { client } = clientAnswering(() => ({ Item: pasting }));
    await expect(tableRepository(client, table).activity(home.id, [commandId(8)])).rejects.toThrow(/Stored ACT#.* lineIds/);
  });
});

/** The snapshot after a decision, as tests elsewhere land one: only what this file's read-back test needs. */
function applied(snapshot: CircleSnapshot, { changes, activity }: Accepted): CircleSnapshot {
  let { projects, lines, ideas } = snapshot;
  for (const change of changes) {
    if (change.kind === "createProject") projects = [...projects, change.project];
    if (change.kind === "createLine") lines = [...lines, change.line];
    if (change.kind === "updateIdea") ideas = ideas.map((one) => (one.id === change.ideaId ? { ...one, ...change.after } : one));
    if (change.kind === "updateProject") projects = projects.map((one) => (one.id === change.projectId ? { ...one, lastActivity: activity.id, lastActivityAt: activity.at } : one));
    if (change.kind === "updateLine") lines = lines.map((line) => (line.id === change.lineId ? { ...line, ...change.after } : line));
  }
  return { ...snapshot, projects, lines, ideas, activity: [...snapshot.activity, activity] };
}


describe("a bare link's title in the table (Scott, 16 Dec)", () => {
  const key = keys.line(home.id, projectId(5), lineId(1));

  const line = { circleId: home.id, projectId: projectId(5), id: lineId(1), link: { url: "https://eastwickfarm.example.com" } };

  // Review 5, finding 9: the same conditions as any write.
  test("is set only on a live page, by a current Member, while the line has the same address, no words and no title", async () => {
    const { client, send } = clientAnswering(() => ({}));
    await tableRepository(client, table).nameLink(sam.personId, line, { title: "Eastwick Farm" });
    const items = (send.mock.calls[0]?.[0] as TransactWriteCommand | undefined)?.input.TransactItems;
    expect(items?.[0]?.Update).toMatchObject({
      Key: key,
      UpdateExpression: "SET #link.#title = :title",
      ConditionExpression: "#link.#url = :url AND #words = :none AND attribute_not_exists(#link.#title) AND attribute_not_exists(removedAt)",
      ExpressionAttributeValues: { ":title": "Eastwick Farm", ":url": "https://eastwickfarm.example.com", ":none": "" },
    });
    expect(items?.[1]?.ConditionCheck).toMatchObject({ Key: keys.project(home.id, projectId(5)), ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(archived) AND attribute_not_exists(removedAt)" });
    expect(items?.[2]?.ConditionCheck).toMatchObject({ Key: keys.member(home.id, sam.personId), ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)" });
  });

  // Each of the three writes exactly, so no name or value goes unused or missing (review 7, #7); DynamoDB refuses both.
  const fixed = { "#link": "link", "#url": "url", "#title": "title", "#words": "words" };
  const where = { ":url": "https://eastwickfarm.example.com", ":none": "" };
  test.each([
    [{ title: "Eastwick Farm" }, "SET #link.#title = :title", fixed, { ":title": "Eastwick Farm" }],
    [{ tries: 2 }, "SET #link.#tries = :tries", { ...fixed, "#tries": "tries" }, { ":tries": 2 }],
    [{ title: "", tries: 3 }, "SET #link.#title = :title, #link.#tries = :tries", { ...fixed, "#tries": "tries" }, { ":title": "", ":tries": 3 }],
  ])("%j is written as it is, under the same conditions (review 6)", async (change, UpdateExpression, ExpressionAttributeNames, values) => {
    const { client, send } = clientAnswering(() => ({}));
    await tableRepository(client, table).nameLink(sam.personId, line, change);
    const items = (send.mock.calls[0]?.[0] as TransactWriteCommand | undefined)?.input.TransactItems;
    const update = items?.[0]?.Update;
    expect(update?.UpdateExpression).toStrictEqual(UpdateExpression);
    expect(update?.ExpressionAttributeNames).toStrictEqual(ExpressionAttributeNames);
    expect(update?.ExpressionAttributeValues).toStrictEqual({ ...values, ...where });
    expect(items).toHaveLength(3);
  });

  test("a link's tries are read back", async () => {
    const stored = { ...keys.line(home.id, projectId(5), lineId(1)), id: lineId(1), circleId: home.id, projectId: projectId(5), kind: "plain", words: "", position: positions[0], earlier: [], createdBy: sam.personId, createdAt: now, link: { url: "https://eastwickfarm.example.com", tries: 2 } };
    const { client } = clientAnswering(() => ({ Items: [stored] }));
    expect((await tableRepository(client, table).lines(home.id, projectId(5), "all"))[0]?.link).toStrictEqual({ url: "https://eastwickfarm.example.com", tries: 2 });
  });

  test("a failed condition leaves the line as it is, and isn't an error", async () => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({ message: "Transaction cancelled", $metadata: {}, CancellationReasons: [{ Code: "None" }, { Code: "ConditionalCheckFailed" }] });
    });
    await expect(tableRepository(client, table).nameLink(sam.personId, line, { title: "Eastwick Farm" })).resolves.toBeUndefined();
  });
});
