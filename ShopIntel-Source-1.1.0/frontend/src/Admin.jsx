import useData from "./useData";
import { Dialog, ProductImage } from "./components";
import React, { useState, useEffect, useCallback, useRef, useId } from "react";
import {
  Link,
  NavLink,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import {
  ShoppingBag,
  LayoutDashboard,
  Package,
  Tags,
  Users,
  ShoppingCart,
  CreditCard,
  Boxes,
  TicketPercent,
  Globe,
  MessageSquare,
  BarChart3,
  FileChartColumn,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  Plus,
  Download,
  Upload,
  RefreshCw,
  Moon,
  Sun,
  ChevronRight,
  ChevronsLeft,
  ExternalLink,
  Wallet,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  Star,
  Archive,
  SlidersHorizontal,
} from "lucide-react";
import { api, money, download, notify, useAuth } from "./api";
import "./admin.css";

const list = (x) => (Array.isArray(x) ? x : x?.items || []);
const count = (x) => Number(x || 0).toLocaleString("en-IN");
const title = (x) =>
  String(x || "—")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
const date = (x) =>
  x
    ? new Date(x).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const currency = (n, c = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: c }).format(
    Number(n) || 0,
  );
async function action(fn, message, refresh) {
  try {
    await fn();
    if (message) notify(message);
    if (refresh) await refresh();
    return true;
  } catch (e) {
    notify(e.message, "error");
    return false;
  }
}
function Empty({ text = "No records match this view." }) {
  return (
    <div className="ad-empty">
      <Package size={32} />
      <h3>Nothing here yet</h3>
      <p>{text}</p>
    </div>
  );
}
function Busy({ loading, error, reload, children }) {
  if (loading)
    return (
      <div className="ad-loading">
        <RefreshCw className="ad-spin" />
        <p>Loading…</p>
      </div>
    );
  if (error)
    return (
      <div className="ad-empty">
        <AlertTriangle />
        <h3>This view could not load</h3>
        <p>{error}</p>
        <button className="ad-btn" onClick={reload}>
          Try again
        </button>
      </div>
    );
  return children;
}
function Badge({ value }) {
  return (
    <span
      className={`ad-badge ad-${String(value).toLowerCase().replaceAll(" ", "-")}`}
    >
      {title(value)}
    </span>
  );
}
function Head({ title: heading, description, children }) {
  return (
    <div className="ad-page-head">
      <div>
        <h1>{heading}</h1>
        <p>{description}</p>
      </div>
      <div className="ad-head-actions">{children}</div>
    </div>
  );
}
function Panel({ title: heading, sub, action: controls, children }) {
  return (
    <section className="ad-panel">
      <div className="ad-panel-head">
        <div>
          <h2>{heading}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {controls}
      </div>
      {children}
    </section>
  );
}
function Table({ headers, children }) {
  return (
    <div
      className="ad-table-wrap"
      tabIndex={0}
      role="region"
      aria-label={`${headers[0]} records`}
    >
      <table className="ad-table">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function SearchBox({ value, onChange, placeholder = "Search records…" }) {
  return (
    <label className="ad-search">
      <Search size={18} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange("")}>
          <X size={16} />
        </button>
      )}
    </label>
  );
}
function Field({ label, children, wide }) {
  const generatedId = useId();
  const id = children.props.id || generatedId;
  return (
    <div className={`ad-field ${wide ? "ad-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {React.cloneElement(children, { id })}
    </div>
  );
}
function Modal(props) {
  return <Dialog {...props} variant="ad" />;
}
function Stat({ name, value, icon: Icon, note, featured }) {
  return (
    <div className={`ad-stat ${featured ? "ad-featured" : ""}`}>
      <div>
        <span>{name}</span>
        <Icon size={20} />
      </div>
      <strong>{value}</strong>
      <p>{note}</p>
    </div>
  );
}
function Export({
  path,
  name = "shopintel-report.csv",
  children = "Export CSV",
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="ad-btn"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await action(() => download(path, name));
        setBusy(false);
      }}
    >
      <Download size={17} />
      {busy ? "Exporting…" : children}
    </button>
  );
}
const colors = [
  "#4e6e45",
  "#89543b",
  "#426c80",
  "#755981",
  "#856121",
  "#326f63",
  "#745c49",
  "#345680",
  "#86405a",
  "#4c5a28",
  "#60517d",
  "#82583a",
];
function Chart({
  data,
  type = "area",
  dataKey = "revenue",
  moneyValue = true,
  height = 270,
}) {
  const rows = list(data);
  if (!rows.length)
    return <Empty text="New transactions will appear in this chart." />;
  const format = (v) => (moneyValue ? money(v) : count(v));
  const axes = [
    <CartesianGrid
      key="grid"
      strokeDasharray="3 5"
      stroke="var(--ad-line)"
      vertical={false}
    />,
    <XAxis
      key="x"
      dataKey="name"
      tickFormatter={(v) =>
        /^\d{4}-\d{2}$/.test(v)
          ? new Date(v + "-01T12:00:00").toLocaleDateString("en-IN", {
              month: "short",
              year: "2-digit",
            })
          : v
      }
      tickLine={false}
      axisLine={false}
      minTickGap={20}
      tick={{ fill: "var(--ad-muted)", fontSize: 12 }}
    />,
    <YAxis
      key="y"
      width={59}
      tickLine={false}
      axisLine={false}
      tick={{ fill: "var(--ad-muted)", fontSize: 12 }}
      tickFormatter={(v) =>
        Math.abs(v) >= 100000
          ? `${(v / 100000).toFixed(1)}L`
          : Math.abs(v) >= 1000
            ? `${(v / 1000).toFixed(0)}k`
            : v
      }
    />,
    <Tooltip
      key="tip"
      formatter={format}
      contentStyle={{
        background: "var(--ad-panel)",
        border: "1px solid var(--ad-line)",
        color: "var(--ad-ink)",
        borderRadius: 8,
      }}
    />,
  ];
  return (
    <div className="ad-chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {type === "pie" ? (
          <PieChart>
            <Pie
              data={rows}
              dataKey={dataKey}
              nameKey="name"
              innerRadius={58}
              outerRadius={85}
              paddingAngle={2}
              isAnimationActive={false}
            >
              {rows.map((_, i) => (
                <Cell
                  key={i}
                  fill={colors[i % colors.length]}
                  aria-label={`${rows[i].name}: ${format(rows[i][dataKey])}`}
                />
              ))}
            </Pie>
            <Tooltip formatter={format} />
            <Legend
              iconType="circle"
              iconSize={8}
              formatter={(value) => (
                <span style={{ color: "var(--ad-muted)", fontSize: 12 }}>
                  {value}
                </span>
              )}
            />
          </PieChart>
        ) : type === "bar" ? (
          <BarChart
            data={rows}
            margin={{ top: 15, right: 16, bottom: 5, left: 0 }}
          >
            {axes}
            <Bar
              dataKey={dataKey}
              fill="#607c50"
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        ) : (
          <AreaChart
            data={rows}
            margin={{ top: 15, right: 16, bottom: 5, left: 0 }}
          >
            {axes}
            <Area
              type="monotone"
              isAnimationActive={false}
              dataKey={dataKey}
              stroke="#607c50"
              strokeWidth={2.5}
              fill="#607c50"
              fillOpacity={0.12}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

function Dashboard() {
  const res = useData("/analytics"),
    orders = useData("/orders");
  const [period, setPeriod] = useState("monthly");
  const d = res.data;
  return (
    <>
      <Head
        title="Store overview"
        description="Sales, recent orders and stock levels at a glance."
      >
        <button
          className="ad-btn"
          onClick={() => {
            res.reload();
            orders.reload();
          }}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
        <Export path="/reports/monthly?format=csv" name="monthly-sales.csv">
          Export report
        </Export>
      </Head>
      <Busy {...res}>
        {d && (
          <>
            <div className="ad-stats">
              <Stat
                name="Total revenue"
                value={money(d.kpis.revenue)}
                icon={Wallet}
                note="Order value · excluding refunds"
                featured
              />
              <Stat
                name="Total orders"
                value={count(d.kpis.orders)}
                icon={ShoppingBag}
                note={`${d.kpis.pending_orders} pending confirmation`}
              />
              <Stat
                name="Total customers"
                value={count(d.kpis.customers)}
                icon={Users}
                note="Registered customers"
              />
              <Stat
                name="Average order value"
                value={money(d.kpis.average_order)}
                icon={TrendingUp}
                note="Revenue divided by eligible orders"
              />
            </div>
            <div className="ad-chart-grid">
              <Panel
                title="Revenue performance"
                sub="Follow your store’s sales over time"
                action={
                  <div className="ad-segment">
                    <button
                      className={period === "monthly" ? "active" : ""}
                      onClick={() => setPeriod("monthly")}
                    >
                      Monthly
                    </button>
                    <button
                      className={period === "daily" ? "active" : ""}
                      onClick={() => setPeriod("daily")}
                    >
                      Daily
                    </button>
                  </div>
                }
              >
                <div className="ad-chart-total">
                  <strong>{money(d.kpis.revenue)}</strong>
                  <span>recorded revenue</span>
                </div>
                <Chart
                  data={
                    period === "monthly" ? d.monthly_sales : d.daily_revenue
                  }
                />
              </Panel>
              <Panel
                title="Sales by category"
                sub="Discounted merchandise revenue"
              >
                <Chart data={d.category_sales} type="pie" height={325} />
              </Panel>
            </div>
            <div className="ad-mini-stats">
              {[
                ["products", "Active products", d.kpis.products, Package],
                ["inventory", "Low-stock products", d.kpis.low_stock, Boxes],
                [
                  "payments",
                  "Completed payments",
                  d.kpis.completed_payments,
                  CreditCard,
                ],
              ].map(([path, name, value, Icon]) => (
                <Link key={path} to={`/admin/${path}`}>
                  <Icon />
                  <span>
                    {name}
                    <strong>{value}</strong>
                  </span>
                  <ChevronRight size={18} />
                </Link>
              ))}
            </div>
            <div className="ad-chart-grid">
              <Panel
                title="Recent orders"
                sub="The latest activity across your store"
                action={
                  <Link className="ad-text-link" to="/admin/orders">
                    View all orders
                  </Link>
                }
              >
                <Busy {...orders}>
                  <OrderTable rows={list(orders.data).slice(0, 5)} compact />
                </Busy>
              </Panel>
              <Panel
                title="Best-selling products"
                sub="Ranked by units purchased"
              >
                <div className="ad-best-list">
                  {list(d.best_sellers)
                    .slice(0, 5)
                    .map((p, i) => (
                      <div key={i}>
                        <span>{i + 1}</span>
                        <div>
                          <strong>{p.name}</strong>
                          <small>{p.quantity} units sold</small>
                        </div>
                        <b>{money(p.revenue)}</b>
                      </div>
                    ))}
                </div>
              </Panel>
            </div>
          </>
        )}
      </Busy>
    </>
  );
}

const blankProduct = {
  name: "",
  sku: "",
  brand: "",
  category_id: "",
  description: "",
  specifications: "{}",
  original_price: "",
  price: "",
  tax_rate: 18,
  stock: 0,
  min_stock: 5,
  supplier: "",
  image: "",
  images: "",
  status: "active",
};
function ProductEditor({ product, categories, onClose, onSaved }) {
  const [form, setForm] = useState(
      product
        ? {
            ...product,
            specifications: JSON.stringify(
              product.specifications || {},
              null,
              2,
            ),
            images: (product.images || []).join("\n"),
          }
        : {
            ...blankProduct,
            category_id: categories[0]?.id || "",
            tax_rate: categories[0]?.tax_rate ?? 18,
          },
    ),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);
  const [specRows, setSpecRows] = useState(() => {
    const rows = Object.entries(product?.specifications || {}).map(
      ([name, original]) => ({
        id: crypto.randomUUID(),
        name,
        value:
          typeof original === "object"
            ? JSON.stringify(original)
            : String(original),
        original,
      }),
    );
    return rows.length
      ? rows
      : [{ id: crypto.randomUUID(), name: "", value: "" }];
  });
  const updateSpec = (id, field, value) =>
    setSpecRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const filled = specRows.filter(
        (row) => row.name.trim() || row.value.trim(),
      );
      if (filled.some((row) => !row.name.trim() || !row.value.trim()))
        throw new Error("Each specification needs a name and a value.");
      if (
        new Set(filled.map((row) => row.name.trim().toLowerCase())).size !==
        filled.length
      )
        throw new Error("Use a different name for each specification.");
      const specifications = Object.fromEntries(
        filled.map((row) => {
          const original =
            typeof row.original === "object"
              ? JSON.stringify(row.original)
              : String(row.original);
          return [
            row.name.trim(),
            row.original !== undefined && row.value === original
              ? row.original
              : row.value.trim(),
          ];
        }),
      );
      const body = {
        ...form,
        category_id: Number(form.category_id),
        price: Number(form.price),
        original_price: Number(form.original_price),
        tax_rate: Number(form.tax_rate),
        stock: Number(form.stock),
        min_stock: Number(form.min_stock),
        specifications,
        images: form.images
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      await api(product ? `/products/${product.id}` : "/products", {
        method: product ? "PUT" : "POST",
        body,
      });
      notify("Product saved");
      onSaved();
      onClose();
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? "Enter valid JSON for specifications."
          : e.message,
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  async function upload(e) {
    if (!e.target.files[0]) return;
    setUploading(true);
    await action(async () => {
      const body = new FormData();
      body.append("file", e.target.files[0]);
      const result = await api("/uploads", { method: "POST", body });
      set("image", result.url);
    }, "Photo uploaded");
    setUploading(false);
  }
  return (
    <Modal
      title={product ? "Edit product" : "Create product"}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit}>
        <div className="ad-form-grid">
          {[
            ["name", "Product name"],
            ["sku", "SKU / product code"],
            ["brand", "Brand"],
          ].map(([key, label]) => (
            <Field key={key} label={label} wide={key === "name"}>
              <input
                required
                value={form[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            </Field>
          ))}
          <Field label="Category">
            <select
              required
              value={form.category_id}
              onChange={(e) => {
                const c = categories.find(
                  (c) => c.id === Number(e.target.value),
                );
                setForm((f) => ({
                  ...f,
                  category_id: e.target.value,
                  tax_rate: c?.tax_rate ?? f.tax_rate,
                }));
              }}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Description" wide>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
          {[
            ["original_price", "Original price (₹)", 0.01],
            ["price", "Selling price (₹)", 0.01],
            ["stock", "Stock quantity", 1],
            ["min_stock", "Low-stock threshold", 1],
            ["tax_rate", "Tax rate (%)", 0.01],
          ].map(([key, label, step]) => (
            <Field key={key} label={label}>
              <input
                type="number"
                required
                min={
                  key === "price"
                    ? "0.01"
                    : key === "original_price"
                      ? form.price || "0"
                      : "0"
                }
                max={key === "tax_rate" ? 100 : undefined}
                step={step}
                value={form[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            </Field>
          ))}
          <Field label="Supplier">
            <input
              value={form.supplier}
              onChange={(e) => set("supplier", e.target.value)}
            />
          </Field>
          <Field label="Status">
            <select
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </Field>
          <Field label="Main photograph URL" wide>
            <input
              required
              value={form.image}
              onChange={(e) => set("image", e.target.value)}
              placeholder="Approved image URL or uploaded photograph"
            />
          </Field>
          <div className="ad-image-editor ad-wide">
            {form.image && (
              <ProductImage src={form.image} alt="Product preview" />
            )}
            <label className="ad-btn">
              <Upload size={17} />
              {uploading ? "Uploading…" : "Upload product photo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={upload}
                hidden
                disabled={uploading}
              />
            </label>
            <span>JPEG, PNG or WebP · up to 5 MB</span>
          </div>
          <Field label="Additional photo URLs (one per line)" wide>
            <textarea
              rows={3}
              value={form.images}
              onChange={(e) => set("images", e.target.value)}
            />
          </Field>
          <div className="ad-wide ad-spec-editor">
            <h3>Specifications</h3>
            <p>
              Add the details customers need, such as screen size, material or
              dimensions.
            </p>
            {specRows.map((row, index) => (
              <div className="ad-spec-row" key={row.id}>
                <input
                  aria-label={"Specification name " + (index + 1)}
                  placeholder="Name, e.g. Colour"
                  value={row.name}
                  onChange={(e) => updateSpec(row.id, "name", e.target.value)}
                />
                <input
                  aria-label={"Specification value " + (index + 1)}
                  placeholder="Value, e.g. Blue"
                  value={row.value}
                  onChange={(e) => updateSpec(row.id, "value", e.target.value)}
                />
                <button
                  className="ad-icon-button"
                  type="button"
                  aria-label={"Remove specification " + (index + 1)}
                  onClick={() =>
                    setSpecRows((rows) => rows.filter((r) => r.id !== row.id))
                  }
                >
                  <X size={18} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="ad-btn"
              onClick={() =>
                setSpecRows((rows) => [
                  ...rows,
                  { id: crypto.randomUUID(), name: "", value: "" },
                ])
              }
            >
              <Plus size={16} />
              Add specification
            </button>
          </div>
        </div>
        <div className="ad-modal-actions">
          <button type="button" className="ad-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="ad-btn ad-primary" disabled={busy || uploading}>
            {busy ? "Saving…" : "Save product"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function Products() {
  const res = useData("/products?limit=500&include_archived=true"),
    cats = useData("/categories");
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState("all"),
    [edit, setEdit] = useState(undefined),
    [importing, setImporting] = useState(false);
  const rows = list(res.data).filter(
    (p) =>
      (!category || p.category === category) &&
      (status === "all" || p.status === status) &&
      `${p.name} ${p.brand} ${p.sku}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <Head
        title="Products"
        description="Add products, update prices and manage your catalog."
      >
        <Export path="/products/export" name="shopintel-products.csv" />
        <label className="ad-btn">
          <Upload size={17} />
          {importing ? "Importing…" : "Import CSV"}
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            disabled={importing}
            onChange={async (e) => {
              if (!e.target.files[0]) return;
              setImporting(true);
              const body = new FormData();
              body.append("file", e.target.files[0]);
              await action(
                () => api("/products/import", { method: "POST", body }),
                "Products imported",
                res.reload,
              );
              setImporting(false);
              e.target.value = "";
            }}
          />
        </label>
        <button
          className="ad-btn ad-primary"
          disabled={cats.loading || !!cats.error}
          onClick={() => setEdit(null)}
        >
          <Plus size={17} />
          Add product
        </button>
      </Head>
      <Panel
        title="Your catalog"
        sub={`${res.data?.total || 0} products · prices exclude tax`}
      >
        <div className="ad-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search name, SKU or brand…"
          />
          <select
            aria-label="Product category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {list(cats.data).map((c) => (
              <option key={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label="Product status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <Busy {...res}>
          {rows.length ? (
            <Table
              headers={[
                "Product",
                "Category",
                "Price",
                "Stock",
                "Status",
                "Actions",
              ]}
            >
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="ad-product-cell">
                      <ProductImage src={p.image} alt={p.name} />
                      <span>
                        <strong>{p.name}</strong>
                        <small>
                          {p.sku} · {p.brand}
                        </small>
                      </span>
                    </div>
                  </td>
                  <td>{p.category}</td>
                  <td>{money(p.price)}</td>
                  <td>
                    <span
                      className={p.stock <= p.min_stock ? "ad-warning" : ""}
                    >
                      {p.stock} units
                    </span>
                  </td>
                  <td>
                    <Badge value={p.status} />
                  </td>
                  <td>
                    <div className="ad-row-actions">
                      <button onClick={() => setEdit(p)}>Edit</button>
                      {p.status === "active" && (
                        <button
                          className="ad-danger-text"
                          onClick={() => {
                            if (
                              confirm(
                                `Archive ${p.name}? Existing orders remain unchanged.`,
                              )
                            )
                              action(
                                () =>
                                  api(`/products/${p.id}`, {
                                    method: "DELETE",
                                  }),
                                "Product archived",
                                res.reload,
                              );
                          }}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty />
          )}
        </Busy>
      </Panel>
      {edit !== undefined && (
        <ProductEditor
          product={edit}
          categories={list(cats.data)}
          onClose={() => setEdit(undefined)}
          onSaved={res.reload}
        />
      )}
    </>
  );
}
function Categories() {
  const res = useData("/categories");
  const [edit, setEdit] = useState(undefined),
    [form, setForm] = useState({ name: "", tax_rate: 18 }),
    [busy, setBusy] = useState(false);
  function open(c) {
    setEdit(c);
    setForm(
      c ? { name: c.name, tax_rate: c.tax_rate } : { name: "", tax_rate: 18 },
    );
  }
  return (
    <>
      <Head
        title="Categories"
        description="Organize your catalog and configure category tax rates."
      >
        <button className="ad-btn ad-primary" onClick={() => open(null)}>
          <Plus size={18} />
          Add category
        </button>
      </Head>
      <Busy {...res}>
        <div className="ad-category-grid">
          {list(res.data).map((c) => (
            <section key={c.id} className="ad-category-card">
              <Tags />
              <h2>{c.name}</h2>
              <p>{Number(c.tax_rate).toFixed(2)}% category tax</p>
              <button className="ad-btn" onClick={() => open(c)}>
                Edit category
              </button>
            </section>
          ))}
        </div>
      </Busy>
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit category" : "Add category"}
          onClose={() => setEdit(undefined)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await action(
                  () =>
                    api(edit ? `/categories/${edit.id}` : "/categories", {
                      method: edit ? "PUT" : "POST",
                      body: {
                        name: form.name,
                        tax_rate: Number(form.tax_rate),
                      },
                    }),
                  "Category saved",
                  res.reload,
                )
              )
                setEdit(undefined);
              setBusy(false);
            }}
          >
            <div className="ad-form-grid">
              <Field label="Category name" wide>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Tax rate (%)" wide>
                <input
                  required
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.tax_rate}
                  onChange={(e) =>
                    setForm({ ...form, tax_rate: e.target.value })
                  }
                />
              </Field>
            </div>
            <p className="ad-note">
              Changing the tax rate updates products in this category.
            </p>
            <button className="ad-btn ad-primary" disabled={busy}>
              Save category
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function CustomerDetails({ customer, onClose }) {
  const res = useData(`/admin/customers/${customer.id}`);
  return (
    <Modal title={customer.name} onClose={onClose} wide>
      <p className="ad-note">
        {customer.email} · {customer.mobile}
      </p>
      <Busy {...res}>
        <OrderTable rows={list(res.data?.orders)} compact />
      </Busy>
    </Modal>
  );
}
function Customers() {
  const res = useData("/admin/customers");
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState(null);
  const rows = list(res.data).filter((c) =>
    `${c.name} ${c.email} ${c.id}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <Head
        title="Customers"
        description="View customer details, purchase history and account status."
      >
        <Export
          path="/reports/customers?format=csv"
          name="customer-purchases.csv"
        />
      </Head>
      <Panel
        title="Customer directory"
        sub={`${list(res.data).length} registered customers`}
      >
        <div className="ad-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search customer name, email or ID…"
          />
        </div>
        <Busy {...res}>
          {rows.length ? (
            <Table
              headers={[
                "Customer",
                "Registered",
                "Orders",
                "Purchases",
                "Status",
                "Actions",
              ]}
            >
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    <small>{c.email}</small>
                    <small>{c.mobile}</small>
                  </td>
                  <td>{date(c.created_at)}</td>
                  <td>{c.total_orders}</td>
                  <td>{money(c.total_purchases)}</td>
                  <td>
                    <Badge value={c.status} />
                  </td>
                  <td>
                    <div className="ad-row-actions">
                      <button onClick={() => setSelected(c)}>History</button>
                      <button
                        onClick={() =>
                          action(
                            () =>
                              api(`/admin/customers/${c.id}`, {
                                method: "PUT",
                                body: {
                                  status:
                                    c.status === "active"
                                      ? "inactive"
                                      : "active",
                                },
                              }),
                            "Customer status updated",
                            res.reload,
                          )
                        }
                      >
                        {c.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty />
          )}
        </Busy>
      </Panel>
      {selected && (
        <CustomerDetails
          customer={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function OrderTable({ rows, compact, onView }) {
  return rows.length ? (
    <Table
      headers={
        compact
          ? ["Order", "Date", "Amount", "Status"]
          : [
              "Order",
              "Customer",
              "Date",
              "Amount",
              "Payment",
              "Status",
              "Details",
            ]
      }
    >
      {rows.map((o) => (
        <tr key={o.id}>
          <td>
            <strong>{o.id}</strong>
          </td>
          {!compact && <td>{o.customer_name || o.user_id}</td>}
          <td>{date(o.created_at)}</td>
          <td>{money(o.total)}</td>
          {!compact && (
            <td>
              <Badge value={o.payment_status} />
            </td>
          )}
          <td>
            <Badge value={o.status} />
          </td>
          {!compact && (
            <td>
              <button className="ad-text-link" onClick={() => onView(o)}>
                Manage
              </button>
            </td>
          )}
        </tr>
      ))}
    </Table>
  ) : (
    <Empty text="There are no orders in this view." />
  );
}
function OrderDetails({ order, onClose, onSaved }) {
  const [status, setStatus] = useState(order.status),
    [busy, setBusy] = useState(false);
  const stages = ["pending", "confirmed", "processing", "shipped", "delivered"];
  const next = stages[stages.indexOf(order.status) + 1];
  const address = order.address || {};
  return (
    <Modal title={`Order ${order.id}`} onClose={onClose} wide>
      <div className="ad-detail-grid">
        <div>
          <span>Customer</span>
          <strong>{order.customer_name || address.name}</strong>
          <p>
            {address.house}, {address.street}
            <br />
            {address.city}, {address.state} {address.pincode}
            <br />
            {address.phone}
          </p>
        </div>
        <div>
          <span>Payment</span>
          <strong>{title(order.payment_method)} · simulated</strong>
          <Badge value={order.payment_status} />
          <p>{order.transaction_id}</p>
        </div>
      </div>
      <Table headers={["Product", "Quantity", "Price", "Line total"]}>
        {list(order.items).map((i, n) => (
          <tr key={i.id || n}>
            <td>{i.name}</td>
            <td>{i.quantity}</td>
            <td>{money(i.price)}</td>
            <td>{money(i.price * i.quantity)}</td>
          </tr>
        ))}
      </Table>
      <div className="ad-totals">
        {[
          ["Subtotal", "subtotal"],
          ["Discount", "discount"],
          ["Tax", "tax"],
          ["Delivery", "delivery"],
          ["Total", "total"],
        ].map(([name, key]) => (
          <div key={key}>
            <span>{name}</span>
            <strong>{money(order[key])}</strong>
          </div>
        ))}
      </div>
      {order.status !== "cancelled" && order.status !== "delivered" && (
        <form
          className="ad-status-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            if (
              await action(
                () =>
                  api(`/orders/${order.id}/status`, {
                    method: "PUT",
                    body: { status },
                  }),
                "Order status updated",
                onSaved,
              )
            )
              onClose();
            setBusy(false);
          }}
        >
          <Field label="Next order status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value={order.status}>{title(order.status)}</option>
              {next && <option value={next}>{title(next)}</option>}
              {["pending", "confirmed", "processing"].includes(
                order.status,
              ) && (
                <option value="cancelled">
                  Cancelled — restore eligible stock
                </option>
              )}
            </select>
          </Field>
          <button
            className="ad-btn ad-primary"
            disabled={busy || status === order.status}
          >
            Update status
          </button>
        </form>
      )}
    </Modal>
  );
}
function Orders() {
  const res = useData("/orders");
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState("all"),
    [selected, setSelected] = useState(null),
    [processing, setProcessing] = useState(false);
  const rows = list(res.data).filter(
    (o) =>
      (status === "all" || o.status === status) &&
      `${o.id} ${o.customer_name || o.user_id}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <Head title="Orders" description="Review orders and update their status.">
        <button
          className="ad-btn ad-primary"
          disabled={processing}
          onClick={async () => {
            setProcessing(true);
            await action(
              () => api("/orders/process-next", { method: "POST" }),
              "Oldest pending order confirmed",
              res.reload,
            );
            setProcessing(false);
          }}
        >
          <ShoppingCart size={17} />
          Process next pending
        </button>
      </Head>
      <Panel
        title="Order management"
        sub="Pending orders are processed in first-in, first-out order"
      >
        <div className="ad-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search order or customer…"
          />
          <select
            aria-label="Order status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            {[
              "pending",
              "confirmed",
              "processing",
              "shipped",
              "delivered",
              "cancelled",
            ].map((s) => (
              <option key={s} value={s}>
                {title(s)}
              </option>
            ))}
          </select>
        </div>
        <Busy {...res}>
          <OrderTable rows={rows} onView={setSelected} />
        </Busy>
      </Panel>
      {selected && (
        <OrderDetails
          order={selected}
          onClose={() => setSelected(null)}
          onSaved={res.reload}
        />
      )}
    </>
  );
}
function Payments() {
  const res = useData("/admin/payments");
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState("all");
  const rows = list(res.data).filter(
    (p) =>
      (status === "all" || p.status === status) &&
      `${p.id} ${p.order_id} ${p.customer_name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const transitions = {
    pending: ["successful", "failed"],
    failed: ["successful"],
    successful: ["refunded"],
    refunded: [],
  };
  return (
    <>
      <Head
        title="Payments"
        description="Track simulated transactions, payment states and refunds."
      >
        <Export
          path="/reports/payments?format=csv"
          name="simulated-payments.csv"
        />
      </Head>
      <div className="ad-info">
        <ShieldCheck size={21} />
        <span>
          All transactions are simulated. No banking credentials or real
          payments are collected.
        </span>
      </div>
      <Panel
        title="Transaction ledger"
        sub={`${list(res.data).length} recorded transactions`}
      >
        <div className="ad-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search transaction or order…"
          />
          <select
            aria-label="Payment status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            {Object.keys(transitions).map((s) => (
              <option key={s} value={s}>
                {title(s)}
              </option>
            ))}
          </select>
        </div>
        <Busy {...res}>
          {rows.length ? (
            <Table
              headers={[
                "Transaction",
                "Order / customer",
                "Method",
                "Amount",
                "Date",
                "Status",
                "Update",
              ]}
            >
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>
                    <strong>{p.order_id}</strong>
                    <small>{p.customer_name || p.user_id}</small>
                  </td>
                  <td>{title(p.method)}</td>
                  <td>{money(p.amount)}</td>
                  <td>{date(p.created_at)}</td>
                  <td>
                    <Badge value={p.status} />
                  </td>
                  <td>
                    <div className="ad-row-actions">
                      {(transitions[p.status] || []).map((s) => (
                        <button
                          key={s}
                          onClick={() => {
                            if (
                              confirm(
                                `Mark ${p.id} as ${s}? This is a simulated transaction.`,
                              )
                            )
                              action(
                                () =>
                                  api(`/admin/payments/${p.id}`, {
                                    method: "PUT",
                                    body: { status: s },
                                  }),
                                "Payment status updated",
                                res.reload,
                              );
                          }}
                        >
                          {s === "successful" ? "Mark paid" : title(s)}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty />
          )}
        </Busy>
      </Panel>
    </>
  );
}

function Inventory() {
  const res = useData("/inventory");
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [restock, setRestock] = useState(null),
    [quantity, setQuantity] = useState(10),
    [reason, setReason] = useState("Supplier replenishment"),
    [busy, setBusy] = useState(false);
  const rows = list(res.data?.items).filter(
    (p) =>
      (filter === "all" ||
        (filter === "low" ? p.stock <= p.min_stock : p.stock === 0)) &&
      `${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <Head
        title="Inventory"
        description="Check stock levels and record new deliveries."
      >
        <Export path="/reports/inventory?format=csv" name="inventory.csv" />
      </Head>
      <Busy {...res}>
        {res.data && (
          <>
            <div className="ad-stats ad-three">
              <Stat
                name="Inventory value"
                value={money(res.data.valuation)}
                icon={Wallet}
                note="At current selling prices"
              />
              <Stat
                name="Low-stock products"
                value={count(res.data.low_stock)}
                icon={AlertTriangle}
                note="Restock before they run out"
              />
              <Stat
                name="Out of stock"
                value={count(res.data.out_of_stock)}
                icon={Archive}
                note="Products with no units available"
              />
            </div>
            <Panel
              title="Stock levels"
              sub="Purchases and eligible cancellations update inventory automatically"
            >
              <div className="ad-toolbar">
                <SearchBox
                  value={search}
                  onChange={setSearch}
                  placeholder="Search inventory…"
                />
                <select
                  aria-label="Stock filter"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All products</option>
                  <option value="low">Low stock</option>
                  <option value="out">Out of stock</option>
                </select>
              </div>
              {rows.length ? (
                <Table
                  headers={[
                    "Product",
                    "SKU",
                    "Stock",
                    "Threshold",
                    "Value",
                    "Action",
                  ]}
                >
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.sku}</td>
                      <td>
                        <Badge
                          value={
                            p.stock === 0
                              ? "out of stock"
                              : p.stock <= p.min_stock
                                ? "low stock"
                                : "healthy"
                          }
                        />{" "}
                        <strong>{p.stock}</strong>
                      </td>
                      <td>{p.min_stock}</td>
                      <td>{money(p.price * p.stock)}</td>
                      <td>
                        <button
                          className="ad-text-link"
                          onClick={() => {
                            setRestock(p);
                            setQuantity(10);
                            setReason("Supplier replenishment");
                          }}
                        >
                          Restock
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty />
              )}
            </Panel>
            <Panel
              title="Stock movement history"
              sub="A persistent audit trail of inventory changes"
            >
              <Table headers={["Date", "Product", "Quantity change", "Reason"]}>
                {list(res.data.movements).map((m) => (
                  <tr key={m.id}>
                    <td>{date(m.created_at)}</td>
                    <td>{m.product_name || m.product_id}</td>
                    <td
                      className={m.quantity < 0 ? "ad-warning" : "ad-positive"}
                    >
                      {m.quantity > 0 ? "+" : ""}
                      {m.quantity}
                    </td>
                    <td>{m.reason}</td>
                  </tr>
                ))}
              </Table>
            </Panel>
          </>
        )}
      </Busy>
      {restock && (
        <Modal
          title={`Restock ${restock.name}`}
          onClose={() => setRestock(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await action(
                  () =>
                    api(`/inventory/${restock.id}/restock`, {
                      method: "POST",
                      body: { quantity: Number(quantity), reason },
                    }),
                  "Stock updated",
                  res.reload,
                )
              )
                setRestock(null);
              setBusy(false);
            }}
          >
            <div className="ad-form-grid">
              <Field label="Quantity to add" wide>
                <input
                  required
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </Field>
              <Field label="Reason" wide>
                <input
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            </div>
            <button className="ad-btn ad-primary ad-gap" disabled={busy}>
              Confirm restock
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Coupons() {
  const res = useData("/coupons");
  const [edit, setEdit] = useState(undefined),
    [form, setForm] = useState({}),
    [busy, setBusy] = useState(false);
  function open(c) {
    setEdit(c);
    setForm(
      c
        ? { ...c }
        : {
            code: "",
            discount_percent: 10,
            min_order: 500,
            max_discount: 1000,
            active: true,
          },
    );
  }
  return (
    <>
      <Head
        title="Coupons"
        description="Set discount codes, minimum spends and offer limits."
      >
        <button className="ad-btn ad-primary" onClick={() => open(null)}>
          <Plus size={17} />
          Create coupon
        </button>
      </Head>
      <Panel title="Store offers">
        <Busy {...res}>
          {list(res.data).length ? (
            <Table
              headers={[
                "Code",
                "Discount",
                "Minimum order",
                "Maximum discount",
                "Status",
                "Action",
              ]}
            >
              {list(res.data).map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.code}</strong>
                  </td>
                  <td>{c.discount_percent}%</td>
                  <td>{money(c.min_order)}</td>
                  <td>{money(c.max_discount)}</td>
                  <td>
                    <Badge value={c.active ? "active" : "inactive"} />
                  </td>
                  <td>
                    <button className="ad-text-link" onClick={() => open(c)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty />
          )}
        </Busy>
      </Panel>
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit coupon" : "Create coupon"}
          onClose={() => setEdit(undefined)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const body = {
                ...form,
                discount_percent: Number(form.discount_percent),
                min_order: Number(form.min_order),
                max_discount: Number(form.max_discount),
              };
              if (
                await action(
                  () =>
                    api(edit ? `/coupons/${edit.id}` : "/coupons", {
                      method: edit ? "PUT" : "POST",
                      body,
                    }),
                  "Coupon saved",
                  res.reload,
                )
              )
                setEdit(undefined);
              setBusy(false);
            }}
          >
            <div className="ad-form-grid">
              <Field label="Coupon code" wide>
                <input
                  required
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.target.value.toUpperCase() })
                  }
                />
              </Field>
              {[
                ["discount_percent", "Discount (%)"],
                ["min_order", "Minimum order (₹)"],
                ["max_discount", "Maximum discount (₹)"],
              ].map(([key, name]) => (
                <Field key={key} label={name}>
                  <input
                    required
                    type="number"
                    min={key === "discount_percent" ? 0.01 : 0}
                    max={key === "discount_percent" ? 100 : undefined}
                    step="0.01"
                    value={form[key]}
                    onChange={(e) =>
                      setForm({ ...form, [key]: e.target.value })
                    }
                  />
                </Field>
              ))}
              <Field label="Offer status">
                <select
                  value={String(form.active)}
                  onChange={(e) =>
                    setForm({ ...form, active: e.target.value === "true" })
                  }
                >
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </Field>
            </div>
            <button className="ad-btn ad-primary ad-gap" disabled={busy}>
              Save coupon
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

function ComparisonTable({ rows, details = false }) {
  return rows.length ? (
    <Table
      headers={[
        "Product / source",
        "Recorded price",
        "Our price",
        "Difference",
        "Lowest recorded",
        "Updated",
        "Source",
      ]}
    >
      {rows.map((r) => (
        <tr key={r.id}>
          <td>
            <strong>{r.product_name}</strong>
            <small>
              {r.source} · {r.is_demo ? "Demonstration" : "Recorded source"}
            </small>
            {details && (
              <>
                <small>
                  {r.brand} · {r.model}
                </small>
                {r.description && (
                  <details>
                    <summary>Product description</summary>
                    <p className="ad-description">{r.description}</p>
                  </details>
                )}
              </>
            )}
          </td>
          <td>{currency(r.price, r.currency || "INR")}</td>
          <td>{money(r.our_price)}</td>
          <td>
            {r.difference === null || r.difference === undefined
              ? "Different currencies"
              : money(r.difference)}
          </td>
          <td>{currency(r.lowest_price, r.currency || "INR")}</td>
          <td>{date(r.created_at)}</td>
          <td>
            {r.url ? (
              <a
                className="ad-text-link"
                href={r.url}
                target="_blank"
                rel="noreferrer"
              >
                View source
              </a>
            ) : (
              "Sample record"
            )}
          </td>
        </tr>
      ))}
    </Table>
  ) : (
    <Empty text="Run an approved extraction to collect comparison records." />
  );
}
function Comparisons() {
  const res = useData("/comparisons");
  const [search, setSearch] = useState("");
  const rows = list(res.data).filter((r) =>
    `${r.product_name} ${r.source}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <Head
        title="Price comparison"
        description="Compare matching products using recorded source prices."
      >
        <Export
          path="/reports/comparisons?format=csv"
          name="price-comparisons.csv"
        />
        <Link className="ad-btn ad-primary" to="/admin/scraping">
          <Globe size={18} />
          Collect prices
        </Link>
      </Head>
      <div className="ad-info">
        <ShieldCheck />
        <span>
          Demo prices are labeled. Different currencies are never compared
          directly. Recorded prices may change at the source.
        </span>
      </div>
      <Panel title="Recorded comparisons">
        <div className="ad-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search product or source…"
          />
        </div>
        <Busy {...res}>
          <ComparisonTable rows={rows} />
        </Busy>
      </Panel>
    </>
  );
}
function Scraping() {
  const products = useData("/products?limit=500");
  const [source, setSource] = useState("demo"),
    [product, setProduct] = useState(""),
    [url, setUrl] = useState(""),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <Head
        title="Web scraping"
        description="Save product prices for comparison."
      />
      <div className="ad-two">
        <Panel
          title="Collect product prices"
          sub="Match each extracted result to a catalog product"
        >
          <form
            className="ad-padded"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              setResult(null);
              try {
                setResult(
                  await api("/scrape", {
                    method: "POST",
                    body: {
                      source,
                      product_id: Number(product || list(products.data)[0]?.id),
                      ...(source === "live" ? { url } : {}),
                    },
                  }),
                );
                notify("Price extraction complete");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="ad-form-grid">
              <Field label="Source type" wide>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="demo">Built-in demonstration source</option>
                  <option value="live">
                    Approved live source · Books to Scrape
                  </option>
                </select>
              </Field>
              <Field label="Matching catalog product" wide>
                <select
                  required
                  value={product || list(products.data)[0]?.id || ""}
                  onChange={(e) => setProduct(e.target.value)}
                >
                  {list(products.data).map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              {source === "live" && (
                <Field label="Permitted product URL" wide>
                  <input
                    type="url"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://books.toscrape.com/catalogue/…/index.html"
                  />
                </Field>
              )}
            </div>
            {source === "live" && (
              <p className="ad-note">
                The selected product must have the exact book title. Sandbox
                prices are fictional GBP values.
              </p>
            )}
            {error && (
              <p className="ad-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="ad-btn ad-primary ad-gap"
              disabled={busy || !list(products.data).length}
            >
              <Globe size={18} />
              {busy ? "Collecting…" : "Run extraction"}
            </button>
          </form>
        </Panel>
        <Panel
          title="About the sources"
          sub="Demo data or the Books to Scrape practice website"
        >
          <div className="ad-padded ad-explainer">
            <ShieldCheck size={36} />
            <h3>Choose a source</h3>
            <p>
              The offline demonstration parses local HTML fixtures. Optional
              live extraction is restricted to Books to Scrape, a site created
              for scraping practice.
            </p>
            <p>
              Requests respect robots.txt, rate limits and source restrictions.
              No authentication or CAPTCHA bypass is attempted.
            </p>
            <Link className="ad-text-link" to="/admin/comparison">
              View saved comparisons
            </Link>
          </div>
        </Panel>
      </div>
      {result && (
        <Panel
          title="Extraction results"
          sub={result.message || "Saved records are ready for comparison"}
        >
          <ComparisonTable rows={list(result.records)} details />
        </Panel>
      )}
    </>
  );
}
function Reviews() {
  const res = useData("/reviews/intelligence");
  const [search, setSearch] = useState(""),
    [rating, setRating] = useState("all");
  const d = res.data,
    rows = list(d?.reviews).filter(
      (r) =>
        (rating === "all" || r.rating === Number(rating)) &&
        `${r.text} ${r.product_name} ${r.customer_name}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
  return (
    <>
      <Head
        title="Customer reviews"
        description="Read reviews and see which topics come up most often."
      >
        <Export path="/reports/reviews?format=csv" name="review-keywords.csv" />
      </Head>
      <Busy {...res}>
        {d && (
          <>
            <div className="ad-stats ad-three">
              <Stat
                name="Total reviews"
                value={count(d.total)}
                icon={MessageSquare}
                note="Verified purchases and seeded samples"
              />
              <Stat
                name="Average rating"
                value={`${Number(d.average_rating).toFixed(1)} / 5`}
                icon={Star}
                note="Across the product catalog"
              />
              <Stat
                name="Review keywords"
                value={count(d.keywords?.length)}
                icon={BarChart3}
                note="Topics mentioned in reviews"
              />
            </div>
            <div className="ad-two">
              <Panel
                title="What customers talk about"
                sub="Most frequently mentioned terms"
              >
                <Chart
                  data={list(d.keywords)
                    .slice(0, 12)
                    .map((k) => ({ name: k.word, value: k.count }))}
                  dataKey="value"
                  type="bar"
                  moneyValue={false}
                />
              </Panel>
              <Panel
                title="Rating distribution"
                sub="Number of reviews by star rating"
              >
                <Chart
                  data={list(d.rating_distribution).map((r) => ({
                    name: `${r.rating} stars`,
                    value: r.count,
                  }))}
                  dataKey="value"
                  type="bar"
                  moneyValue={false}
                />
              </Panel>
              <Panel
                title="Common concerns"
                sub="Approximate complaint keyword mentions"
              >
                <div className="ad-keywords">
                  {list(d.complaints).length ? (
                    d.complaints.map((k) => (
                      <span key={k.word}>
                        {k.word}
                        <b>{k.count}</b>
                      </span>
                    ))
                  ) : (
                    <p>No recurring concerns recorded.</p>
                  )}
                </div>
              </Panel>
              <Panel
                title="Customer preferences"
                sub="Features mentioned in positive feedback"
              >
                <div className="ad-keywords">
                  {list(d.preferences).length ? (
                    d.preferences.map((k) => (
                      <span key={k.word}>
                        {k.word}
                        <b>{k.count}</b>
                      </span>
                    ))
                  ) : (
                    <p>More reviews will reveal preferences.</p>
                  )}
                </div>
              </Panel>
            </div>
            <Panel
              title="Customer feedback"
              sub="Word counts are a guide. Read individual reviews for context."
            >
              <div className="ad-toolbar">
                <SearchBox
                  value={search}
                  onChange={setSearch}
                  placeholder="Search review text or product…"
                />
                <select
                  aria-label="Review rating"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                >
                  <option value="all">All ratings</option>
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} stars
                    </option>
                  ))}
                </select>
              </div>
              <div className="ad-review-list">
                {rows.length ? (
                  rows.map((r) => (
                    <article key={r.id}>
                      <div>
                        <strong>{r.product_name}</strong>
                        <span className="ad-stars">
                          {"★".repeat(r.rating)}
                          {"☆".repeat(5 - r.rating)}
                        </span>
                      </div>
                      <p>{r.text}</p>
                      <small>
                        {r.customer_name} · {date(r.created_at)}
                      </small>
                    </article>
                  ))
                ) : (
                  <Empty />
                )}
              </div>
            </Panel>
          </>
        )}
      </Busy>
    </>
  );
}

function Analytics() {
  const [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [query, setQuery] = useState("");
  const res = useData("/analytics" + query),
    d = res.data;
  return (
    <>
      <Head
        title="Business analytics"
        description="Explore trends and customer behavior using your stored transactions."
      />
      <form
        className="ad-datebar"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(`?start=${start}&end=${end}`);
        }}
      >
        <Field label="Start date">
          <input
            type="date"
            value={start}
            max={end || undefined}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="End date">
          <input
            type="date"
            value={end}
            min={start || undefined}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
        <button className="ad-btn ad-primary">Apply dates</button>
        <button
          type="button"
          className="ad-btn"
          onClick={() => {
            setStart("");
            setEnd("");
            setQuery("");
          }}
        >
          Reset
        </button>
      </form>
      <Busy {...res}>
        {d && (
          <>
            <div className="ad-stats">
              <Stat
                name="Revenue"
                value={money(d.kpis.revenue)}
                icon={Wallet}
                note="Non-cancelled, non-refunded order value"
              />
              <Stat
                name="Mean product price"
                value={money(d.price_stats.mean)}
                icon={Tags}
                note={`Median ${money(d.price_stats.median)}`}
              />
              <Stat
                name="Repeat customers"
                value={count(d.repeat_customers)}
                icon={Users}
                note="Customers with multiple purchases"
              />
              <Stat
                name="Inventory turnover"
                value={`${Number(d.inventory_turnover).toFixed(2)}×`}
                icon={TrendingUp}
                note="Unit-based turnover estimate"
              />
            </div>
            <div className="ad-two">
              {[
                ["Monthly sales", "monthly_sales", "area", "revenue", true],
                ["Daily revenue", "daily_revenue", "area", "revenue", true],
                ["Category revenue", "category_sales", "bar", "revenue", true],
                [
                  "Best-selling products",
                  "best_sellers",
                  "bar",
                  "quantity",
                  false,
                ],
                [
                  "Customer purchase trends",
                  "customer_trends",
                  "bar",
                  "customers",
                  false,
                ],
                [
                  "Payment method distribution",
                  "payment_methods",
                  "pie",
                  "value",
                  false,
                ],
                [
                  "Order status distribution",
                  "order_status",
                  "pie",
                  "value",
                  false,
                ],
                [
                  "Inventory distribution",
                  "inventory_distribution",
                  "bar",
                  "value",
                  false,
                ],
              ].map(([name, key, type, dataKey, isMoney]) => (
                <Panel key={key} title={name} sub="">
                  <Chart
                    data={list(d[key]).map((v) => ({
                      ...v,
                      name:
                        v.name?.length > 20
                          ? v.name.slice(0, 18) + "…"
                          : v.name,
                    }))}
                    type={type}
                    dataKey={dataKey}
                    moneyValue={isMoney}
                  />
                </Panel>
              ))}
              <Panel title="Customer spending groups">
                <Table headers={["Segment", "Customers", "Revenue"]}>
                  {list(d.segments).map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td>{s.customers}</td>
                      <td>{money(s.revenue)}</td>
                    </tr>
                  ))}
                </Table>
              </Panel>
              <Panel
                title="Product price statistics"
                sub="Across the current catalog"
              >
                <div className="ad-stat-list">
                  {[
                    ["Minimum", "min"],
                    ["Maximum", "max"],
                    ["Median", "median"],
                    ["Standard deviation", "std"],
                  ].map(([name, key]) => (
                    <div key={key}>
                      <span>{name}</span>
                      <strong>{money(d.price_stats[key])}</strong>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </>
        )}
      </Busy>
    </>
  );
}
const reportTypes = [
  ["daily", "Daily sales", "Daily order totals, tax and revenue."],
  ["monthly", "Monthly sales", "Month-by-month business performance."],
  ["products", "Product sales", "Units purchased and revenue by product."],
  ["categories", "Category sales", "Merchandise revenue across categories."],
  [
    "customers",
    "Customer purchases",
    "Purchase frequency and customer spending.",
  ],
  ["inventory", "Inventory", "Stock quantities and inventory valuation."],
  ["low-stock", "Low stock", "Products requiring replenishment."],
  ["payments", "Payments", "Simulated transaction and refund states."],
  [
    "comparisons",
    "Price comparison",
    "Recorded source prices and differences.",
  ],
  ["reviews", "Review keywords", "Frequently used words in customer reviews."],
];
function Reports() {
  const [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [format, setFormat] = useState("csv"),
    [busy, setBusy] = useState("");
  return (
    <>
      <Head
        title="Reports"
        description="Download useful business records as CSV or JSON."
      />
      <div className="ad-datebar">
        <Field label="Start date">
          <input
            type="date"
            max={end || undefined}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="End date">
          <input
            type="date"
            min={start || undefined}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
        <Field label="File format">
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="csv">CSV spreadsheet</option>
            <option value="json">JSON data</option>
          </select>
        </Field>
        <button
          className="ad-btn"
          onClick={() => {
            setStart("");
            setEnd("");
          }}
        >
          Clear dates
        </button>
      </div>
      <p className="ad-note">
        Date filters apply to dated records. Reports are also saved in
        timestamped folders on the server.
      </p>
      <div className="ad-report-grid">
        {reportTypes.map(([key, name, desc]) => (
          <section key={key} className="ad-report-card">
            <FileChartColumn size={28} />
            <h2>{name}</h2>
            <p>{desc}</p>
            <button
              className="ad-btn"
              disabled={!!busy}
              onClick={async () => {
                setBusy(key);
                await action(
                  () =>
                    download(
                      `/reports/${key}?format=${format}&start=${start}&end=${end}`,
                      `shopintel-${key}-${new Date().toISOString().slice(0, 10)}.${format}`,
                    ),
                  "Report downloaded",
                );
                setBusy("");
              }}
            >
              <Download size={17} />
              {busy === key
                ? "Downloading…"
                : `Download ${format.toUpperCase()}`}
            </button>
          </section>
        ))}
      </div>
    </>
  );
}
function StoreSettings() {
  const res = useData("/settings");
  const [form, setForm] = useState(null),
    [password, setPassword] = useState({ old_password: "", new_password: "" }),
    [busy, setBusy] = useState(false),
    [changing, setChanging] = useState(false);
  useEffect(() => {
    if (res.data) setForm(res.data);
  }, [res.data]);
  return (
    <>
      <Head
        title="Settings"
        description="Configure your store and protect administrator access."
      />
      <Busy {...res}>
        {form && (
          <div className="ad-two">
            <Panel
              title="Store preferences"
              sub="Delivery charges apply during checkout"
            >
              <form
                className="ad-padded"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  await action(
                    () =>
                      api("/settings", {
                        method: "PUT",
                        body: {
                          ...form,
                          delivery_charge: Number(form.delivery_charge),
                          free_delivery_threshold: Number(
                            form.free_delivery_threshold,
                          ),
                        },
                      }),
                    "Preferences saved",
                    res.reload,
                  );
                  setBusy(false);
                }}
              >
                <div className="ad-form-grid">
                  <Field label="Store name" wide>
                    <input
                      required
                      value={form.store_name || ""}
                      onChange={(e) =>
                        setForm({ ...form, store_name: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Delivery charge (₹)">
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.delivery_charge}
                      onChange={(e) =>
                        setForm({ ...form, delivery_charge: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Free delivery from (₹)">
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.free_delivery_threshold}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          free_delivery_threshold: e.target.value,
                        })
                      }
                    />
                  </Field>
                </div>
                <button className="ad-btn ad-primary ad-gap" disabled={busy}>
                  Save preferences
                </button>
                <p className="ad-note">
                  Prices exclude tax. Category rates can be configured in
                  Categories.
                </p>
              </form>
            </Panel>
            <Panel
              title="Administrator password"
              sub="Change the default before production use"
            >
              <form
                className="ad-padded"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setChanging(true);
                  if (
                    await action(
                      () =>
                        api("/auth/password", {
                          method: "POST",
                          body: password,
                        }),
                      "Password changed",
                    )
                  )
                    setPassword({ old_password: "", new_password: "" });
                  setChanging(false);
                }}
              >
                <div className="ad-form-grid">
                  <Field label="Current password" wide>
                    <input
                      required
                      type="password"
                      autoComplete="current-password"
                      value={password.old_password}
                      onChange={(e) =>
                        setPassword({
                          ...password,
                          old_password: e.target.value,
                        })
                      }
                    />
                  </Field>
                  <Field label="New password" wide>
                    <input
                      required
                      minLength={8}
                      type="password"
                      autoComplete="new-password"
                      value={password.new_password}
                      onChange={(e) =>
                        setPassword({
                          ...password,
                          new_password: e.target.value,
                        })
                      }
                    />
                  </Field>
                </div>
                <button
                  className="ad-btn ad-primary ad-gap"
                  disabled={changing}
                >
                  Change password
                </button>
                <p className="ad-note">
                  Use at least eight characters, including a letter and a
                  number.
                </p>
              </form>
            </Panel>
          </div>
        )}
      </Busy>
      <div className="ad-info">
        <ShieldCheck />
        <span>
          Demo account with fictional customers, sample prices and simulated
          payments.
        </span>
      </div>
    </>
  );
}

const groups = [
  ["STORE", [["dashboard", "Dashboard", LayoutDashboard]]],
  [
    "MANAGE",
    [
      ["products", "Products", Package],
      ["categories", "Categories", Tags],
      ["customers", "Customers", Users],
      ["orders", "Orders", ShoppingCart],
      ["payments", "Payments", CreditCard],
      ["inventory", "Inventory", Boxes],
      ["coupons", "Coupons", TicketPercent],
    ],
  ],
  [
    "REPORTING",
    [
      ["comparison", "Price comparison", SlidersHorizontal],
      ["scraping", "Web scraping", Globe],
      ["reviews", "Customer reviews", MessageSquare],
      ["analytics", "Business analytics", BarChart3],
      ["reports", "Reports", FileChartColumn],
    ],
  ],
];
export default function AdminRoutes() {
  const { user, logout } = useAuth(),
    location = useLocation();
  const [open, setOpen] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [dark, setDark] = useState(
      () => localStorage.getItem("shopintel_admin_dark") === "true",
    );
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);
  useEffect(() => {
    localStorage.setItem("shopintel_admin_dark", String(dark));
  }, [dark]);
  const current = [
    ...groups.flatMap((g) => g[1]),
    ["settings", "Settings"],
  ].find((x) => location.pathname.endsWith("/" + x[0]));
  return (
    <div
      className={`admin-app ${dark ? "ad-dark" : ""} ${collapsed ? "ad-collapsed" : ""}`}
    >
      <aside className={`ad-sidebar ${open ? "ad-open" : ""}`}>
        <Link className="ad-brand" to="/admin/dashboard">
          <span>
            <ShoppingBag size={23} />
          </span>
          <div>
            Shop<span>Intel</span>
            <small>ADMIN</small>
          </div>
        </Link>
        <button
          className="ad-mobile-close ad-icon-button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        >
          <X />
        </button>
        <div className="ad-workspace">
          <ShoppingCart size={23} />
          <span>
            <strong>ShopIntel store</strong>
            <small>Sample data</small>
          </span>
          <ChevronRight size={16} />
        </div>
        <nav>
          {groups.map(([name, items]) => (
            <div className="ad-nav-group" key={name}>
              <p>{name}</p>
              {items.map(([path, label, Icon]) => (
                <NavLink
                  key={path}
                  to={`/admin/${path}`}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="ad-sidebar-bottom">
          <NavLink to="/admin/settings">
            <Settings size={20} />
            <span>Settings</span>
          </NavLink>
          <button onClick={logout}>
            <LogOut size={20} />
            <span>Log out</span>
          </button>
          <div className="ad-user">
            <span className="ad-avatar">{user?.name?.[0] || "A"}</span>
            <div>
              <strong>{user?.name || "Administrator"}</strong>
              <small>Administrator</small>
            </div>
            <button
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed(!collapsed)}
            >
              <ChevronsLeft size={19} />
            </button>
          </div>
        </div>
      </aside>
      {open && (
        <button
          className="ad-shade"
          aria-label="Close sidebar"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="ad-main">
        <header className="ad-topbar">
          <div>
            <button
              className="ad-mobile-toggle ad-icon-button"
              aria-label="Open menu"
              onClick={() => setOpen(true)}
            >
              <Menu />
            </button>
            <span>Workspace</span>
            <ChevronRight size={15} />
            <strong>{current?.[1] || "Dashboard"}</strong>
          </div>
          <div>
            <span className="ad-demo">Demo data</span>
            <Link className="ad-store-link" to="/">
              <ExternalLink size={16} />
              View store
            </Link>
            <button
              className="ad-icon-button"
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <span className="ad-avatar">{user?.name?.[0] || "A"}</span>
          </div>
        </header>
        <main className="ad-content">
          <Routes>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="customers" element={<Customers />} />
            <Route path="orders" element={<Orders />} />
            <Route path="payments" element={<Payments />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="comparison" element={<Comparisons />} />
            <Route path="scraping" element={<Scraping />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<StoreSettings />} />
            <Route
              path="*"
              element={<Navigate to="/admin/dashboard" replace />}
            />
          </Routes>
          <footer className="ad-footer">
            <span>ShopIntel · Product & customer intelligence</span>
            <span>Demo data · Simulated payments</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
