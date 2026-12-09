import { useState, useEffect, lazy, Suspense } from "react";
import {
  Routes,
  Route,
  Navigate,
  Link,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  ShoppingBag,
  Eye,
  EyeOff,
  ShieldCheck,
  LoaderCircle,
  X,
  Check,
  Info,
  AlertCircle,
} from "lucide-react";
import { api, AuthContext, useAuth } from "./api";
import { ScreenBoundary } from "./components";
const ShopRoutes = lazy(() => import("./Shop"));
const AdminRoutes = lazy(() => import("./Admin"));
function Login({ admin = false, register = false }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [form, setForm] = useState({
      name: "",
      email: "",
      mobile: "",
      username: "",
      password: "",
      confirm_password: "",
      terms: false,
    });
  const change = (e) =>
    setForm({
      ...form,
      [e.target.name]:
        e.target.type === "checkbox" ? e.target.checked : e.target.value,
    });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api(register ? "/auth/register" : "/auth/login", {
        method: "POST",
        body: register
          ? form
          : {
              username: admin ? form.username : form.email,
              password: form.password,
              role: admin ? "admin" : "customer",
            },
      });
      login(r.token, r.user);
      const from = location.state?.from;
      const destination =
        typeof from === "string" &&
        from.startsWith("/") &&
        !from.startsWith("//") &&
        !from.startsWith("/admin") &&
        !from.startsWith("/user/")
          ? from
          : "/";
      navigate(admin ? "/admin/dashboard" : destination, { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className={`auth-page ${admin ? "admin-auth" : ""}`}>
      <aside className="auth-brand">
        <Link className="auth-logo" to="/">
          <ShoppingBag />
          ShopIntel.
        </Link>
        <div className="auth-introduction">
          <span className="auth-eyebrow">
            {admin ? "For the people running the shop" : "Your ShopIntel account"}
          </span>
          <h2>
            {admin ? (
              <>
                Keep the day
                <br />
                moving.
              </>
            ) : (
              <>
                Good to see
                <br />
                you again.
              </>
            )}
          </h2>
          <p>
            {admin
              ? "Update products, follow orders and check stock from one workspace."
              : "Check an order, revisit saved products or update your details."}
          </p>
          <div className="auth-feature">
            <ShoppingBag size={20} />
            <span>
              {admin
                ? "Products, orders and inventory"
                : "Orders and saved products"}
            </span>
          </div>
          <div className="auth-feature">
            <ShieldCheck size={20} />
            <span>
              {admin
                ? "Private access for store administrators"
                : "A demo store with no real payments"}
            </span>
          </div>
        </div>
        <small>
          {admin
            ? "ShopIntel · Store management"
            : "ShopIntel · Store & account"}
        </small>
      </aside>
      <section className="auth-side">
        <div className="auth-top">
          <Link to="/">Explore the store</Link>
          <Link to={admin ? "/user/login" : "/admin/login"}>
            {admin ? "Customer sign in" : "Admin portal"}
          </Link>
        </div>
        <div className="auth-form-wrap">
          <span className="auth-kicker">
            {admin
              ? "STORE MANAGEMENT"
              : register
                ? "CREATE AN ACCOUNT"
                : "CUSTOMER ACCOUNT"}
          </span>
          <h2>
            {register
              ? "Create your account"
              : admin
                ? "Administrator sign in"
                : "Welcome back"}
          </h2>
          <p>
            {register
              ? "Add your details and you’re ready to shop."
              : admin
                ? "Sign in with your administrator account to open the dashboard."
                : "Sign in to see your orders and saved products."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <>
                <label>
                  Full name
                  <input
                    name="name"
                    value={form.name}
                    onChange={change}
                    autoComplete="name"
                    required
                    minLength={2}
                  />
                </label>
                <label>
                  Mobile number
                  <input
                    name="mobile"
                    value={form.mobile}
                    onChange={change}
                    autoComplete="tel"
                    inputMode="tel"
                    pattern="[6-9][0-9]{9}"
                    placeholder="10-digit Indian mobile number"
                    required
                  />
                </label>
              </>
            )}
            <label>
              {admin ? "Username" : "Email address"}
              <input
                name={admin ? "username" : "email"}
                type={admin ? "text" : "email"}
                value={admin ? form.username : form.email}
                onChange={change}
                autoComplete={admin ? "username" : "email"}
                required
              />
            </label>
            <label>
              Password
              <div className="auth-password">
                <input
                  name="password"
                  type={show ? "text" : "password"}
                  value={form.password}
                  onChange={change}
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                  minLength={register ? 8 : 1}
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </label>
            {register && (
              <>
                <label>
                  Confirm password
                  <input
                    name="confirm_password"
                    type={show ? "text" : "password"}
                    value={form.confirm_password}
                    onChange={change}
                    autoComplete="new-password"
                    required
                  />
                </label>
                <label className="auth-terms">
                  <input
                    name="terms"
                    type="checkbox"
                    checked={form.terms}
                    onChange={change}
                    required
                  />
                  <span>
                    I agree to use this academic demo with fictional details and
                    simulated payments.
                  </span>
                </label>
              </>
            )}
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button className="auth-submit" disabled={busy}>
              {busy && <LoaderCircle className="spin" size={18} />}{" "}
              {register
                ? "Create account"
                : "Sign in"}
            </button>
          </form>
          {!admin && (
            <p className="auth-switch">
              {register ? "Already have an account?" : "New to ShopIntel?"}{" "}
              <Link
                to={register ? "/user/login" : "/user/register"}
                state={location.state}
              >
                {register ? "Sign in" : "Create an account"}
              </Link>
            </p>
          )}
        </div>
        <small>
          {admin
            ? "Management console · Academic demo"
            : "Sample catalog and prices · No real payments"}
        </small>
      </section>
    </main>
  );
}
function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const handler = (e) => {
      const id = Date.now() + Math.random();
      setItems((v) => [...v, { ...e.detail, id }]);
      setTimeout(() => setItems((v) => v.filter((x) => x.id !== id)), 5000);
    };
    window.addEventListener("shopintel-toast", handler);
    return () => window.removeEventListener("shopintel-toast", handler);
  }, []);
  return (
    <div className="toast-stack" aria-live="polite">
      {items.map((i) => (
        <div className={`toast ${i.type}`} key={i.id}>
          {i.type === "error" ? (
            <AlertCircle size={18} />
          ) : i.type === "info" ? (
            <Info size={18} />
          ) : (
            <Check size={18} />
          )}
          <span>{i.message}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => setItems((v) => v.filter((x) => x.id !== i.id))}
          >
            <X size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const names = {
      "/": "Store",
      "/products": "Products",
      "/cart": "Shopping bag",
      "/checkout": "Checkout",
      "/wishlist": "Wishlist",
      "/orders": "Your orders",
      "/profile": "Your account",
      "/user/login": "Sign in",
      "/user/register": "Create account",
      "/admin/login": "Admin sign in",
    };
    const page =
      names[pathname] ||
      (pathname.startsWith("/products/")
        ? "Product details"
        : pathname.startsWith("/admin/")
          ? pathname
              .split("/")
              .pop()
              .replace(/^./, (value) => value.toUpperCase())
          : "Page not found");
    document.title = `${page} | ShopIntel`;
  }, [pathname]);
  return null;
}
export default function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const login = (token, user) => {
    localStorage.setItem("shopintel_token", token);
    setUser(user);
  };
  const logout = () => {
    localStorage.removeItem("shopintel_token");
    setUser(null);
    navigate("/");
  };
  const refresh = async () => {
    const u = await api("/auth/me");
    setUser(u);
    return u;
  };
  useEffect(() => {
    const expired = () => {
      localStorage.removeItem("shopintel_token");
      setUser(null);
    };
    window.addEventListener("shopintel-auth-expired", expired);
    if (localStorage.getItem("shopintel_token"))
      refresh()
        .catch(expired)
        .finally(() => setLoading(false));
    else setLoading(false);
    return () => window.removeEventListener("shopintel-auth-expired", expired);
  }, []);
  const wait = (
    <div className="app-loading">
      <ShoppingBag size={36} />
      <LoaderCircle className="spin" />
      <p>Opening ShopIntel…</p>
    </div>
  );
  if (loading) return wait;
  return (
    <AuthContext.Provider value={{ user, login, logout, refresh }}>
      <ScrollTop />
      <ScreenBoundary>
        <Suspense fallback={wait}>
          <Routes>
            <Route path="/admin/login" element={<Login key="admin" admin />} />
            <Route path="/user/login" element={<Login key="customer" />} />
            <Route
              path="/user/register"
              element={<Login key="register" register />}
            />
            <Route
              path="/admin/*"
              element={
                user?.role === "admin" ? (
                  <AdminRoutes />
                ) : (
                  <Navigate to="/admin/login" replace />
                )
              }
            />
            <Route path="/*" element={<ShopRoutes />} />
          </Routes>
        </Suspense>
      </ScreenBoundary>
      <Toasts />
    </AuthContext.Provider>
  );
}
