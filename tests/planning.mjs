import assert from "node:assert/strict";
import { $, rows, unpack, backup } from "./files.mjs";
const title = "Light on the river";
const card = (p, lane) =>
  p.locator('[data-tasks-lane="' + lane + '"] [data-tasks-card="' + title + '"]').first();
export async function plan(p) {
  const id = await p.evaluate(() => localStorage.getItem("om-active-note"));
  await p.locator("button[data-note-kind]").click();
  await $(p, 'note-type-option="task"').click();
  await $(p, 'task-status="open"').waitFor();
  await $(p, "task-due").click();
  await $(p, "dp-today").click();
  await p.waitForFunction(() => /\d/.test(document.querySelector("[data-task-due]")?.innerText ?? ""));
  const due = await $(p, "task-due").innerText();
  await $(p, 'menu-nav="tasks"').click();
  await card(p, "open").waitFor();
  await $(p, "columns-open").click();
  for (const name of ["Illustration", "Final proof"]) {
    await $(p, "column-name").fill(name);
    await $(p, "column-add").click();
  }
  await $(p, "columns-save").click();
  const stage = await p
    .locator("[data-column-title]")
    .filter({ hasText: "Illustration" })
    .getAttribute("data-column-title");
  const final = await p
    .locator("[data-column-title]")
    .filter({ hasText: "Final proof" })
    .getAttribute("data-column-title");
  assert.notEqual(stage, final);
  await p.goto(new URL("/write/" + id, p.url()).href);
  await $(p, "task-status").click();
  await p.locator('[data-task-status-option="' + stage + '"]').click();
  await $(p, 'task-status="' + stage + '"').waitFor();
  await $(p, 'menu-nav="tasks"').click();
  await card(p, stage).waitFor();
  await card(p, stage).hover();
  await p
    .locator('[data-tasks-lane="' + stage + '"] [data-task-move]')
    .first()
    .click();
  await $(p, 'move-column="' + final + '"').click();
  await card(p, final).waitFor();
  await card(p, final).click();
  await p.locator('[data-drawer-note-editor] [data-task-status="' + final + '"]').waitFor();
  assert.equal(await p.locator("[data-drawer-note-editor] [data-task-due]").innerText(), due);
  await $(p, "drawer-note-close").click();
  console.log("PASS custom stages, editor assignment, board move and task drawer agree");
  return { id, stage, final, due };
}
export async function afterRestart(p, { id, final, due }) {
  await $(p, 'task-status="' + final + '"').waitFor();
  assert.equal(await $(p, "task-due").innerText(), due);
  await $(p, 'menu-nav="tasks"').click();
  await card(p, final).waitFor();
  await $(p, 'menu-nav="calendar"').click();
  await $(p, 'calendar-entry="' + title + '"').click();
  await p.locator('[data-drawer-note-editor] [data-task-status="' + final + '"]').waitFor();
  assert.equal(await p.locator("[data-drawer-note-editor] [data-task-due]").innerText(), due);
  await $(p, "drawer-note-open-editor").click();
  await $(p, 'note-links="sources"').waitFor();
  const files = await backup(p);
  const packet = await unpack(files);
  const task = rows(packet, "notes").find((n) => n.id === id);
  assert.equal(task.kind, "task");
  assert.ok(task.due_at);
  assert.equal(rows(packet, "_meta").find((r) => r.key === "task_board:v1:task:" + id)?.value, final);
  console.log("PASS custom status and date agree in board, editor and Calendar after restart");
  return files;
}

const tomorrowTitle = "Cut a cover stencil";
export async function planTomorrow(p) {
  await $(p, "onboarding-next").click();
  const body = p.locator(".tiptap[contenteditable=true]").first();
  await body.click();
  await p.keyboard.insertText("Collect the blue paper first.");
  await $(p, "note-title").fill(tomorrowTitle);
  await $(p, 'save-state="saved"').waitFor();
  await p.locator("button[data-note-kind]").click();
  await $(p, 'note-type-option="task"').click();
  await $(p, "task-due").click();
  await $(p, "dp-next").click();
  await $(p, 'dp-day="1"').click();
  await p.waitForFunction(() => /\d/.test(document.querySelector("[data-task-due]")?.innerText ?? ""));
  await $(p, 'menu-nav="tasks"').click();
  await $(p, "columns-open").click();
  await $(p, "column-name").fill("At the press");
  await $(p, "column-add").click();
  await $(p, "columns-save").click();
  const lane = await p
    .locator("[data-column-title]")
    .filter({ hasText: "At the press" })
    .getAttribute("data-column-title");
  const item = p.locator('[data-tasks-lane="open"] [data-tasks-card="' + tomorrowTitle + '"]');
  const source = await item.boundingBox();
  const target = await $(p, 'column-scroll="' + lane + '"').boundingBox();
  assert.ok(source && target && target.width > 0 && target.height > 0);
  await p.mouse.move(source.x + source.width * 0.4, source.y + source.height / 2);
  await p.mouse.down();
  await p.mouse.move(target.x + target.width / 2, target.y + Math.min(target.height / 2, 100), {
    steps: 13,
  });
  const ghost = p.locator("[data-tasks-drag-ghost][data-snow-source]");
  await ghost.waitFor();
  assert.equal(await ghost.getAttribute("aria-hidden"), "true");
  await p.mouse.up();
  await p
    .locator('[data-tasks-lane="' + lane + '"] [data-tasks-card="' + tomorrowTitle + '"]')
    .waitFor();
  await ghost.waitFor({ state: "detached" });
  const saved = await unpack(await backup(p));
  const task = rows(saved, "notes").find((n) => n.title === tomorrowTitle);
  assert.equal(
    new Date(task.due_at).toLocaleDateString("en-CA", { timeZone: "Asia/Tokyo" }),
    "2027-04-01",
  );
  assert.equal(
    rows(saved, "_meta").find((n) => n.key === "task_board:v1:task:" + task.id)?.value,
    lane,
  );
  console.log(
    "PASS simulated March 31 in Tokyo, April 1 due date and pointer drag into a custom task column",
  );
  return lane;
}
export async function onNextDay(p, lane) {
  await $(p, 'task-status="' + lane + '"').waitFor();
  assert.equal(await $(p, "note-title").inputValue(), tomorrowTitle);
  await $(p, "chat-launcher").click();
  await $(p, "chat-day").click();
  const reply = $(p, 'chat-msg="assistant"');
  await reply.waitFor();
  const text = await reply.innerText();
  assert.match(text, /Today.*Apr 1/i);
  assert.ok(text.includes(tomorrowTitle));
  assert.doesNotMatch(text, /Overdue/);
  await $(p, "ai-close").click();
  await $(p, 'menu-nav="calendar"').click();
  await $(p, 'calendar-entry="' + tomorrowTitle + '"').click();
  await p.locator('[data-drawer-note-editor] [data-task-status="' + lane + '"]').waitFor();
  console.log(
    "PASS next-day browser and server restart, editor, Chat today and Calendar agree in Asia/Tokyo",
  );
}
