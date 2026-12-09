// Uses a disposable, locally seeded server. Do not point at a production store.
const { chromium, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.SHOPINTEL_TEST_URL || "http://127.0.0.1:8002";
const output =
  process.env.SHOPINTEL_TEST_OUTPUT || path.resolve("test-results");
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.SHOPINTEL_BROWSER || undefined,
    args: ["--no-sandbox"],
  });
  const results = [],
    errors = [];
  async function check(name, fn) {
    await fn();
    results.push(name);
    console.log("PASS " + name);
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => errors.push(err.message));
  async function open(route) {
    await page.goto(base + route);
    await page.waitForLoadState("networkidle");
  }
  await check("Customer sign-in returns to the requested page", async () => {
    await open("/orders");
    await expect(page).toHaveURL(/\/user\/login$/);
    await page
      .getByLabel("Email address", { exact: true })
      .fill("demo@shopintel.test");
    await page.getByLabel("Password", { exact: true }).fill("DemoShop123!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(
      page.getByRole("heading", { name: "Your orders", exact: true }),
    ).toBeVisible();
  });
  await check("Search and filter inputs follow the URL", async () => {
    await open("/products?search=phone&min_price=1000&brand=Apple");
    await expect(
      page.getByRole("textbox", { name: "Search products", exact: true }),
    ).toHaveValue("phone");
    await expect(
      page.getByRole("spinbutton", { name: "Minimum price" }),
    ).toHaveValue("1000");
    await page
      .locator(".s-filter-chips button")
      .filter({ hasText: "Apple" })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Filter brand" }),
    ).toHaveValue("");
    await page.getByRole("button", { name: "Reset all", exact: true }).click();
    await expect(
      page.getByRole("spinbutton", { name: "Minimum price" }),
    ).toHaveValue("");
    await expect(
      page.getByRole("textbox", { name: "Search products", exact: true }),
    ).toHaveValue("");
    await page
      .getByRole("textbox", { name: "Search products", exact: true })
      .fill("Samsung");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Results for “Samsung”" }),
    ).toBeVisible();
  });
  await check("Failed catalog requests can be retried", async () => {
    let failed = false;
    await page.route("**/api/products?limit=12*", async (route) => {
      if (!failed) {
        failed = true;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: '{"detail":"Temporary test failure"}',
        });
      } else await route.continue();
    });
    await open("/products");
    await expect(page.getByText("Temporary test failure")).toBeVisible();
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.locator(".s-product-card").first()).toBeVisible();
    await page.unroute("**/api/products?limit=12*");
  });
  await check("Broken product photos have an accessible fallback", async () => {
    await page.route("**/products/*.webp", (route) => route.abort());
    await open("/products/1");
    await expect(page.locator(".image-fallback").first()).toBeVisible();
    await page.unroute("**/products/*.webp");
  });
  const adminContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const admin = await adminContext.newPage();
  admin.on("pageerror", (err) => errors.push(err.message));
  await admin.goto(base + "/admin/login");
  await admin.getByLabel("Username", { exact: true }).fill("admin");
  await admin.getByLabel("Password", { exact: true }).fill("admin");
  await admin.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(admin).toHaveURL(/\/admin\/dashboard$/);
  const name = "QA Notebook " + Date.now();
  let productId;
  await check(
    "Product dialog traps focus and returns it on close",
    async () => {
      await admin.goto(base + "/admin/products");
      const add = admin.getByRole("button", {
        name: "Add product",
        exact: true,
      });
      await add.click();
      const dialog = admin.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await admin.keyboard.press("Shift+Tab");
      await expect(
        dialog.getByRole("button", { name: "Save product" }),
      ).toBeFocused();
      await admin.keyboard.press("Tab");
      await expect(
        dialog.getByRole("button", { name: "Close dialog" }),
      ).toBeFocused();
      await admin.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(add).toBeFocused();
    },
  );
  await check(
    "Products can be created with readable specifications",
    async () => {
      await admin
        .getByRole("button", { name: "Add product", exact: true })
        .click();
      const dialog = admin.getByRole("dialog");
      await dialog.getByLabel("Product name", { exact: true }).fill(name);
      await dialog
        .getByLabel("SKU / product code", { exact: true })
        .fill("QA-" + Date.now());
      await dialog.getByLabel("Brand", { exact: true }).fill("QA");
      await dialog
        .getByLabel("Category", { exact: true })
        .selectOption({ label: "Books" });
      await dialog
        .getByLabel("Original price (₹)", { exact: true })
        .fill("1000");
      await dialog.getByLabel("Selling price (₹)", { exact: true }).fill("900");
      await dialog.getByLabel("Stock quantity", { exact: true }).fill("10");
      const existing = await (
        await admin.request.get(base + "/api/products/1")
      ).json();
      await dialog
        .getByLabel("Main photograph URL", { exact: true })
        .fill(existing.image);
      await dialog
        .getByLabel("Specification name 1", { exact: true })
        .fill("Material");
      await dialog
        .getByLabel("Specification value 1", { exact: true })
        .fill("Paper");
      await dialog
        .getByRole("button", { name: "Add specification", exact: true })
        .click();
      await dialog
        .getByLabel("Specification name 2", { exact: true })
        .fill("Material");
      await dialog
        .getByLabel("Specification value 2", { exact: true })
        .fill("A5");
      await dialog
        .getByRole("button", { name: "Save product", exact: true })
        .click();
      await expect(
        admin.getByText("Use a different name for each specification.", {
          exact: true,
        }),
      ).toBeVisible();
      await dialog
        .getByLabel("Specification name 2", { exact: true })
        .fill("Size");
      const saved = admin.waitForResponse(
        (r) =>
          r.url() === base + "/api/products" && r.request().method() === "POST",
      );
      await dialog
        .getByRole("button", { name: "Save product", exact: true })
        .click();
      const response = await saved;
      expect(response.status()).toBe(201);
      productId = (await response.json()).id;
      await expect(dialog).not.toBeVisible();
      const product = await (
        await admin.request.get(base + "/api/products/" + productId)
      ).json();
      expect(product.specifications).toEqual({ Material: "Paper", Size: "A5" });
    },
  );
  await check("Wishlist saves and removes the selected product", async () => {
    await open("/products/" + productId);
    await page
      .getByRole("button", { name: "Save product to wishlist", exact: true })
      .click();
    await expect(
      page.getByText("Saved to your wishlist", { exact: true }),
    ).toBeVisible();
    await open("/wishlist");
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
    await page
      .getByRole("button", {
        name: "Remove " + name + " from wishlist",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("link", { name, exact: true }),
    ).not.toBeVisible();
  });
  await check(
    "Cart, coupon, checkout, receipt and order cancellation",
    async () => {
      await open("/products/" + productId);
      await page.getByRole("button", { name: "Increase quantity" }).click();
      await page
        .getByRole("button", { name: "Add to bag", exact: true })
        .click();
      await expect(
        page.getByText(name + " added to your bag", { exact: true }),
      ).toBeVisible();
      await open("/cart");
      await page
        .getByLabel("Have a coupon?", { exact: true })
        .fill("WELCOME10");
      await page.getByRole("button", { name: "Apply", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Remove coupon", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("link", { name: "Continue to checkout", exact: true })
        .click();
      const savedAddress = page.getByLabel("Use a saved address", {
        exact: true,
      });
      await savedAddress.selectOption({ index: 1 });
      await savedAddress.selectOption("");
      await expect(
        page.getByLabel("House / building", { exact: true }),
      ).toHaveValue("");
      const fields = {
        "Full name": "Test Customer",
        "Mobile number": "9876543210",
        "Email address": "test@example.test",
        "House / building": "12",
        "Street / locality": "Test Road",
        City: "Hyderabad",
        State: "Telangana",
        "PIN code": "500001",
      };
      for (const [label, value] of Object.entries(fields))
        await page.getByLabel(label, { exact: true }).fill(value);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({
        path: path.join(output, "checkout-mobile.png"),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
      ).toBe(false);
      const orderResponse = page.waitForResponse(
        (r) =>
          r.url() === base + "/api/checkout" && r.request().method() === "POST",
      );
      await page.getByRole("button", { name: /Place demo order/ }).click();
      const placed = await orderResponse;
      expect(placed.ok()).toBe(true);
      const order = await placed.json();
      await expect(
        page.getByText(
          "Your demo order has been placed. No real payment was collected.",
        ),
      ).toBeVisible();
      const receiptDownload = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download receipt" }).click();
      const receipt = await receiptDownload;
      await receipt.saveAs(path.join(output, receipt.suggestedFilename()));
      const contents = fs.readFileSync(
        path.join(output, receipt.suggestedFilename()),
        "utf8",
      );
      expect(contents).toContain(order.id);
      expect(contents).toContain("Order receipt");
      expect(receipt.suggestedFilename()).toMatch(/\.html$/);
      await open("/orders");
      const card = page.locator(".s-order-card").filter({ hasText: order.id });
      page.once("dialog", (d) => d.accept());
      await card.getByRole("button", { name: "Cancel order" }).click();
      await expect(card.locator(".s-status")).toHaveText("cancelled");
    },
  );
  await check("Admin report download contains a CSV file", async () => {
    await admin.goto(base + "/admin/reports");
    const event = admin.waitForEvent("download");
    await admin
      .locator(".ad-report-card")
      .first()
      .getByRole("button", { name: "Download CSV" })
      .click();
    const file = await event;
    await file.saveAs(path.join(output, file.suggestedFilename()));
    const text = fs.readFileSync(
      path.join(output, file.suggestedFilename()),
      "utf8",
    );
    expect(text.length).toBeGreaterThan(20);
    expect(text).toContain(",");
  });
  expect(errors).toEqual([]);
  fs.writeFileSync(
    path.join(output, "smoke-results.json"),
    JSON.stringify({ passed: results, errors }, null, 2),
  );
  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
