const { test: base, expect, chromium } = require("@playwright/test");
const password = (r) =>
  process.env[r.toUpperCase() + "_PASSWORD"] || r + "-local";
const test = base.extend({
  freshPage: async ({}, use) => {
    const launchOptions = process.env.CHROMIUM_PATH
      ? {
          executablePath: process.env.CHROMIUM_PATH,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--no-zygote",
            "--single-process",
            "--disable-dev-shm-usage",
          ],
        }
      : {};
    const browser = await chromium.launch({ headless: true, ...launchOptions });
    try {
      const page = await browser.newPage({
        baseURL: process.env.BASE_URL || "http://127.0.0.1:3000",
        viewport: { width: 1280, height: 880 },
      });
      await use(page);
    } finally {
      await browser.close().catch(() => {});
    }
  },
});
async function login(page, role, id) {
  await page.goto("/");
  if (role === "director")
    await page.screenshot({
      path: "evidence/browser-login.png",
      fullPage: true,
    });
  await page
    .getByRole("combobox", { name: "Desk", exact: true })
    .selectOption(role);
  await page.getByLabel("Access phrase").fill(password(role));
  await page.getByLabel("Show identifier").fill(id);
  await page.getByRole("button", { name: "Enter studio" }).click();
  await expect(
    page.getByRole("heading", { name: "Stage lattice" }),
  ).toBeVisible();
}
const show = "browser-" + Date.now().toString(36);
test.describe.configure({ mode: "serial" });
test("director opens, previews, plans and queues", async ({
  freshPage: page,
}) => {
  await login(page, "director", show);
  await page.getByRole("button", { name: "Open certified show" }).click();
  await expect(page.getByRole("status")).toContainText("Accepted");
  await page.getByRole("button", { name: "Calculate continuation" }).click();
  await expect(page.getByText("Recommended next target")).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByText("Legal realised frame")).toBeVisible();
  await page.getByRole("button", { name: "Queue frame" }).click();
  await expect(
    page.getByRole("heading", { name: "Pending instruction" }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "evidence/browser-director.png",
    fullPage: true,
  });
});
test("operator receives pending instruction and records a stall", async ({
  freshPage: page,
}) => {
  await login(page, "operator", show);
  await expect(
    page.getByRole("heading", { name: "Pending instruction" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stall A", exact: true }).click();
  await expect(page.getByText("Consumed", { exact: true })).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "evidence/browser-operator.png",
    fullPage: true,
  });
});
test("critic inspects historical state and lighting evidence at mobile width", async ({
  freshPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "critic", show);
  await page.getByRole("button", { name: "Evidence", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Journal & publication" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "v2", exact: true }).click();
  await expect(
    page.getByText("Historical version 2.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Lighting lab", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Lighting laboratory" }),
  ).toBeVisible();
  await expect(
    page.getByText("Selected: logistic", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("A moves from mark 0", { exact: false }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "evidence/browser-critic-mobile.png",
    fullPage: true,
  });
});
