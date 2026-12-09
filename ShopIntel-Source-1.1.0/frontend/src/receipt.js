const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const money = (value) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    Number(value) || 0,
  );

export function receiptHtml(order) {
  const date = order.created_at
    ? new Date(order.created_at).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "—";
  const rows = (order.items || [])
    .map(
      (item) =>
        `<tr><td>${escape(item.name)}</td><td>${escape(item.quantity)}</td><td>${money(item.price)}</td><td>${money(item.price * item.quantity)}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShopIntel receipt ${escape(order.id)}</title><style>
  *{box-sizing:border-box}body{font:15px/1.65 'Segoe UI',Arial,sans-serif;color:#29352c;background:#f4f5ef;margin:0;padding:40px 20px}main{max-width:800px;margin:auto;background:white;padding:48px;border:1px solid #dedfd5;border-radius:8px}header{border-bottom:2px solid #a34b2e;padding-bottom:24px;margin-bottom:28px}h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:0}p{margin:8px 0;color:#5f6b59}.meta{display:flex;gap:30px;flex-wrap:wrap;margin:24px 0}.meta strong{display:block;color:#29352c}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:right;padding:13px 8px;border-bottom:1px solid #e1e3d8}th:first-child,td:first-child{text-align:left}th{background:#f6f7f0}.totals{margin:24px 0 24px auto;max-width:310px}.totals div{display:flex;justify-content:space-between;gap:25px;padding:6px 0}.total{font-weight:700;font-size:21px;border-top:1px solid #cfd5c5;margin-top:8px;padding-top:12px!important}footer{border-top:1px solid #dedfd5;padding-top:20px;font-size:13px}.hint{font-size:12px;color:#65725c}@media(max-width:560px){body{padding:12px}main{padding:22px}th,td{padding:10px 4px;font-size:12px}}@media print{body{background:white;padding:0}main{border:0;padding:20px;max-width:none}.hint{display:none}}
  </style></head><body><main><header><h1>ShopIntel</h1><h2>Order receipt</h2></header><div class="meta"><p>Order number<strong>${escape(order.id)}</strong></p><p>Date<strong>${escape(date)}</strong></p><p>Payment<strong>${escape(order.payment_method?.toUpperCase())} · ${escape(order.payment_status)}</strong></p><p>Order status<strong>${escape(order.status)}</strong></p></div><table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Subtotal</span><span>${money(order.subtotal)}</span></div><div><span>Discount</span><span>−${money(order.discount)}</span></div><div><span>Tax</span><span>${money(order.tax)}</span></div><div><span>Delivery</span><span>${money(order.delivery)}</span></div><div class="total"><span>Total</span><span>${money(order.total)}</span></div></div><footer>Demo order. No real payment was collected and no items will be shipped.<p class="hint">To keep a PDF copy, open your browser’s Print menu and choose Save as PDF.</p></footer></main></body></html>`;
}
