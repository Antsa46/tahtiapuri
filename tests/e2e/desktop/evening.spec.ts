import { expect, test } from "@playwright/test";
import { backendPid, expectGone, launch } from "../support/electron.js";
import { addPlace } from "../support/observing.js";

test("the local map and clock work without a model and retire the first briefing on change", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  let pid: number | undefined;
  try {
    pid = await backendPid(app);
    const page = await app.firstWindow();
    await expect(page.getByRole("status", { name: "Yhteyden tila", exact: true })).toHaveText("Yhteys toimii");
    await page.clock.setFixedTime(new Date("2024-03-31T00:30:00Z"));
    const overview = page.getByTestId("evening-overview");
    await expect(overview).toHaveCount(0);
    await addPlace(page);
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible();
    await expect(page.getByTestId("active-observation")).toContainText("2024-03-31 02:30:00");
    await expect(overview).toContainText("Synteettinen A");
    await expect(overview).toContainText("Sääennustetta ei ole saatavilla.");
    await expect(overview).toContainText("Paikallinen malli ei ole käytettävissä");
    await expect(overview.getByTestId("evening-time")).toHaveAttribute("datetime", "2024-03-31T18:00:00.000Z");
    await page.getByRole("combobox", { name: "Kartan kohde", exact: true }).selectOption("Jupiter");
    await expect(page.getByRole("region", { name: "Kohdetiedot" })).toHaveAttribute("data-object-id", "Jupiter");
    await page.getByRole("button", { name: "+1 h", exact: true }).click();
    await expect(page.getByTestId("active-observation")).toContainText("2024-03-31 04:30:00");
    await expect(overview).toHaveCount(0);
    await expect(page.getByLabel("Salli Codex/MCP-kehitysyhteys")).not.toBeChecked();
  } finally {
    await app.close();
    if (pid) await expectGone(pid);
  }
});
