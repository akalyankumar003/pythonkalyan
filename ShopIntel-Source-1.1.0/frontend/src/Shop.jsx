import { receiptHtml } from "./receipt";
import useData from "./useData";
import { Dialog, ProductImage } from "./components";
import React, {
  useState,
  useEffect,
  useRef,
  createContext,
  useContext,
} from "react";
import {
  Routes,
  Route,
  Link,
  Navigate,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ShoppingBag,
  Search,
  Heart,
  User,
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  Star,
  Plus,
  Minus,
  Trash2,
  Package,
  Truck,
  ShieldCheck,
  Headphones,
  Smartphone,
  Laptop,
  Watch,
  Shirt,
  Armchair,
  BookOpen,
  Dumbbell,
  Sparkles,
  SlidersHorizontal,
  MapPin,
  Wallet,
  CreditCard,
  Banknote,
  CheckCircle2,
  Download,
  LogOut,
  ZoomIn,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";
import { api, money, useAuth, notify } from "./api";
import "./shop.css";

const WishlistContext = createContext(new Set());
const changeEvent = () => window.dispatchEvent(new Event("shopintel-change"));
const date = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const icons = {
  Smartphones: Smartphone,
  Laptops: Laptop,
  Electronics: Watch,
  Headphones: Headphones,
  Fashion: Shirt,
  Footwear: ShoppingBag,
  "Home appliances": Package,
  Furniture: Armchair,
  Books: BookOpen,
  Accessories: Watch,
  "Beauty and personal care": Sparkles,
  "Sports and fitness": Dumbbell,
};
function Loading() {
  return (
    <div className="s-state">
      <LoaderCircle className="s-spin" size={30} />
      <p>Loading…</p>
    </div>
  );
}
function ErrorState({ message, retry }) {
  return (
    <div className="s-state">
      <Package size={38} />
      <h2>Something didn’t load</h2>
      <p>{message}</p>
      <button className="s-btn" onClick={retry}>
        Try again
      </button>
    </div>
  );
}
function Empty({
  title = "Nothing here yet",
  text = "Browse the catalog to get started.",
  action,
}) {
  return (
    <div className="s-state">
      <span className="s-empty-icon">
        <ShoppingBag size={36} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action || (
        <Link className="s-btn s-primary" to="/products">
          Browse products
        </Link>
      )}
    </div>
  );
}
function CustomerOnly({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  return user?.role === "customer" ? (
    children
  ) : (
    <Navigate
      to="/user/login"
      state={{ from: location.pathname + location.search }}
      replace
    />
  );
}
function Stars({ rating = 0, count }) {
  return (
    <span className="s-stars">
      <Star size={14} fill="currentColor" />
      <b>{Number(rating).toFixed(1)}</b>
      {count !== undefined && <small>({count})</small>}
    </span>
  );
}
function useActions() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const guard = () => {
    if (user?.role === "customer") return true;
    notify("Sign in with a customer account to shop.", "info");
    navigate("/user/login", {
      state: { from: location.pathname + location.search },
    });
    return false;
  };
  return {
    add: async (p, quantity = 1) => {
      if (!guard()) return;
      await api("/cart", {
        method: "POST",
        body: { product_id: p.id, quantity },
      });
      changeEvent();
      notify(p.name + " added to your bag");
    },
    wish: async (id) => {
      if (!guard()) return;
      const r = await api("/wishlist/" + id, { method: "POST" });
      changeEvent();
      notify(r.saved ? "Saved to your wishlist" : "Removed from your wishlist");
      return r.saved;
    },
  };
}
function ProductCard({ product: p }) {
  const saved = useContext(WishlistContext).has(p.id);
  const { add, wish } = useActions();
  const [busy, setBusy] = useState(false);
  const discount =
    p.original_price > p.price
      ? Math.round((1 - p.price / p.original_price) * 100)
      : 0;
  return (
    <article className="s-product-card">
      <div className="s-product-photo">
        <Link to={"/products/" + p.id} aria-label={"View " + p.name}>
          <ProductImage src={p.image} alt={p.name} loading="lazy" />
        </Link>
        {discount > 0 && <span className="s-discount">{discount}% OFF</span>}
        <button
          className={"s-heart " + (saved ? "is-saved" : "")}
          aria-label={
            (saved ? "Remove " : "Save ") +
            p.name +
            (saved ? " from wishlist" : " to wishlist")
          }
          onClick={() => wish(p.id).catch((e) => notify(e.message, "error"))}
        >
          <Heart size={19} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="s-product-info">
        <span className="s-brand">{p.brand}</span>
        <Link className="s-product-name" to={"/products/" + p.id}>
          {p.name}
        </Link>
        <Stars rating={p.rating} count={p.review_count || 0} />
        <div className="s-product-bottom">
          <div>
            <strong>{money(p.price)}</strong>
            {discount > 0 && <del>{money(p.original_price)}</del>}
          </div>
          <button
            className="s-add"
            aria-label={"Add " + p.name + " to bag"}
            disabled={busy || p.stock < 1}
            onClick={async () => {
              setBusy(true);
              try {
                await add(p);
              } catch (e) {
                notify(e.message, "error");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? (
              <LoaderCircle className="s-spin" size={17} />
            ) : (
              <Plus size={18} />
            )}
          </button>
        </div>
        <small className={"s-stock " + (!p.stock ? "out" : "")}>
          {!p.stock
            ? "Out of stock"
            : p.stock <= p.min_stock
              ? "Only " + p.stock + " left"
              : "In stock"}
        </small>
      </div>
    </article>
  );
}
function Heading({ title, eyebrow, to, link = "View all products" }) {
  return (
    <div className="s-section-heading">
      <div>
        {eyebrow && <span className="s-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {to && (
        <Link className="s-text-link" to={to}>
          {link}
        </Link>
      )}
    </div>
  );
}
function ProductGrid({ resource }) {
  return resource.loading ? (
    <Loading />
  ) : resource.error ? (
    <ErrorState message={resource.error} retry={resource.reload} />
  ) : resource.data?.items?.length ? (
    <div className="s-product-grid">
      {resource.data.items.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  ) : (
    <Empty
      title="No products found"
      text="Try a different search or category."
    />
  );
}
function Header() {
  const { user } = useAuth();
  const nav = useNavigate(),
    location = useLocation();
  const [query, setQuery] = useState(""),
    [open, setOpen] = useState(false),
    [count, setCount] = useState(0);
  const cats = useData("/categories");
  useEffect(() => {
    setOpen(false);
    setQuery(new URLSearchParams(location.search).get("search") || "");
  }, [location.pathname, location.search]);
  useEffect(() => {
    let active = true;
    const update = () => {
      if (user?.role !== "customer") {
        setCount(0);
        return;
      }
      api("/cart")
        .then((c) => {
          if (active) setCount(c.items.reduce((n, i) => n + i.quantity, 0));
        })
        .catch(() => {});
    };
    update();
    window.addEventListener("shopintel-change", update);
    return () => {
      active = false;
      window.removeEventListener("shopintel-change", update);
    };
  }, [user]);
  return (
    <>
      <div className="s-topbar">
        <span>ShopIntel / Online store</span>
        <span>Demo store · No real payments</span>
      </div>
      <header className="s-header">
        <div className="s-container s-header-main">
          <Link to="/" className="s-logo">
            <span>
              <ShoppingBag size={23} />
            </span>
            shop<b>intel</b>
            <i />
          </Link>
          <form
            className="s-search"
            onSubmit={(e) => {
              e.preventDefault();
              nav("/products?search=" + encodeURIComponent(query));
            }}
          >
            <Search size={19} />
            <input
              aria-label="Search products"
              placeholder="Search products, brands or SKU"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button>Search</button>
          </form>
          <div className="s-header-actions">
            <Link
              className="s-account"
              to={
                user?.role === "admin"
                  ? "/admin/dashboard"
                  : user
                    ? "/profile"
                    : "/user/login"
              }
            >
              <User size={22} />
              <span>{user ? "Hi, " + user.name.split(" ")[0] : "Sign in"}</span>
            </Link>
            <Link to="/wishlist" aria-label="Wishlist">
              <Heart size={22} />
            </Link>
            <Link
              className="s-bag"
              to="/cart"
              aria-label={"Shopping bag with " + count + " items"}
            >
              <ShoppingBag size={22} />
              {count > 0 && <b>{count}</b>}
            </Link>
            <button
              className="s-mobile-toggle"
              onClick={() => setOpen(!open)}
              aria-label="Toggle navigation"
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <nav className={"s-nav " + (open ? "is-open" : "")}>
          <div className="s-container">
            <Link className="s-all" to="/products">
              <Menu size={17} />
              All categories
            </Link>
            {(cats.data || []).slice(0, 6).map((c) => (
              <Link
                to={"/products?category=" + encodeURIComponent(c.name)}
                key={c.id}
              >
                {c.name}
              </Link>
            ))}
            <Link to="/products?sort=newest">New arrivals</Link>
            <Link className="s-admin-link" to="/admin/login">
              Admin portal
            </Link>
          </div>
        </nav>
      </header>
    </>
  );
}
function Footer() {
  return (
    <footer className="s-footer">
      <div className="s-container s-footer-grid">
        <div>
          <Link className="s-logo" to="/">
            <span>
              <ShoppingBag size={22} />
            </span>
            shop<b>intel</b>
            <i />
          </Link>
          <p>
            Products for work, home and everyday use.
            <br />
            Browse, compare and keep track of your orders.
          </p>
          <small>Demo store</small>
        </div>
        <div>
          <h3>Shop</h3>
          <Link to="/products">Shop all products</Link>
          <Link to="/products?sort=newest">New arrivals</Link>
          <Link to="/products?sort=rating">Customer favourites</Link>
        </div>
        <div>
          <h3>Your account</h3>
          <Link to="/orders">Your orders</Link>
          <Link to="/wishlist">Your wishlist</Link>
          <Link to="/profile">Account & addresses</Link>
        </div>
        <div>
          <ShieldCheck size={25} />
          <h3>About this store</h3>
          <p>
            Prices and inventory are sample data. Payments are simulated.
            Product prices exclude applicable tax.
          </p>
        </div>
      </div>
      <div className="s-container s-footer-bottom">
        <span>© {new Date().getFullYear()} ShopIntel. Demo store.</span>
        <Link to="/admin/login">Management portal</Link>
        <span>INR ₹ · India</span>
      </div>
    </footer>
  );
}
function Home() {
  const { user } = useAuth();
  const featured = useData("/products?limit=8");
  const latest = useData("/products?sort=newest&limit=4");
  const cats = useData("/categories");
  const recent = useData("/recent", user?.role === "customer");
  const hero = featured.data?.items?.[0];
  return (
    <div className="s-container">
      <section className="store-intro" aria-labelledby="store-heading">
        <div className="store-intro-copy">
          <span className="store-caption">The ShopIntel store</span>
          <h1 id="store-heading">
            Find what
            <br />
            you need.
          </h1>
          <p>
            Phones, laptops, home essentials and more. Compare the details and
            choose what works for you.
          </p>
          <Link className="s-btn s-primary" to="/products">
            Shop all products <ChevronRight size={18} />
          </Link>
          <div className="store-shortcuts">
            <Link to="/products?category=Electronics">Electronics</Link>
            <span>/</span>
            <Link to="/products?category=Home%20appliances">Home</Link>
            <span>/</span>
            <Link to="/products?category=Fashion">Fashion</Link>
          </div>
        </div>
        {hero ? (
          <Link
            className="store-feature"
            to={"/products/" + hero.id}
            aria-label={"View " + hero.name}
          >
            <span className="store-feature-label">In focus</span>
            <ProductImage src={hero.image} alt={hero.name} />
            <div className="store-feature-details">
              <div>
                <small>{hero.brand}</small>
                <h2>{hero.name}</h2>
                <span>
                  {money(hero.price)} <small>before tax</small>
                </span>
              </div>
              <span className="store-feature-arrow">
                <ChevronRight size={23} />
              </span>
            </div>
          </Link>
        ) : (
          <div className="store-feature store-feature-placeholder">
            <Package size={50} />
            <p>
              {featured.error
                ? "Browse the catalog below"
                : "Loading products…"}
            </p>
          </div>
        )}
      </section>
      <section className="s-section store-categories">
        <Heading title="Shop by category" to="/products" link="View all" />
        {cats.error ? (
          <ErrorState message={cats.error} retry={cats.reload} />
        ) : (
          <div className="s-category-grid">
            {(cats.data || []).map((c) => {
              const Icon = icons[c.name] || Package;
              return (
                <Link
                  to={"/products?category=" + encodeURIComponent(c.name)}
                  key={c.id}
                >
                  <Icon size={23} strokeWidth={1.5} />
                  <strong>{c.name}</strong>
                </Link>
              );
            })}
          </div>
        )}
      </section>
      <section className="s-section">
        <Heading title="Browse the collection" to="/products" />
        <ProductGrid resource={featured} />
      </section>
      <section
        className="store-category-links"
        aria-label="Popular departments"
      >
        <Link to="/products?category=Laptops">
          <Laptop size={29} />
          <div>
            <h2>Laptops & work essentials</h2>
            <p>Check the specs before you decide.</p>
          </div>
          <ChevronRight size={20} />
        </Link>
        <Link to="/products?category=Furniture">
          <Armchair size={29} />
          <div>
            <h2>For your home</h2>
            <p>Furniture for the spaces you use every day.</p>
          </div>
          <ChevronRight size={20} />
        </Link>
      </section>
      <section className="s-section">
        <Heading
          title="Recently added"
          to="/products?sort=newest"
          link="View new arrivals"
        />
        <ProductGrid resource={latest} />
      </section>
      {recent.data?.length > 0 && (
        <section className="s-section">
          <Heading title="Recently viewed" />
          <div className="s-product-grid">
            {recent.data.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
      <section className="store-offer">
        <div>
          <span className="store-caption">Store offer</span>
          <h2>10% off with WELCOME10</h2>
          <p>
            On eligible demo orders of ₹500 or more. Maximum discount applies.
          </p>
        </div>
        <Link className="s-btn" to="/products">
          Browse products <ChevronRight size={17} />
        </Link>
      </section>
    </div>
  );
}
function Catalog() {
  const [params, setParams] = useSearchParams();
  const products = useData("/products?limit=12&" + params.toString()),
    cats = useData("/categories");
  const [filters, setFilters] = useState(false),
    [min, setMin] = useState(params.get("min_price") || ""),
    [max, setMax] = useState(params.get("max_price") || ""),
    [brand, setBrand] = useState(params.get("brand") || "");
  useEffect(() => {
    setMin(params.get("min_price") || "");
    setMax(params.get("max_price") || "");
    setBrand(params.get("brand") || "");
  }, [params]);
  function filter(k, v) {
    const p = new URLSearchParams(params);
    v ? p.set(k, v) : p.delete(k);
    p.delete("page");
    setParams(p);
  }
  const page = Number(params.get("page") || 1);
  return (
    <div className="s-container s-catalog">
      <div className="s-breadcrumb">
        <Link to="/">Home</Link>
        <ChevronRight size={14} />
        <span>Shop</span>
      </div>
      <div className="s-page-heading">
        <div>
          <span className="s-eyebrow">Products</span>
          <h1>
            {params.get("search")
              ? "Results for “" + params.get("search") + "”"
              : params.get("category") || "All products"}
          </h1>
          <p>{products.data?.total ?? "…"} products</p>
        </div>
        <span className="s-pill">Sample prices · Excludes tax</span>
      </div>
      <div className="s-catalog-toolbar">
        <button
          className="s-btn s-filter-toggle"
          onClick={() => setFilters(!filters)}
        >
          <SlidersHorizontal size={17} />
          Filters
        </button>
        <div className="s-filter-chips">
          {["search", "category", "brand", "min_price", "max_price", "rating"]
            .filter((k) => params.has(k))
            .map((k) => (
              <button key={k} onClick={() => filter(k, "")}>
                {k.includes("price")
                  ? (k === "min_price" ? "From " : "Under ") +
                    money(params.get(k))
                  : k === "rating"
                    ? params.get(k) + "+ stars"
                    : params.get(k)}
                <X size={14} />
              </button>
            ))}
        </div>
        <label>
          Sort by
          <select
            aria-label="Sort products"
            value={params.get("sort") || "featured"}
            onChange={(e) => filter("sort", e.target.value)}
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="rating">Top rated</option>
            <option value="newest">Newest arrivals</option>
          </select>
        </label>
      </div>
      <div className="s-catalog-layout">
        <aside className={"s-filters " + (filters ? "is-open" : "")}>
          <div>
            <h3>Filter by</h3>
            <button
              className="s-text-link"
              onClick={() => {
                setParams({});
                setMin("");
                setMax("");
                setBrand("");
              }}
            >
              Reset all
            </button>
          </div>
          <fieldset>
            <legend>Category</legend>
            <label>
              <input
                type="radio"
                name="category"
                checked={!params.get("category")}
                onChange={() => filter("category", "")}
              />
              All categories
            </label>
            {(cats.data || []).map((c) => (
              <label key={c.id}>
                <input
                  type="radio"
                  name="category"
                  checked={params.get("category") === c.name}
                  onChange={() => filter("category", c.name)}
                />
                {c.name}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Price range</legend>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const p = new URLSearchParams(params);
                min ? p.set("min_price", min) : p.delete("min_price");
                max ? p.set("max_price", max) : p.delete("max_price");
                p.delete("page");
                setParams(p);
              }}
            >
              <input
                className="s-input"
                type="number"
                min="0"
                max={max || undefined}
                aria-label="Minimum price"
                placeholder="Minimum price (₹)"
                value={min}
                onChange={(e) => setMin(e.target.value)}
              />
              <input
                className="s-input"
                type="number"
                min={min || 0}
                aria-label="Maximum price"
                placeholder="Maximum price (₹)"
                value={max}
                onChange={(e) => setMax(e.target.value)}
              />
              <button className="s-btn">Apply price</button>
            </form>
          </fieldset>
          <fieldset>
            <legend>Brand</legend>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                filter("brand", brand);
              }}
            >
              <input
                className="s-input"
                aria-label="Filter brand"
                placeholder="Enter a brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
              <button className="s-btn">Apply brand</button>
            </form>
          </fieldset>
          <fieldset>
            <legend>Customer rating</legend>
            {[4, 3, 2].map((r) => (
              <label key={r}>
                <input
                  type="radio"
                  name="rating"
                  checked={Number(params.get("rating")) === r}
                  onChange={() => filter("rating", r)}
                />
                <Star size={15} fill="#d8a037" color="#d8a037" />
                {r} stars & up
              </label>
            ))}
          </fieldset>
        </aside>
        <div>
          <ProductGrid resource={products} />
          {products.data?.pages > 1 && (
            <div className="s-pagination">
              <button
                className="s-btn"
                disabled={page <= 1}
                onClick={() => {
                  const p = new URLSearchParams(params);
                  p.set("page", page - 1);
                  setParams(p);
                }}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <span>
                Page {page} of {products.data.pages}
              </span>
              <button
                className="s-btn"
                disabled={page >= products.data.pages}
                onClick={() => {
                  const p = new URLSearchParams(params);
                  p.set("page", page + 1);
                  setParams(p);
                }}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
function Modal(props) {
  return <Dialog {...props} />;
}
function ReviewForm({ id, reload }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  if (!user)
    return (
      <Link className="s-btn" to="/user/login">
        Sign in to review
      </Link>
    );
  if (user.role !== "customer") return null;
  return (
    <>
      <button className="s-btn" onClick={() => setOpen(!open)}>
        Write a review
      </button>
      {open && (
        <form
          className="s-review-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              values = Object.fromEntries(new FormData(form));
            setBusy(true);
            try {
              await api("/products/" + id + "/reviews", {
                method: "POST",
                body: { rating: Number(values.rating), text: values.text },
              });
              notify("Thank you for sharing your review");
              setOpen(false);
              reload();
            } catch (e) {
              notify(e.message, "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Rating
            <select name="rating">
              {[5, 4, 3, 2, 1].map((r) => (
                <option value={r} key={r}>
                  {r} stars
                </option>
              ))}
            </select>
          </label>
          <label>
            Your review
            <textarea
              name="text"
              minLength={3}
              maxLength={2000}
              required
              rows={4}
            />
          </label>
          <small>Reviews are available after a delivered purchase.</small>
          <button className="s-btn s-primary" disabled={busy}>
            Submit review
          </button>
        </form>
      )}
    </>
  );
}
function Detail() {
  const { id } = useParams();
  const { user } = useAuth();
  const result = useData("/products/" + id),
    { add, wish } = useActions();
  const saved = useContext(WishlistContext).has(Number(id));
  const [index, setIndex] = useState(0),
    [quantity, setQuantity] = useState(1),
    [zoom, setZoom] = useState(false),
    [tab, setTab] = useState("details"),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setIndex(0);
    setQuantity(1);
    setTab("details");
    if (user?.role === "customer")
      api("/recent/" + id, { method: "POST" }).catch(() => {});
  }, [id, user?.id]);
  if (result.loading) return <Loading />;
  if (result.error)
    return <ErrorState message={result.error} retry={result.reload} />;
  const p = result.data,
    images = [...new Set([p.image, ...(p.images || [])])],
    discount =
      p.original_price > p.price
        ? Math.round((1 - p.price / p.original_price) * 100)
        : 0;
  return (
    <div className="s-container s-detail">
      <div className="s-breadcrumb">
        <Link to="/">Home</Link>
        <ChevronRight size={14} />
        <Link to={"/products?category=" + encodeURIComponent(p.category)}>
          {p.category}
        </Link>
        <ChevronRight size={14} />
        <span>{p.name}</span>
      </div>
      <div className="s-detail-grid">
        <div>
          <button
            className="s-detail-image"
            onClick={() => setZoom(true)}
            aria-label="Zoom product image"
          >
            <ProductImage
              src={images[index]}
              alt={p.name + " view " + (index + 1)}
            />
            <span>
              <ZoomIn size={18} />
              Click to zoom
            </span>
          </button>
          <div className="s-thumbnails">
            {images.map((src, i) => (
              <button
                className={i === index ? "active" : ""}
                key={src}
                onClick={() => setIndex(i)}
                aria-label={"Product image " + (i + 1)}
              >
                <ProductImage
                  src={src}
                  alt={p.name + " thumbnail " + (i + 1)}
                />
              </button>
            ))}
          </div>
        </div>
        <div className="s-detail-copy">
          <span className="s-brand">{p.brand}</span>
          <h1>{p.name}</h1>
          <Stars rating={p.rating} count={p.review_count} />
          <div className="s-detail-prices">
            <strong>{money(p.price)}</strong>
            {discount > 0 && (
              <>
                <del>{money(p.original_price)}</del>
                <span className="s-discount">Save {discount}%</span>
              </>
            )}
          </div>
          <p className="s-muted">
            Sample price. Excludes {p.tax_rate}% applicable tax.
          </p>
          <p>{p.description?.replace(/\s*Demonstration listing:.*$/s, "")}</p>
          <span className={"s-stock " + (!p.stock ? "out" : "")}>
            {p.stock > 0 ? p.stock + " units available" : "Out of stock"}
          </span>
          <div className="s-buy-row">
            <div className="s-quantity">
              <button
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => setQuantity(quantity - 1)}
              >
                <Minus size={16} />
              </button>
              <span>{quantity}</span>
              <button
                aria-label="Increase quantity"
                disabled={quantity >= p.stock || quantity >= 99}
                onClick={() => setQuantity(quantity + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              className="s-btn s-primary"
              disabled={busy || !p.stock}
              onClick={async () => {
                setBusy(true);
                try {
                  await add(p, quantity);
                } catch (e) {
                  notify(e.message, "error");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <ShoppingBag size={18} />
              {busy ? "Adding…" : "Add to bag"}
            </button>
            <button
              className={"s-btn " + (saved ? "s-saved" : "")}
              aria-label="Save product to wishlist"
              onClick={() =>
                wish(p.id).catch((e) => notify(e.message, "error"))
              }
            >
              <Heart size={20} fill={saved ? "currentColor" : "none"} />
            </button>
          </div>
          <div className="s-delivery-info">
            <Truck size={22} />
            <div>
              <b>Delivery in this demo</b>
              <small>
                Delivery charges are shown at checkout. No items are shipped.
              </small>
            </div>
          </div>
          <div className="s-delivery-info">
            <ShieldCheck size={22} />
            <div>
              <b>About this store</b>
              <small>
                This is a demo store. No real payments or deliveries.
              </small>
            </div>
          </div>
          <small className="s-muted">Product code: {p.sku}</small>
        </div>
      </div>
      <section className="s-product-tabs">
        <div className="s-tabs">
          {[
            ["details", "Product details"],
            ["reviews", "Reviews (" + (p.review_count || 0) + ")"],
            ["comparison", "Price comparison"],
          ].map(([key, title]) => (
            <button
              className={tab === key ? "active" : ""}
              key={key}
              onClick={() => setTab(key)}
            >
              {title}
            </button>
          ))}
        </div>
        {tab === "details" ? (
          <div>
            <h2>Details & specifications</h2>
            <p>{p.description?.replace(/\s*Demonstration listing:.*$/s, "")}</p>
            <dl className="s-specs">
              {Object.entries(p.specifications || {}).map(([k, v]) => (
                <div key={k}>
                  <dt>{k.replaceAll("_", " ")}</dt>
                  <dd>
                    {typeof v === "object" ? JSON.stringify(v) : String(v)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : tab === "reviews" ? (
          <div className="s-reviews">
            <aside>
              <strong>{Number(p.rating).toFixed(1)}</strong>
              <Stars rating={p.rating} />
              <p>Based on {p.review_count} reviews</p>
              <ReviewForm id={p.id} reload={result.reload} />
            </aside>
            <div>
              {p.reviews?.length ? (
                p.reviews.map((r, i) => (
                  <article key={r.id || i}>
                    <div>
                      <b>{r.name || "Customer"}</b>
                      <Stars rating={r.rating} />
                    </div>
                    <small>{date(r.created_at)}</small>
                    <p>{r.text}</p>
                  </article>
                ))
              ) : (
                <p>
                  No reviews yet. You can leave a review after your order is
                  delivered.
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            <h2>Compare recorded prices</h2>
            <p className="s-muted">
              Recorded prices are snapshots. Compare the same model, currency
              and tax treatment.
            </p>
            {p.comparisons?.length ? (
              p.comparisons.map((c, i) => (
                <div className="s-comparison" key={c.id || i}>
                  <span>
                    <b>{c.source}</b>
                    <small>
                      {c.is_demo ? "Demonstration data" : "Recorded source"} ·{" "}
                      {date(c.created_at)}
                    </small>
                  </span>
                  <strong>
                    {c.currency && c.currency !== "INR"
                      ? c.currency + " " + Number(c.price).toFixed(2)
                      : money(c.price)}
                  </strong>
                  {/^https?:\/\//.test(c.url || "") ? (
                    <a
                      className="s-text-link"
                      href={c.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View source
                    </a>
                  ) : (
                    <small>Local demo</small>
                  )}
                </div>
              ))
            ) : (
              <p>No recorded comparisons for this product yet.</p>
            )}
          </>
        )}
      </section>
      {p.similar?.length > 0 && (
        <section className="s-section">
          <Heading title="You might also like" eyebrow="Related products" />
          <div className="s-product-grid">
            {p.similar.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
      {zoom && (
        <Modal title={p.name} onClose={() => setZoom(false)}>
          <ProductImage className="s-zoom" src={images[index]} alt={p.name} />
        </Modal>
      )}
    </div>
  );
}
function Summary({ cart, children }) {
  return (
    <aside className="s-order-summary">
      <h3>Order summary</h3>
      <div>
        <span>Subtotal</span>
        <strong>{money(cart.subtotal)}</strong>
      </div>
      {cart.discount > 0 && (
        <div className="s-savings">
          <span>Discount {cart.coupon ? "(" + cart.coupon + ")" : ""}</span>
          <strong>−{money(cart.discount)}</strong>
        </div>
      )}
      <div>
        <span>
          Tax <small>(by category)</small>
        </span>
        <strong>{money(cart.tax)}</strong>
      </div>
      <div>
        <span>Delivery</span>
        <strong>{cart.delivery ? money(cart.delivery) : "Free"}</strong>
      </div>
      <div className="s-order-total">
        <span>Total</span>
        <strong>{money(cart.total)}</strong>
      </div>
      {children}
      <p>
        <LockKeyhole size={15} />
        Demo checkout. No real charges.
      </p>
    </aside>
  );
}
function Cart() {
  const resource = useData("/cart"),
    saved = useContext(WishlistContext),
    { wish } = useActions();
  const [busy, setBusy] = useState(false),
    [coupon, setCoupon] = useState("");
  async function mutate(path, method, body) {
    setBusy(true);
    try {
      await api(path, { method, body });
      resource.reload();
      changeEvent();
      return true;
    } catch (e) {
      notify(e.message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (resource.loading && !resource.data) return <Loading />;
  if (resource.error)
    return <ErrorState message={resource.error} retry={resource.reload} />;
  const cart = resource.data;
  if (!cart?.items?.length)
    return (
      <div className="s-container">
        <Empty
          title="Your bag is empty"
          text="Add a product to see your order total here."
        />
      </div>
    );
  return (
    <div className="s-container s-page">
      <div className="s-page-heading">
        <h1>
          Your shopping bag{" "}
          <small>({cart.items.reduce((n, i) => n + i.quantity, 0)})</small>
        </h1>
        <Link className="s-text-link" to="/products">
          Continue shopping
        </Link>
      </div>
      <div className="s-cart-layout">
        <div className="s-cart-list">
          {cart.items.map(({ product: p, quantity }) => (
            <article className="s-cart-item" key={p.id}>
              <Link to={"/products/" + p.id}>
                <ProductImage src={p.image} alt={p.name} />
              </Link>
              <div>
                <span className="s-brand">{p.brand}</span>
                <Link to={"/products/" + p.id}>
                  <h3>{p.name}</h3>
                </Link>
                <p>
                  {money(p.price)} each · {p.tax_rate}% tax
                </p>
                <div className="s-cart-actions">
                  <button
                    disabled={busy}
                    onClick={async () => {
                      try {
                        if (!saved.has(p.id)) await wish(p.id);
                        if (await mutate("/cart/" + p.id, "DELETE"))
                          notify("Item saved for later");
                      } catch (e) {
                        notify(e.message, "error");
                      }
                    }}
                  >
                    Save for later
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => mutate("/cart/" + p.id, "DELETE")}
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                </div>
              </div>
              <div className="s-cart-end">
                <strong>{money(p.price * quantity)}</strong>
                <div className="s-quantity">
                  <button
                    disabled={busy || quantity <= 1}
                    onClick={() =>
                      mutate("/cart/" + p.id, "PUT", { quantity: quantity - 1 })
                    }
                    aria-label={"Decrease " + p.name + " quantity"}
                  >
                    <Minus size={15} />
                  </button>
                  <span>{quantity}</span>
                  <button
                    disabled={busy || quantity >= p.stock}
                    onClick={() =>
                      mutate("/cart/" + p.id, "PUT", { quantity: quantity + 1 })
                    }
                    aria-label={"Increase " + p.name + " quantity"}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))}
          <p className="s-note">
            <ShieldCheck size={20} />
            All prices are sample data and exclude tax. The bill includes
            applicable category tax.
          </p>
        </div>
        <div>
          <Summary cart={cart}>
            <Link className="s-btn s-primary s-full" to="/checkout">
              Continue to checkout
            </Link>
          </Summary>
          <form
            className="s-coupon"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await mutate("/cart/coupon", "POST", { code: coupon }))
                setCoupon("");
            }}
          >
            <label htmlFor="coupon-code">Have a coupon?</label>
            <div>
              <input
                id="coupon-code"
                required
                placeholder="Coupon code"
                value={coupon}
                onChange={(e) => setCoupon(e.target.value.toUpperCase())}
              />
              <button className="s-btn" disabled={busy}>
                Apply
              </button>
            </div>
            <small>Try WELCOME10 on eligible orders.</small>
            {cart.coupon && (
              <button
                className="s-text-link"
                type="button"
                disabled={busy}
                onClick={() => mutate("/cart/coupon", "POST", { code: "" })}
              >
                Remove coupon
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
const addressFields = [
  ["name", "Full name", "text"],
  ["phone", "Mobile number", "tel"],
  ["email", "Email address", "email"],
  ["house", "House / building", "text"],
  ["street", "Street / locality", "text"],
  ["city", "City", "text"],
  ["state", "State", "text"],
  ["pincode", "PIN code", "text"],
];
function AddressFields({ value, setValue }) {
  return (
    <div className="s-form-grid">
      {addressFields.map(([key, label, type]) => (
        <label key={key}>
          {label}
          <input
            className="s-input"
            type={type}
            required
            value={value[key] || ""}
            onChange={(e) => setValue({ ...value, [key]: e.target.value })}
            pattern={
              key === "phone"
                ? "[6-9][0-9]{9}"
                : key === "pincode"
                  ? "[1-9][0-9]{5}"
                  : undefined
            }
            maxLength={key === "phone" ? 10 : key === "pincode" ? 6 : 150}
          />
        </label>
      ))}
    </div>
  );
}
function Receipt({ order: o }) {
  function downloadReceipt() {
    const blob = new Blob([receiptHtml(o)], {
      type: "text/html;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "receipt-" + o.id + ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="s-receipt-card">
      <div className="s-receipt-meta">
        <span>
          ORDER NUMBER<strong>{o.id}</strong>
        </span>
        <span>
          ORDER DATE<strong>{date(o.created_at)}</strong>
        </span>
        <span>
          PAYMENT<strong>{o.payment_status}</strong>
        </span>
      </div>
      {(o.items || []).map((p, i) => (
        <div className="s-receipt-line" key={p.id || i}>
          <span>
            {p.name} × {p.quantity}
          </span>
          <strong>{money(p.price * p.quantity)}</strong>
        </div>
      ))}
      <div className="s-receipt-totals">
        <span>
          Subtotal<b>{money(o.subtotal)}</b>
        </span>
        <span>
          Discount<b>−{money(o.discount)}</b>
        </span>
        <span>
          Tax<b>{money(o.tax)}</b>
        </span>
        <span>
          Delivery<b>{money(o.delivery)}</b>
        </span>
        <strong>
          Total<b>{money(o.total)}</b>
        </strong>
      </div>
      <button className="s-btn" onClick={downloadReceipt}>
        <Download size={17} />
        Download receipt
      </button>
    </div>
  );
}
function Checkout() {
  const { user } = useAuth();
  const cart = useData("/cart"),
    saved = useData("/addresses");
  const [address, setAddress] = useState({
      name: user.name,
      email: user.email,
      phone: user.mobile,
    }),
    [method, setMethod] = useState("cod"),
    [save, setSave] = useState(false),
    [busy, setBusy] = useState(false),
    [receipt, setReceipt] = useState(null),
    [error, setError] = useState("");
  const requestKey = useRef(crypto.randomUUID());
  if (receipt)
    return (
      <div className="s-container s-receipt">
        <CheckCircle2 size={54} />
        <span className="s-eyebrow">Order placed</span>
        <h1>Thanks, {address.name.split(" ")[0]}.</h1>
        <p>Your demo order has been placed. No real payment was collected.</p>
        <Receipt order={receipt} />
        <div className="s-receipt-actions">
          <Link to="/orders" className="s-btn s-primary">
            View your orders
          </Link>
          <Link to="/products" className="s-btn">
            Continue shopping
          </Link>
        </div>
      </div>
    );
  if (cart.loading) return <Loading />;
  if (cart.error)
    return <ErrorState message={cart.error} retry={cart.reload} />;
  if (!cart.data?.items?.length) return <Navigate to="/cart" replace />;
  return (
    <div className="s-container s-page">
      <div className="s-page-heading">
        <h1>Checkout</h1>
        <span>
          <LockKeyhole size={16} /> Secure demo checkout
        </span>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const order = await api("/checkout", {
              method: "POST",
              body: {
                address,
                payment_method: method,
                idempotency_key: requestKey.current,
              },
            });
            setReceipt(order);
            changeEvent();
            window.scrollTo(0, 0);
            if (save)
              api("/addresses", { method: "POST", body: address }).catch(() =>
                notify(
                  "Order placed. Save your address from Profile if needed.",
                  "info",
                ),
              );
          } catch (e) {
            setError(e.message);
            notify(e.message, "error");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="s-cart-layout">
          <div>
            <section className="s-form-panel">
              <h2>
                <MapPin size={23} />
                Delivery address
              </h2>
              {saved.data?.length > 0 && (
                <label className="s-saved-address">
                  Use a saved address
                  <select
                    aria-label="Use a saved address"
                    className="s-input"
                    defaultValue=""
                    onChange={(e) => {
                      const a = saved.data.find(
                        (a) => String(a.id) === e.target.value,
                      );
                      setAddress(
                        a || {
                          name: user.name,
                          email: user.email,
                          phone: user.mobile,
                        },
                      );
                    }}
                  >
                    <option value="">Enter a new address</option>
                    {saved.data.map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.name} · {a.house}, {a.city} {a.pincode}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <AddressFields value={address} setValue={setAddress} />
              <label className="s-checkbox">
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => setSave(e.target.checked)}
                />
                Save this address for next time
              </label>
            </section>
            <section className="s-form-panel">
              <h2>
                <Wallet size={23} />
                Payment method
              </h2>
              <div className="s-payment-methods">
                {[
                  ["cod", "Cash on delivery", Banknote],
                  ["upi", "UPI simulation", Smartphone],
                  ["card", "Card simulation", CreditCard],
                  ["wallet", "Wallet simulation", Wallet],
                ].map(([key, label, Icon]) => (
                  <label className={method === key ? "active" : ""} key={key}>
                    <input
                      type="radio"
                      name="payment"
                      value={key}
                      checked={method === key}
                      onChange={() => setMethod(key)}
                    />
                    <Icon size={21} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <p className="s-note">
                <ShieldCheck size={22} />
                {method === "cod"
                  ? "Cash on delivery is recorded as pending. No real delivery is arranged."
                  : "Payment will be simulated as successful. No card numbers, CVVs, UPI PINs or banking credentials are requested."}
              </p>
            </section>
            {error && (
              <p className="s-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <Summary cart={cart.data}>
            <div className="s-checkout-items">
              {cart.data.items.map(({ product: p, quantity }) => (
                <div key={p.id}>
                  <ProductImage src={p.image} alt={p.name} />
                  <span>
                    {p.name}
                    <small>Qty {quantity}</small>
                  </span>
                </div>
              ))}
            </div>
            <button className="s-btn s-primary s-full" disabled={busy}>
              {busy
                ? "Placing order…"
                : "Place demo order · " + money(cart.data.total)}
            </button>
          </Summary>
        </div>
      </form>
    </div>
  );
}
function Wishlist() {
  const data = useData("/wishlist");
  useEffect(() => {
    const fn = () => data.reload();
    window.addEventListener("shopintel-change", fn);
    return () => window.removeEventListener("shopintel-change", fn);
  }, []);
  return (
    <div className="s-container s-page">
      <div className="s-page-heading">
        <div>
          <span className="s-eyebrow">Saved products</span>
          <h1>Your wishlist</h1>
        </div>
        <Link className="s-text-link" to="/products">
          Continue shopping
        </Link>
      </div>
      {data.loading ? (
        <Loading />
      ) : data.error ? (
        <ErrorState message={data.error} retry={data.reload} />
      ) : data.data?.length ? (
        <div className="s-product-grid">
          {data.data.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <Empty
          title="Your wishlist is empty"
          text="Save products with the heart button to find them here later."
        />
      )}
    </div>
  );
}
function Orders() {
  const result = useData("/orders");
  const [receipt, setReceipt] = useState(null),
    [busy, setBusy] = useState("");
  return (
    <div className="s-container s-page">
      <div className="s-page-heading">
        <div>
          <span className="s-eyebrow">Order history</span>
          <h1>Your orders</h1>
          <p>Check order status, view receipts or cancel an eligible order.</p>
        </div>
        <Link className="s-text-link" to="/products">
          Browse products
        </Link>
      </div>
      {result.loading ? (
        <Loading />
      ) : result.error ? (
        <ErrorState message={result.error} retry={result.reload} />
      ) : result.data?.length ? (
        <div className="s-orders">
          {result.data.map((o) => (
            <article className="s-order-card" key={o.id}>
              <div className="s-order-card-head">
                <span>
                  <small>ORDER NUMBER</small>
                  <strong>{o.id}</strong>
                </span>
                <span>
                  <small>PLACED ON</small>
                  <strong>{date(o.created_at)}</strong>
                </span>
                <span>
                  <small>TOTAL</small>
                  <strong>{money(o.total)}</strong>
                </span>
                <span className={"s-status " + o.status}>{o.status}</span>
              </div>
              <div className="s-order-body">
                <div>
                  {(o.items || []).map((p, i) => (
                    <Link
                      className="s-order-product"
                      to={"/products/" + p.product_id}
                      key={p.id || i}
                    >
                      {p.image && <ProductImage src={p.image} alt={p.name} />}
                      <span>
                        <b>{p.name}</b>
                        <small>
                          Qty {p.quantity} · {money(p.price)}
                        </small>
                      </span>
                    </Link>
                  ))}
                  <p className="s-muted">
                    {o.payment_method.toUpperCase()} · Payment{" "}
                    {o.payment_status} · Simulated transaction
                  </p>
                  {!["cancelled", "refunded"].includes(o.status) && (
                    <div className="s-order-progress">
                      {[
                        "pending",
                        "confirmed",
                        "processing",
                        "shipped",
                        "delivered",
                      ].map((s, i) => (
                        <span
                          className={
                            i <=
                            [
                              "pending",
                              "confirmed",
                              "processing",
                              "shipped",
                              "delivered",
                            ].indexOf(o.status)
                              ? "done"
                              : ""
                          }
                          key={s}
                        >
                          <i />
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="s-order-buttons">
                  <button className="s-btn" onClick={() => setReceipt(o)}>
                    View receipt
                  </button>
                  {["pending", "confirmed", "processing"].includes(
                    o.status,
                  ) && (
                    <button
                      className="s-text-link"
                      disabled={busy === o.id}
                      onClick={async () => {
                        if (
                          !window.confirm(
                            "Cancel order " +
                              o.id +
                              "? You can’t undo this, but you can place a new order.",
                          )
                        )
                          return;
                        setBusy(o.id);
                        try {
                          await api("/orders/" + o.id + "/cancel", {
                            method: "POST",
                          });
                          notify("Order cancelled");
                          result.reload();
                        } catch (e) {
                          notify(e.message, "error");
                        } finally {
                          setBusy("");
                        }
                      }}
                    >
                      Cancel order
                    </button>
                  )}
                  {o.status === "delivered" && o.items?.[0] && (
                    <Link
                      className="s-text-link"
                      to={"/products/" + o.items[0].product_id}
                    >
                      Review a product
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title="No orders yet"
          text="Your orders will appear here after checkout."
        />
      )}
      {receipt && (
        <Modal title="Order receipt" onClose={() => setReceipt(null)}>
          <Receipt order={receipt} />
        </Modal>
      )}
    </div>
  );
}
function Profile() {
  const { user, logout, refresh } = useAuth();
  const [tab, setTab] = useState("account"),
    [form, setForm] = useState({ name: user.name, mobile: user.mobile }),
    [busy, setBusy] = useState(false),
    [adding, setAdding] = useState(false),
    [address, setAddress] = useState({
      name: user.name,
      email: user.email,
      phone: user.mobile,
    });
  const addresses = useData("/addresses");
  return (
    <div className="s-container s-page">
      <div className="s-page-heading">
        <div>
          <span className="s-eyebrow">Account</span>
          <h1>Your account</h1>
          <p>Update your details, addresses and password.</p>
        </div>
        <button className="s-btn" onClick={logout}>
          <LogOut size={17} />
          Sign out
        </button>
      </div>
      <div className="s-profile-layout">
        <nav>
          {[
            ["account", "Personal details", User],
            ["addresses", "Saved addresses", MapPin],
            ["security", "Password & security", ShieldCheck],
          ].map(([key, title, Icon]) => (
            <button
              className={tab === key ? "active" : ""}
              onClick={() => setTab(key)}
              key={key}
            >
              <Icon size={19} />
              {title}
            </button>
          ))}
          <Link to="/orders">
            <Package size={19} />
            Your orders
          </Link>
          <Link to="/wishlist">
            <Heart size={19} />
            Your wishlist
          </Link>
        </nav>
        <section className="s-form-panel">
          {tab === "account" ? (
            <>
              <h2>Personal details</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    await api("/profile", { method: "PUT", body: form });
                    await refresh();
                    notify("Profile updated");
                  } catch (e) {
                    notify(e.message, "error");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <div className="s-form-grid">
                  <label>
                    Full name
                    <input
                      className="s-input"
                      required
                      minLength={2}
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Mobile number
                    <input
                      className="s-input"
                      required
                      pattern="[6-9][0-9]{9}"
                      maxLength={10}
                      value={form.mobile}
                      onChange={(e) =>
                        setForm({ ...form, mobile: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Email address
                    <input
                      className="s-input"
                      type="email"
                      value={user.email}
                      readOnly
                    />
                  </label>
                </div>
                <button className="s-btn s-primary" disabled={busy}>
                  Save changes
                </button>
              </form>
            </>
          ) : tab === "addresses" ? (
            <>
              <div className="s-panel-heading">
                <h2>Saved addresses</h2>
                <button className="s-btn" onClick={() => setAdding(!adding)}>
                  <Plus size={16} />
                  Add address
                </button>
              </div>
              {adding && (
                <form
                  className="s-address-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      await api("/addresses", {
                        method: "POST",
                        body: address,
                      });
                      setAdding(false);
                      addresses.reload();
                      notify("Address saved");
                    } catch (e) {
                      notify(e.message, "error");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <AddressFields value={address} setValue={setAddress} />
                  <button className="s-btn s-primary" disabled={busy}>
                    Save address
                  </button>
                </form>
              )}
              {addresses.loading ? (
                <Loading />
              ) : addresses.error ? (
                <ErrorState
                  message={addresses.error}
                  retry={addresses.reload}
                />
              ) : addresses.data?.length ? (
                <div className="s-address-list">
                  {addresses.data.map((a) => (
                    <article key={a.id}>
                      <MapPin size={22} />
                      <div>
                        <h3>{a.name}</h3>
                        <p>
                          {a.house}, {a.street}
                          <br />
                          {a.city}, {a.state} {a.pincode}
                          <br />
                          {a.phone}
                        </p>
                      </div>
                      <button
                        aria-label={"Delete address in " + a.city}
                        onClick={async () => {
                          try {
                            await api("/addresses/" + a.id, {
                              method: "DELETE",
                            });
                            addresses.reload();
                            notify("Address removed");
                          } catch (e) {
                            notify(e.message, "error");
                          }
                        }}
                      >
                        <Trash2 size={18} />
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="s-muted">
                  No saved addresses yet. Add one to make checkout easier.
                </p>
              )}
            </>
          ) : (
            <>
              <h2>Account security</h2>
              <p>
                Choose at least eight characters, including a letter and a
                number.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget,
                    v = Object.fromEntries(new FormData(f));
                  if (v.new_password !== v.confirm) {
                    notify("Passwords do not match", "error");
                    return;
                  }
                  setBusy(true);
                  try {
                    await api("/auth/password", {
                      method: "POST",
                      body: {
                        old_password: v.old_password,
                        new_password: v.new_password,
                      },
                    });
                    notify("Password updated");
                    f.reset();
                  } catch (e) {
                    notify(e.message, "error");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <div className="s-form-grid">
                  <label>
                    Current password
                    <input
                      className="s-input"
                      type="password"
                      name="old_password"
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  <label>
                    New password
                    <input
                      className="s-input"
                      type="password"
                      name="new_password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </label>
                  <label>
                    Confirm new password
                    <input
                      className="s-input"
                      type="password"
                      name="confirm"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </label>
                </div>
                <button className="s-btn s-primary" disabled={busy}>
                  Update password
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
export default function ShopRoutes() {
  const { user } = useAuth(),
    location = useLocation();
  const [saved, setSaved] = useState(new Set());
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    let active = true;
    const update = () => {
      if (user?.role !== "customer") {
        setSaved(new Set());
        return;
      }
      api("/wishlist")
        .then((items) => {
          if (active) setSaved(new Set(items.map((p) => p.id)));
        })
        .catch(() => {});
    };
    update();
    window.addEventListener("shopintel-change", update);
    return () => {
      active = false;
      window.removeEventListener("shopintel-change", update);
    };
  }, [user?.id]);
  return (
    <WishlistContext.Provider value={saved}>
      <div className="shop-app">
        <Header />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/products" element={<Catalog />} />
            <Route path="/products/:id" element={<Detail />} />
            <Route
              path="/cart"
              element={
                <CustomerOnly>
                  <Cart />
                </CustomerOnly>
              }
            />
            <Route
              path="/checkout"
              element={
                <CustomerOnly>
                  <Checkout />
                </CustomerOnly>
              }
            />
            <Route
              path="/wishlist"
              element={
                <CustomerOnly>
                  <Wishlist />
                </CustomerOnly>
              }
            />
            <Route
              path="/orders"
              element={
                <CustomerOnly>
                  <Orders />
                </CustomerOnly>
              }
            />
            <Route
              path="/profile"
              element={
                <CustomerOnly>
                  <Profile />
                </CustomerOnly>
              }
            />
            <Route
              path="*"
              element={
                <Empty
                  title="Page not found"
                  text="The address may be incorrect or the page may have moved."
                />
              }
            />
          </Routes>
        </main>
        <Footer />
      </div>
    </WishlistContext.Provider>
  );
}
