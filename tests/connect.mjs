import assert from "node:assert/strict";
import { $, rows, unpack, backup } from "./files.mjs";

export async function connect(p) {
  await $(p, 'workspace-activity="ready"').click();
  await $(p, "review-toggle").click();
  await $(p, 'workspace-activity="paused"').waitFor();
  await $(p, "review-toggle").click();
  await $(p, 'workspace-activity="ready"').waitFor();
  await $(p, 'review-tab="related"').click();
  await $(p, "review-link").waitFor();
  const connection = await $(p, "review-connection").innerText();
  assert.match(connection, /Shared words/);
  await $(p, "review-link").click();
  await p
    .locator('[data-workspace-review] [role="status"]')
    .filter({ hasText: "Link added" })
    .waitFor();
  await p.locator("[data-review-link]").waitFor({ state: "hidden" });
  console.log("PASS local Review, pause, resume and version-checked wiki link");
  await $(p, "review-explore").click();
  const sources = await p
    .locator("[data-spark-source]")
    .evaluateAll((nodes) => nodes.map((n) => n.value));
  assert.equal(new Set(sources).size, 2);
  await $(p, "spark-title").fill("Light on the river");
  await $(p, "spark-idea").fill("Invite artists to hang lanterns along the footbridge.");
  await $(p, "spark-save").click();
  await $(p, 'note-links="sources"').waitFor();
  assert.equal(await $(p, "note-title").inputValue(), "Light on the river");
  assert.equal(await p.locator("[data-note-links=sources] button").count(), 2);
  const packet = await unpack(await backup(p));
  assert.equal(rows(packet, "notes").length, 3);
  assert.equal(rows(packet, "links").length, 1);
  assert.deepEqual(
    rows(packet, "source_links")
      .map((n) => n.source_id)
      .sort(),
    sources.sort(),
  );
  assert.ok(rows(packet, "source_links").every((r) => r.relation === "spark"));
  await $(p, 'workspace-activity="ready"').click();
  await $(p, 'review-tab="related"').click();
  await $(p, "review-dismiss").click();
  await $(p, "review-connection").waitFor({ state: "hidden" });
  await $(p, "review-close").click();
  await p.reload();
  await $(p, 'note-links="sources"').waitFor();
  await $(p, 'workspace-activity="ready"').click();
  await $(p, 'review-tab="related"').click();
  assert.equal(await p.locator("[data-review-connection]").count(), 0);
  await $(p, "review-close").click();
  console.log("PASS Spark with two stable source links, retained work and persistent dismissal");
}
