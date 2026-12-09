const { chromium, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const base = process.env.SHOPINTEL_TEST_URL || "http://127.0.0.1:8002";
  const output =
    process.env.SHOPINTEL_TEST_OUTPUT || path.resolve("test-results");
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.SHOPINTEL_BROWSER || undefined,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const results = [];
  async function scan(name) {
    await page.waitForLoadState("networkidle");
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    results.push({ name, violations: result.violations });
    await page.screenshot({ path: path.join(output, name + ".png") });
  }
  for (const [route, name] of [
    ["/", "store"],
    ["/products", "catalog"],
    ["/products/1", "product"],
    ["/user/login", "sign-in"],
  ]) {
    await page.goto(base + route);
    await scan(name);
  }
  await page.goto(base + "/admin/login");
  await page.getByLabel("Username", { exact: true }).fill("admin");
  await page.getByLabel("Password", { exact: true }).fill("admin");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await scan("dashboard");
  await page.goto(base + "/admin/products");
  await page.getByRole("button", { name: "Add product", exact: true }).click();
  await scan("product-form");
  await page.keyboard.press("Escape");
  await page.goto(base + "/admin/dashboard");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await scan("dark-mobile-dashboard");
  fs.writeFileSync(
    path.join(output, "accessibility.json"),
    JSON.stringify(results, null, 2),
  );
  for (const result of results) {
    console.log(
      result.name,
      result.violations.map((v) => v.id),
    );
    expect(result.violations, result.name).toEqual([]);
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
