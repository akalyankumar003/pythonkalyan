import { test } from "node:test";
import assert from "node:assert/strict";
import { receiptHtml } from "../src/receipt.js";
test("receipt escapes product and order text and shows readable totals", () => {
  const html = receiptHtml({
    id: "ORD-TEST",
    payment_status: "pending",
    payment_method: "cod",
    status: "pending",
    items: [{ name: '<script>alert("x")</script>', quantity: 2, price: 100 }],
    subtotal: 200,
    discount: 20,
    tax: 9,
    delivery: 0,
    total: 189,
  });
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("₹189.00"));
  assert.ok(html.includes("ORD-TEST"));
  assert.ok(html.includes("No real payment"));
});
