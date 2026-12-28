import { reminders } from "./navigation.mjs";
import assert from "node:assert/strict";
import { backup, unpack, pack, restore, rows, table, $ } from "./files.mjs";

export const appendRow = (data, name, r) => {
  const t = table(data, name);
  t.rows.push(t.columns.map((k) => r[k] ?? null));
};

export async function seedAgenda(empty) {
  const data = structuredClone(empty);
  const day = (days, h = 12, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  const task = {
    kind: "task",
    word_count: 0,
    content_md: "",
    is_goal: 0,
    archived: 0,
    task_status: "open",
    created_at: day(-3),
    updated_at: day(-1),
  };
  const notes = [
    { ...task, id: "permit", title: "Renew permit", due_at: day(-1) },
    { ...task, id: "invoice", title: "Send invoice", folder: "Ongoing Chats", due_at: day(0) },
    {
      ...task,
      id: "visit",
      title: "Gallery walkthrough",
      kind: "note",
      task_status: null,
      scheduled_at: day(0, 14, 30),
      scheduled_minutes: 60,
    },
    {
      ...task,
      id: "errand",
      title: "Afternoon errand",
      due_at: day(0),
      task_status: "done",
      completed_at: day(0, 8),
    },
    { ...task, id: "labels", title: "Label pickup", due_at: day(1) },
  ];
  for (const note of notes) appendRow(data, "notes", note);
  appendRow(data, "_meta", {
    key: "task_board:v1:columns",
    value: JSON.stringify([{ id: "lane-a", title: "Awaiting review" }]),
  });
  appendRow(data, "_meta", { key: "task_board:v1:task:invoice", value: "lane-a" });
  return pack(data);
}

async function ask(p, text) {
  const messages = p.locator('[data-chat-msg="assistant"]');
  const count = await messages.count();
  await $(p, "chat-input").fill(text);
  await $(p, "chat-input").press("Enter");
  const last = messages.nth(count);
  await last.waitFor();
  assert.equal(await last.locator("[data-chat-via]").getAttribute("data-chat-via"), "local");
  const answer = await last.innerText();
  return { answer, last };
}
export async function checkAgenda(p, empty) {
  await restore(p, await seedAgenda(empty));
  await reminders(p);
  // Delay only the initial history read. Sending immediately must keep the
  // new question, even before a history response reaches the composer.
  await p.evaluate(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (...args) {
      if (/SELECT \* FROM messages WHERE/i.test(args[0]?.sql)) {
        Worker.prototype.postMessage = send;
        window.historyReadDelayed = true;
        setTimeout(() => send.apply(this, args), 700);
        return;
      }
      return send.apply(this, args);
    };
  });
  await $(p, "chat-launcher").click();
  await $(p, "chat-greeting").waitFor();
  const today = "What on my plate today!";
  const { answer: a, last } = await ask(p, today);
  assert.equal(await p.evaluate(() => window.historyReadDelayed), true);
  await p.waitForTimeout(750);
  assert.equal(await p.locator('[data-chat-msg="assistant"]').count(), 1);
  console.log("PASS immediate send during delayed history load, exactly one answer");
  console.log("LOCAL", a.replaceAll("\n", " | "));
  assert.match(a, /Due[\s\S]*Send invoice/);
  assert.match(a, /Overdue[\s\S]*Renew permit/);
  assert.match(a, /Gallery walkthrough/);
  assert.match(a, /(?:2:30[\s\u202f]*pm|14:30)/i);
  assert.doesNotMatch(a, /errand|Label pickup/);
  assert.equal(await last.locator("[data-chat-source]").count(), 3);
  const { answer: b } = await ask(p, "And tomorrow?");
  assert.match(b, /Tomorrow[\s\S]*Label pickup/);
  assert.doesNotMatch(b, /permit|invoice|walkthrough|errand/);
  console.log("PASS local agenda timing, omissions, source links and follow-up");
  const { last: first } = await ask(p, "Complete the invoice");
  await first.locator("[data-change-dismiss]").click();
  await first.locator("[data-work-review=dismissed]").waitFor();
  assert.match((await ask(p, today)).answer, /Send invoice/);
  const { last: proposal } = await ask(p, "Mark the invoice done");
  await proposal.locator("[data-change-approve]").evaluate((el) => {
    el.click();
    el.click();
  });
  await proposal.locator("[data-work-review=applied]").waitFor();
  const after = await ask(p, today);
  assert.doesNotMatch(after.answer, /invoice/);
  assert.match(after.answer, /permit/);
  assert.match(after.answer, /walkthrough/);
  const { answer: quiet } = await ask(p, "What's on my plate the day after tomorrow?");
  assert.match(quiet, /No tasks due or events scheduled/);
  assert.doesNotMatch(quiet, /permit|walkthrough|invoice|pickup/);
  const beforeExpansion = await p.locator('[data-chat-msg="assistant"]').count();
  await $(p, "chat-expand").click();
  await $(p, 'chat-variant="page"').waitFor();
  assert.equal(await p.locator("[data-chat-view]").count(), 1);
  assert.equal(await p.locator('[data-chat-msg="assistant"]').count(), beforeExpansion);
  const beforeUndo = await unpack(await backup(p));
  assert.deepEqual(
    rows(beforeUndo, "decisions").map((r) => r.status),
    ["dismissed", "applied"],
  );
  assert.equal(
    rows(beforeUndo, "notes").filter((n) => n.id === "invoice" && n.task_status === "done").length,
    1,
  );
  assert.equal(
    rows(beforeUndo, "_meta").some((r) => r.value === "lane-a"),
    false,
  );
  await p.reload();
  await $(p, "chat-activity").click();
  const dialog = p.getByRole("dialog");
  await dialog.locator("[data-change-undo]").evaluate((el) => {
    el.click();
    el.click();
  });
  await dialog.locator("[data-work-review=undone]").waitFor();
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.match((await ask(p, today)).answer, /Send invoice/);
  assert.equal(await p.locator('[data-chat-via="model"]').count(), 0);
  const undone = await unpack(await backup(p));
  assert.deepEqual(
    rows(undone, "decisions").map((r) => r.status),
    ["dismissed", "undone"],
  );
  assert.equal(
    rows(undone, "notes").filter(
      (n) => n.id === "invoice" && n.task_status === "open" && n.completed_at === null,
    ).length,
    1,
  );
  assert.equal(rows(undone, "_meta").filter((r) => r.value === "lane-a").length, 1);
  console.log(
    "PASS empty day, dismiss, approve, double-click protection, reload, undo and original lane",
  );
  const { last: move } = await ask(p, "Move the invoice to tomorrow");
  await move.locator("[data-change-approve]").click();
  await move.locator("[data-change-undo]").waitFor();
  assert.match((await ask(p, "What's on my plate tomorrow?")).answer, /Send invoice/);
  await move.locator("[data-change-undo]").click();
  await move.locator("[data-work-review=undone]").waitFor();
  assert.match((await ask(p, today)).answer, /Send invoice/);
  const { last: stale } = await ask(p, "Complete the invoice");
  const { last: win } = await ask(p, "Complete the invoice");
  await win.locator("[data-change-approve]").click();
  await win.locator("[data-change-undo]").waitFor();
  await stale.locator("[data-change-approve]").click();
  await stale.locator('[role="alert"]').waitFor();
  await stale.locator("[data-change-dismiss]").click();
  await stale.locator("[data-work-review=dismissed]").waitFor();
  const log = await unpack(await backup(p));
  assert.deepEqual(
    rows(log, "decisions").map((r) => r.status),
    ["dismissed", "undone", "undone", "dismissed", "applied"],
  );
  assert.equal(rows(log, "notes").length, 5);
  console.log("PASS date change, undo and atomic rejection of a stale approval");
  return log;
}

export async function openings(p, empty) {
  const packet = structuredClone(empty),
    now = Date.now();
  const tomorrow = (h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  for (const [id, title, h, m, duration] of [
    ["ink", "Ink delivery", 13, 0, 90],
    ["press", "Press check", 13, 15, 30],
    ["pickup", "Pick up paper", 15, 0, 60],
  ]) {
    appendRow(packet, "notes", {
      id,
      kind: "note",
      title,
      content_md: "",
      word_count: 0,
      archived: 0,
      is_goal: 0,
      created_at: now,
      updated_at: now,
      scheduled_at: tomorrow(h, m),
      scheduled_minutes: duration,
    });
  }
  await restore(p, await pack(packet));
  await $(p, "chat-launcher").click();
  await $(p, "chat-greeting").waitFor();
  const show = async (question) => {
    const { answer, last } = await ask(p, question);
    const text = answer.replaceAll(/\s+/g, " ").trim();
    console.log("LOCAL", question, text);
    assert.equal(await last.locator("[data-change-approve]").count(), 0);
    return text;
  };
  const halfHour = /2:30 PM–3:00 PM/;
  const day = await show("When am I free tomorrow afternoon?");
  assert.match(day, /Tomorrow.*Afternoon/i);
  assert.match(day, /12:00 PM–1:00 PM/);
  assert.match(day, halfHour);
  assert.match(day, /4:00 PM–5:00 PM/);
  assert.doesNotMatch(day, /1:45 PM/);
  const longer = await show("Find 45 minutes tomorrow afternoon");
  assert.match(longer, /12:00 PM–12:45 PM/);
  assert.match(longer, /4:00 PM–4:45 PM/);
  assert.doesNotMatch(longer, /2:30 PM/);
  const shorter = await show("What about 30 minutes?");
  assert.match(shorter, /Tomorrow/);
  assert.match(shorter, halfHour);
  assert.match(await show("Am I free tomorrow at 1:30 pm?"), /Busy.*Ink delivery/);
  const local = await unpack(await backup(p));
  assert.deepEqual(rows(local, "notes"), rows(packet, "notes"));
  assert.equal(rows(local, "decisions").length, 0);
  console.log(
    "PASS nested and overlapping events, free intervals and duration follow-up with no task changes",
  );
}
