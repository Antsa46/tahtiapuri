import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { access, readFile, writeFile } from "node:fs/promises";
import { addPlace, setSyntheticTime } from "../support/observing.js";
import { backendPid, expectGone, launch } from "../support/electron.js";
const observation = { atUtc: "2024-03-31T00:30:00.000Z", timeZone: "Europe/Helsinki", observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 } };
async function fillObservation(page: Page) {
  await addPlace(page, "Synteettinen koepaikka"); await setSyntheticTime(page);
}
test("local sky map follows time and observer, selects an object and makes no remote requests", async ({}, info) => {
  const app = await launch(info.outputPath("data")); const pid = await backendPid(app);
  try {
    const page = await app.firstWindow();
    const requests: string[] = []; page.on("request", request => requests.push(request.url()));
    await expect(page.getByRole("status", { name: "Kartan tila", exact: true })).toContainText("Valitse havaintopaikka");
    await fillObservation(page);
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible();
    await expect(page.getByTestId("active-observation")).toContainText("2024-03-31 02:30:00");
    await page.getByRole("combobox", { name: "Kartan kohde", exact: true }).selectOption("Jupiter");
    const card = page.getByRole("region", { name: "Kohdetiedot", exact: true });
    await expect(card).toHaveAttribute("data-object-id", "Jupiter");
    await expect(card).toContainText("2024-03-31 02:30:00");
    const original = await card.textContent();
    await page.getByRole("button", { name: "+1 h", exact: true }).click();
    await expect(page.getByTestId("active-observation")).toContainText("2024-03-31 04:30:00");
    await expect(card).not.toHaveAttribute("data-object-id", "Jupiter");
    await page.getByRole("combobox", { name: "Kartan kohde", exact: true }).selectOption("Jupiter");
    await expect(card).toHaveAttribute("data-object-id", "Jupiter"); expect(await card.textContent()).not.toBe(original);
    await page.getByRole("button", { name: "Muokkaa paikkaa", exact: true }).click();
    await page.getByLabel("Leveysaste °", { exact: true }).fill("0");
    await page.getByLabel("Pituusaste °", { exact: true }).fill("0");
    await expect(page.getByTestId("active-observation")).toContainText("60° / 25°");
    await page.getByRole("button", { name: "Tallenna ja käytä paikkaa", exact: true }).click();
    await expect(page.getByTestId("active-observation")).toContainText("0° / 0°");
    await page.getByRole("searchbox", { name: "Nimi tai tunniste", exact: true }).fill("Sirius");
    const option = page.getByRole("combobox", { name: "Kartan kohde", exact: true }).locator("option").filter({ hasText: "Sirius" });
    const starId = await option.getAttribute("value"); expect(starId).toMatch(/^hyg-/);
    await page.getByRole("combobox", { name: "Kartan kohde", exact: true }).selectOption(starId!);
    await expect(card).toContainText("Sirius");
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.screenshot({ path: info.outputPath("sky-map.png"), fullPage: true });
    await page.setViewportSize({ width: 680, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("sky-map-narrow.png"), fullPage: true });
    const assets = await page.locator('script[src], link[rel="stylesheet"]').evaluateAll(nodes => nodes.map(node => node.tagName === "SCRIPT" ? (node as HTMLScriptElement).src : (node as HTMLLinkElement).href));
    expect(assets.length).toBeGreaterThan(0);
    expect([...assets, ...requests].every(url => url.startsWith("tahtiapuri://app/"))).toBe(true);
  } finally { await app.close(); }
  await expectGone(pid);
});
test("typed follow-up uses the selected body, works without a model and clears when the selection changes", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  let pid: number | undefined;
  try {
    pid = await backendPid(app);
    const page = await app.firstWindow();
    const chat = page.getByRole("region", { name: "Kysy paikalliselta mallilta" });
    const prompt = chat.getByLabel("Kysymys paikalliselle mallille");
    const ask = chat.getByRole("button", { name: "Kysy kartalta", exact: true });
    const answer = chat.getByRole("status", { name: "Jatkokysymyksen vastaus" });
    await prompt.fill("Entä kahden tunnin päästä?");
    await expect(ask).toBeDisabled();
    await fillObservation(page);
    const target = page.getByRole("combobox", { name: "Kartan kohde", exact: true });
    await target.selectOption("Jupiter");
    await expect(chat).toContainText("Jupiter");
    await prompt.fill("Entä Saturnus kahden tunnin päästä?");
    await expect(ask).toHaveCount(0);
    await expect(chat.getByRole("button", { name: "Kysy mallilta", exact: true })).toBeVisible();
    await prompt.fill("Entä kahden tunnin päästä?");
    await ask.click();
    await expect(answer).toContainText("Jupiter");
    await expect(answer).toContainText("2024-03-31 05:30:00");
    await expect(chat).not.toHaveAttribute("data-job-id", /.+/);
    await answer.screenshot({ path: info.outputPath("follow-up.png") });
    await target.selectOption("Moon");
    await expect(answer).toHaveCount(0);
    await ask.click();
    await expect(answer).toContainText("Kuu");
    await chat.getByRole("button", { name: "Näytä kartalla" }).click();
    await expect(page.getByTestId("active-observation")).toContainText("05:30:00");
    await expect(target).toHaveValue("Moon");
    await expect(answer).toHaveCount(0);
  } finally {
    try { await app.close(); }
    finally { if (pid !== undefined) await expectGone(pid); }
  }
});
test("Jupiter follow-up previews two elapsed hours across DST and updates the map only on request", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  let pid: number | undefined;
  try {
    pid = await backendPid(app);
    const page = await app.firstWindow();
    const requests: string[] = [];
    page.on("request", request => requests.push(request.url()));
    await fillObservation(page);
    const mapTime = page.getByTestId("active-observation");
    const target = page.getByRole("combobox", { name: "Kartan kohde", exact: true });
    const card = page.getByRole("region", { name: "Kohdetiedot", exact: true });
    const question = page.getByRole("button", { name: "Entä kahden tunnin päästä?", exact: true });
    const answer = page.getByRole("status", { name: "Jatkokysymyksen vastaus", exact: true });
    const show = page.getByRole("button", { name: "Näytä kartalla", exact: true });

    await expect(mapTime).toContainText("2024-03-31 02:30:00");
    await target.selectOption("Jupiter");
    await expect(card).toHaveAttribute("data-object-id", "Jupiter");
    await question.click();
    await expect(answer).toContainText("Jupiter");
    await expect(answer).toContainText("2024-03-31 05:30:00");
    await expect(answer).toContainText("Korkeus");
    await expect(mapTime).toContainText("2024-03-31 02:30:00");
    await expect(card).toContainText("2024-03-31 02:30:00");

    await show.click();
    await expect(mapTime).toContainText("2024-03-31 05:30:00");
    await expect(card).toContainText("2024-03-31 05:30:00");
    await expect(card).toHaveAttribute("data-object-id", "Jupiter");
    await expect(target).toHaveValue("Jupiter");

    await question.click();
    await expect(answer).toContainText("2024-03-31 07:30:00");
    await page.getByRole("button", { name: "+1 h", exact: true }).press("Enter");
    await expect(mapTime).toContainText("2024-03-31 06:30:00");
    await expect(answer).toHaveCount(0);
    await expect(show).toHaveCount(0);
    expect(requests.filter(url => !url.startsWith("tahtiapuri://app/"))).toEqual([]);
  } finally {
    try { await app.close(); }
    finally { if (pid !== undefined) await expectGone(pid); }
  }
});
for (const action of ["cancel", "switch-place"] as const) {
  test("a held follow-up cannot replace the map after " + action, async ({}, info) => {
    const data = info.outputPath("data");
    const app = await launch(data, "observing-sky-hold");
    let pid: number | undefined;
    try {
      pid = await backendPid(app);
      const page = await app.firstWindow();
      await addPlace(page, "Synteettinen B", "70", "20");
      await fillObservation(page);
      const target = page.getByRole("combobox", { name: "Kartan kohde", exact: true });
      const card = page.getByRole("region", { name: "Kohdetiedot", exact: true });
      const question = page.getByRole("button", { name: "Entä kahden tunnin päästä?" });
      const answer = page.getByRole("status", { name: "Jatkokysymyksen vastaus" });
      const map = page.getByTestId("active-observation");
      await expect(map).toContainText("02:30:00");
      await target.selectOption("Jupiter");
      await question.click();
      await expect.poll(() => access(join(data, "follow-up-held")).then(() => true, () => false)).toBe(true);
      if (action === "cancel") {
        await page.getByRole("button", { name: "Peru kysymys" }).click();
      } else {
        await page.getByRole("combobox", { name: "Tallennettu havaintopaikka" }).selectOption({ label: "Synteettinen B" });
        await expect(page.getByRole("status", { name: "Paikkojen tila" })).toContainText("Synteettinen B");
      }
      await writeFile(join(data, "release-follow-up"), "synthetic");
      await expect(target).toBeEnabled();
      expect(await readFile(join(data, "follow-up-returned"), "utf8")).toBe("Jupiter +2h");
      await expect(answer).toHaveCount(0);
      await expect(map).toContainText("02:30:00");
      if (action === "switch-place") {
        await expect(map).toContainText("Synteettinen B");
        await expect(card).not.toHaveAttribute("data-object-id", "Jupiter");
        return;
      }
      await expect(target).toHaveValue("Jupiter");
      await question.click();
      await expect(answer).toContainText("05:30:00");
      await page.getByRole("button", { name: "Näytä kartalla", exact: true }).click();
      await expect(map).toContainText("05:30:00");
      await expect(card).not.toHaveAttribute("data-object-id", "Jupiter");
      await expect(page.getByText(/Kartta päivittyi, mutta kohdetta/)).toBeVisible();
      await target.selectOption("Moon");
      await question.click();
      await expect(answer).toContainText("Kuu");
      await expect(answer).toContainText("07:30:00");
    } finally {
      try { await app.close(); }
      finally { if (pid !== undefined) await expectGone(pid); }
    }
  });
}
test("asterism lines follow Dubhe and Merak across time and place without taking clicks", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  let pid: number | undefined;
  try {
    pid = await backendPid(app);
    const page = await app.firstWindow();
    const requests: string[] = [];
    page.on("request", r => requests.push(r.url()));
    await fillObservation(page);
    const chart = page.getByRole("img", { name: /^Taivaskartta:/ });
    const toggle = page.getByRole("checkbox", { name: "Otava", exact: true });
    await expect(toggle).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Orionin vyö" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Kesäkolmio" })).toBeChecked();
    async function checkPointerStars(input: typeof observation) {
      const pair = await page.evaluate(async request => {
        const result = await window.tahtiapuri.sky!.snapshot(request);
        if (!result.ok) throw new Error("Missing observation");
        const { objects } = result.snapshot;
        function position(name: string) {
          const star = objects.find(o => o.name === name);
          if (!star || star.horizontal.altitudeDeg < 0 || star.horizontal.azimuthDeg === null) throw new Error(name);
          const r = (90 - star.horizontal.altitudeDeg) / 90 * 346;
          const a = star.horizontal.azimuthDeg * Math.PI / 180;
          return { x: 400 - r * Math.sin(a), y: 400 - r * Math.cos(a) };
        }
        return { a: position("Dubhe"), b: position("Merak") };
      }, input);
      // Sample along the middle of the expected segment, away from either star.
      const strip = () => chart.evaluate((node, { a, b }) => {
        const canvas = node as HTMLCanvasElement;
        const ctx = canvas.getContext("2d")!, scale = canvas.width / 800;
        return Array.from({ length: 7 }, (_, i) => {
          const t = (i + 2) / 10;
          const x = Math.floor((a.x + t * (b.x - a.x)) * scale);
          const y = Math.floor((a.y + t * (b.y - a.y)) * scale);
          const pixels = ctx.getImageData(x - 1, y - 1, 3, 3).data;
          return pixels.reduce((sum, channel) => sum + channel, 0);
        });
      }, pair);
      // Allow rasterization differences. At least five samples must change by
      // more than one bright line pixel in both directions.
      const brighter = (on: number[], off: number[]) => on.filter((value, i) => value - off[i]! > 350).length;
      const on = await strip();
      await toggle.uncheck();
      await expect.poll(async () => brighter(on, await strip())).toBeGreaterThanOrEqual(5);
      const off = await strip();
      await toggle.check();
      await expect.poll(async () => brighter(await strip(), off)).toBeGreaterThanOrEqual(5);
      return pair.a;
    }
    const initial = await checkPointerStars(observation);
    await page.getByRole("button", { name: "+1 h", exact: true }).click();
    await expect(page.getByTestId("active-observation")).toContainText("04:30:00");
    const later = { ...observation, atUtc: "2024-03-31T01:30:00.000Z" };
    const shifted = await checkPointerStars(later);
    expect(shifted).not.toEqual(initial);
    await addPlace(page, "Synteettinen B", "70", "20");
    await expect(page.getByTestId("active-observation")).toContainText("70° / 20°");
    const target = await checkPointerStars({ ...later, observer: { latitudeDeg: 70, longitudeDeg: 20, elevationMeters: 0 } });
    expect(target).not.toEqual(shifted);
    await chart.scrollIntoViewIfNeeded();
    const box = await chart.boundingBox();
    if (!box) throw new Error("No chart");
    await chart.click({ position: { x: target.x / 800 * box.width, y: target.y / 800 * box.height } });
    const card = page.getByRole("region", { name: "Kohdetiedot", exact: true });
    await expect(card).toHaveAttribute("data-object-id", "hyg-53905");
    await expect(card.getByRole("heading")).toHaveText("Dubhe");
    await expect(card).toContainText("04:30:00");
    await page.getByRole("group", { name: "Tähtikuvioiden viivat" }).locator("..").screenshot({ path: info.outputPath("asterisms.png") });
    expect(requests.every(url => url.startsWith("tahtiapuri://app/"))).toBe(true);
  } finally {
    try { await app.close(); }
    finally { if (pid !== undefined) await expectGone(pid); }
  }
});
test("canvas hit selection resolves to the backend object and chart context", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  try {
    const page = await app.firstWindow(); await fillObservation(page);
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible();
    const target = await page.evaluate(async input => {
      const result = await window.tahtiapuri.sky!.snapshot(input); if (!result.ok) throw new Error("No snapshot");
      const points = result.snapshot.objects.filter(o => o.horizontal.altitudeDeg >= 0 && o.horizontal.azimuthDeg !== null).map(object => {
        const radius = (90 - object.horizontal.altitudeDeg) / 90 * 346, angle = object.horizontal.azimuthDeg! * Math.PI / 180;
        return { id: object.id, x: 400 - radius * Math.sin(angle), y: 400 - radius * Math.cos(angle), object };
      });
      const target = [...points].sort((a, b) => (a.object.magnitude.value ?? 6) - (b.object.magnitude.value ?? 6)).find(p => p.object.horizontal.altitudeDeg > 5 && p.object.horizontal.altitudeDeg < 85 && points.every(other => other.id === p.id || Math.hypot(other.x - p.x, other.y - p.y) > 8));
      if (!target) throw new Error("Missing isolated synthetic target");
      return { id: target.id, x: target.x, y: target.y };
    }, observation);
    const canvas = page.getByRole("img", { name: /^Taivaskartta:/ });
    await canvas.scrollIntoViewIfNeeded(); const box = await canvas.boundingBox(); if (!box) throw new Error("No canvas bounds");
    await canvas.click({ position: { x: target.x / 800 * box.width, y: target.y / 800 * box.height } });
    await expect(page.getByRole("region", { name: "Kohdetiedot", exact: true })).toHaveAttribute("data-object-id", target.id);
  } finally { await app.close(); }
});
test("invalid DST wall time is visible and missing catalogue leaves the UI usable", async ({}, info) => {
  const app = await launch(info.outputPath("data"), "sky-no-catalog");
  try {
    const page = await app.firstWindow(); await fillObservation(page);
    await expect(page.getByRole("alert")).toContainText("Paikallinen tähtiaineisto puuttuu");
    await expect(page.getByRole("status", { name: "Yhteyden tila", exact: true })).toHaveText("Yhteys toimii");
    await page.getByLabel("Paikallinen aika", { exact: true }).fill("2024-03-31T03:30");
    await page.getByRole("button", { name: "Näytä taivas", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Kesäajan siirtymään");
    await page.getByRole("button", { name: "Tarkista yhteys uudelleen" }).click();
    await expect(page.getByRole("status", { name: "Yhteyden tila", exact: true })).toHaveText("Yhteys toimii");
  } finally { await app.close(); }
});
test("sky IPC denies extra keys, arbitrary paths, foreign windows", async ({}, info) => {
  const app = await launch(info.outputPath("data"), "probe");
  try {
    const page = await app.firstWindow();
    const denied = await page.evaluate(async input => {
      const probe = (window as unknown as { probe: { skySnapshot(...args: unknown[]): Promise<unknown>; skySelect(...args: unknown[]): Promise<unknown> } }).probe;
      const outcomes: string[] = [];
      for (const args of [[], [input, "extra"], [{ ...input, catalogPath: "outside" }], [{ ...input, observer: { ...input.observer, url: "https://invalid.test" } }]]) {
        outcomes.push(await probe.skySnapshot(...args).then(() => "allowed", () => "denied"));
      }
      outcomes.push(await probe.skySelect({ observation: input, objectId: "../../outside" }).then(() => "allowed", () => "denied"));
      return outcomes;
    }, observation);
    expect(denied).toEqual(Array(5).fill("denied"));
    const foreign = await app.evaluate(async ({ BrowserWindow }, input) => {
      const owner = BrowserWindow.getAllWindows()[0]!;
      const other = new BrowserWindow({ show: false, webPreferences: { session: owner.webContents.session, preload: input.preload, sandbox: true, contextIsolation: true, nodeIntegration: false } });
      try { await other.loadURL("tahtiapuri://app/index.html"); return await other.webContents.executeJavaScript("window.probe.skySnapshot(" + JSON.stringify(input.observation) + ").then(() => 'allowed', () => 'denied')"); }
      finally { other.destroy(); }
    }, { observation, preload: join(process.cwd(), ".artifacts/tests/e2e-build/probe-preload.cjs") });
    expect(foreign).toBe("denied");
    const concurrent = await page.evaluate(async input => {
      const results = await Promise.all([window.tahtiapuri.sky!.snapshot(input), window.tahtiapuri.sky!.snapshot(input)]);
      return results.map(r => r.ok ? "ready" : r.code).sort();
    }, observation);
    expect(concurrent).toEqual(["BUSY", "ready"]);
    await page.getByRole("button", { name: "Tarkista yhteys uudelleen" }).click();
    await expect(page.getByRole("status", { name: "Yhteyden tila", exact: true })).toHaveText("Yhteys toimii");
  } finally { await app.close(); }
});

test("unavailable canvas reports a drawing error while the keyboard catalogue remains usable", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState("load");
    await expect(page.getByRole("status", { name: "Yhteyden tila", exact: true })).toHaveText("Yhteys toimii");
    await expect(page.getByRole("status", { name: "Paikkojen tila", exact: true })).toHaveText("Valitse havaintopaikka tai tallenna uusi.");
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext; });
    await page.reload();
    await expect(page.getByRole("status", { name: "Paikkojen tila", exact: true })).toHaveText("Valitse havaintopaikka tai tallenna uusi.");
    await expect(page.getByRole("alert").filter({ hasText: "Karttaa ei voitu piirtää" })).toContainText("Karttaa ei voitu piirtää");
    await fillObservation(page);
    await page.getByRole("combobox", { name: "Kartan kohde", exact: true }).selectOption("Jupiter");
    await expect(page.getByRole("region", { name: "Kohdetiedot", exact: true })).toHaveAttribute("data-object-id", "Jupiter");
  } finally { await app.close(); }
});

test("drawing failure after initialization preserves the catalogue and selected object card", async ({}, info) => {
  const app = await launch(info.outputPath("data"));
  try {
    const page = await app.firstWindow();
    await page.evaluate(() => { CanvasRenderingContext2D.prototype.arc = () => { throw new Error("synthetic canvas loss"); }; });
    await fillObservation(page);
    await expect(page.getByRole("alert")).toContainText("Karttaa ei voitu piirtää");
    await page.getByRole("combobox", { name: "Kartan kohde", exact: true }).selectOption("Jupiter");
    await expect(page.getByRole("region", { name: "Kohdetiedot", exact: true })).toHaveAttribute("data-object-id", "Jupiter");
  } finally { await app.close(); }
});
