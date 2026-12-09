import { Component, useEffect, useRef, useState } from "react";
import { ImageOff, X, AlertCircle } from "lucide-react";

export function ProductImage({ src, alt, className = "", ...props }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return !src || failed ? (
    <span
      className={`image-fallback ${className}`}
      role="img"
      aria-label={`${alt}. Photo unavailable`}
    >
      <ImageOff aria-hidden="true" size={26} />
      <small>Photo unavailable</small>
    </span>
  ) : (
    <img
      {...props}
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

export function Dialog({
  title,
  onClose,
  children,
  wide = false,
  variant = "s",
}) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current.focus();
    const handleKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key !== "Tab") return;
      const nodes = [
        ...ref.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
        ),
      ].filter((node) => node.getClientRects().length);
      if (!nodes.length) {
        event.preventDefault();
        return;
      }
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === ref.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          document.activeElement === ref.current)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handleKey);
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <div
      className={`${variant}-overlay`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`${variant}-modal ${wide ? `${variant}-modal-wide` : ""}`}
      >
        <div className={`${variant}-modal-head`}>
          <h2>{title}</h2>
          <button
            type="button"
            className={`${variant}-icon-button`}
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export class ScreenBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="screen-error" role="alert">
          <AlertCircle size={32} />
          <h1>This page couldn’t open</h1>
          <p>
            Reload the page to try again. Your saved orders and account details
            are still there.
          </p>
          <button onClick={() => window.location.reload()}>Reload page</button>
          <a href="/">Return to the store</a>
        </main>
      );
    return this.props.children;
  }
}
