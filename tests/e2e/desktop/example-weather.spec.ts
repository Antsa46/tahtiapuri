import { expect, test, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { launch, backendPid, expectGone } from "../support/electron.js";
import { addPlace } from "../support/observing.js";

async function session(data: string, scenario: string, run: (page: Page) => Promise<void>) {
  const app = await launch(data, scenario);
  let pid: number | undefined;
  try {
    pid = await backendPid(app);
    const page = await app.firstWindow();
    await expect(page.getByRole("status", { name: "Yhteyden tila", exact: true })).toHaveText("Yhteys toimii");
    await run(page);
    await expect(page.getByLabel("Salli Codex/MCP-kehitysyhteys")).not.toBeChecked();
  } finally {
    try { await app.close(); }
    finally { if (pid) await expectGone(pid); }
  }
}

test("manual example forecasts remain local, per place and absent from ordinary composition", async ({}, info) => {
  const data = info.outputPath("data");
  await session(data, "example-weather", async page => {
    const view = page.getByTestId("example-weather");
    const refresh = view.getByRole("button", { name: "Päivitä esimerkkisää" });
    await expect(view.getByRole("checkbox")).not.toBeChecked();
    await expect(refresh).toBeDisabled();
    await addPlace(page);
    await expect(view).toContainText("Ennustetta ei ole.");
    await refresh.click();
    await expect(view).toContainText("Esimerkkisää päivitetty.");
    await expect(view.getByText("0 %", { exact: true })).toBeVisible();
    await addPlace(page, "Synteettinen B", "70", "20");
    await expect(view).toContainText("Ennustetta ei ole.");
    await refresh.click();
    await expect(view).toContainText("80 %");
    await page.getByLabel("Tallennettu havaintopaikka").selectOption({ label: "Synteettinen A" });
    await expect(view).toContainText("Ennuste välimuistista.");
    await expect(view.getByText("0 %", { exact: true })).toBeVisible();
  });
  const file = join(data, "observing", "example-weather.json");
  const saved = await readFile(file);
  await session(data, "expired-weather", async page => {
    const view = page.getByTestId("example-weather");
    await expect(view).toContainText("Ennuste välimuistista.");
    await expect(view).toContainText("Ennuste on vanhentunut.");
    await expect(view).toContainText("3 h 57 min");
    await expect(view).toContainText("19:00:00 UTC");
    await view.getByRole("button").click();
    await expect(view).toContainText("aikakatkaistiin");
    await expect(view.getByText("0 %", { exact: true })).toBeVisible();
    await expect(view).toContainText("Ennuste on vanhentunut.");
    await view.screenshot({ path: info.outputPath("example-weather.png") });
  });
  await session(data, "normal", async page => {
    await expect(page.getByTestId("active-observation")).toContainText("Synteettinen A");
    await expect(page.getByTestId("example-weather")).toHaveCount(0);
    const result = await page.evaluate(() => window.tahtiapuri.observing!.weather({ action: "refresh", expectedRevision: 3 }));
    expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
  });
  expect(await readFile(file)).toEqual(saved);
});

test("automatic mode waits for restart and a corrupt weather file never hides the map", async ({}, info) => {
  const data = info.outputPath("data");
  await session(data, "example-weather", async page => {
    await addPlace(page);
    const view = page.getByTestId("example-weather");
    await view.getByRole("checkbox").click();
    await expect(view.getByRole("checkbox")).toBeChecked();
    await expect(view).toContainText("Ennustetta ei ole.");
  });
  await session(data, "example-weather", async page => {
    const view = page.getByTestId("example-weather");
    await expect(view).toContainText("Esimerkkisää päivitetty.");
    await expect(view.getByRole("checkbox")).toBeChecked();
    await expect(view.getByText("0 %", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Muokkaa paikkaa" }).click();
    await page.getByLabel("Leveysaste °").fill("70");
    await page.getByLabel("Pituusaste °").fill("20");
    await page.getByRole("button", { name: "Tallenna ja käytä paikkaa" }).click();
    await expect(view).toContainText("Ennustetta ei ole.");
  });
  const file = join(data, "observing", "example-weather.json");
  await writeFile(file, "{broken");
  await session(data, "example-weather", async page => {
    await expect(page.getByTestId("example-weather")).toContainText("Esimerkkisää ei ole saatavilla.");
    await expect(page.getByTestId("example-weather")).toContainText("Tallennettua hakutapaa ei voitu varmistaa");
    await expect(page.getByTestId("example-weather").getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByTestId("active-observation")).toContainText("70° / 20°");
  });
  expect(await readFile(file, "utf8")).toBe("{broken");
});
