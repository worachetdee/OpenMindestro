import assert from "node:assert/strict";
import { $, settings, closeSettings } from "./files.mjs";
export async function reminders(p) {
  const bell = $(p, "bell-open");
  await p.locator("[data-bell-dot=warn]").waitFor();
  await bell.click();
  await $(p, "bell-panel").waitFor();
  const text = await $(p, "bell-panel").innerText();
  assert.match(text, /Renew permit/);
  assert.match(text, /Label pickup/);
  assert.doesNotMatch(text, /errand/);
  await p.locator("[data-reminder=permit] [data-reminder-dismiss]").click();
  await p.locator("[data-reminder=permit]").waitFor({ state: "hidden" });
  await p.locator("[data-reminder=invoice] button").first().click();
  await p.waitForFunction(
    () => document.querySelector("textarea[data-note-title]")?.value === "Send invoice",
  );
  await p.reload();
  await bell.click();
  await p.locator("[data-reminder=invoice]").waitFor();
  assert.equal(await p.locator("[data-reminder=permit]").count(), 0);
  await p.keyboard.press("Escape");
  await $(p, "bell-panel").waitFor({ state: "hidden" });
  await settings(p, "apps");
  await $(p, "reminders").click();
  await closeSettings(p);
  await bell.click();
  await p.getByText("Reminders are off.", { exact: false }).waitFor();
  await p.keyboard.press("Escape");
  await settings(p, "apps");
  await $(p, "reminders").click();
  await closeSettings(p);
  console.log("PASS reminder feed, dismiss, reopen, follow task and toggle");
}

export async function navigation(p) {
  const go = async (dest) => p.goto(new URL(dest, p.url()).href);
  await $(p, "search-open").click();
  const search = $(p, "search-palette");
  await search.fill("#riverwalk");
  await p.locator("[data-search-result]:not([data-search-command])").first().waitFor();
  assert.equal(await p.locator("[data-search-result]:not([data-search-command])").count(), 2);
  await search.fill("type:task river");
  await p.getByRole("option", { name: /Light on the river/ }).waitFor();
  await search.press("Enter");
  const input = p.locator("textarea[data-note-title]").first();
  await p.waitForFunction(
    () => document.querySelector("textarea[data-note-title]")?.value === "Light on the river",
  );
  await input.press("Control+k");
  await search.waitFor();
  assert.ok(await search.evaluate((el) => document.activeElement === el));
  await search.fill("keyboard shortcuts");
  await search.press("Enter");
  await $(p, 'settings-pane="shortcuts"').waitFor();
  await p.keyboard.press("Escape");
  await $(p, "settings-dialog").waitFor({ state: "hidden" });
  await input.press("Control+Shift+g");
  await $(p, 'quickadd-kind="goal"').waitFor();
  await $(p, "quickadd").fill("Finish the evening cards");
  await $(p, "quickadd").press("Enter");
  await $(p, "quickadd").waitFor({ state: "hidden" });
  await go("/goals");
  await $(p, 'tasks-filter-now="goals"').waitFor();
  await p.locator('[data-tasks-card="Finish the evening cards"]').first().waitFor();
  assert.equal(await p.locator('[data-tasks-card="Light on the river"]').count(), 0);
  for (const [href, selector] of [
    ["/templates", "template-modal"],
    ["/notifications", "bell-panel"],
    ["/review", "workspace-review"],
    ["/sparks", "manual-spark"],
    ["/search", "search-overlay"],
    ["/trash", 'settings-pane="trash"'],
  ]) {
    await go(href);
    await $(p, selector).waitFor();
  }
  await go("/settings/unrecognized");
  await $(p, 'settings-pane="general"').waitFor();
  console.log(
    "PASS tag and type filters, command search, keyboard focus, goal capture, deep links and stale destination",
  );
}
