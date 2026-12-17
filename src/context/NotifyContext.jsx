import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState
} from "react";
import "./SimpleNotify.css";

const NotifyContext = createContext(null);

const DEFAULT_DURATION = 3600;

export function NotifyProvider({ children, maxToasts = 4 }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const counterRef = useRef(0);

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    ({ type = "info", title = "", message = "", duration = DEFAULT_DURATION }) => {
      if (!message && !title) return null;

      counterRef.current += 1;
      const id = `ec-toast-${Date.now()}-${counterRef.current}`;

      const newToast = {
        id,
        type, // "success" | "error" | "warning" | "info"
        title,
        message,
        duration
      };

      setToasts((prev) => {
        const next = [...prev, newToast];
        if (next.length > maxToasts) {
          const overflow = next.slice(0, next.length - maxToasts);
          overflow.forEach((old) => {
            const oldTimer = timersRef.current.get(old.id);
            if (oldTimer) {
              clearTimeout(oldTimer);
              timersRef.current.delete(old.id);
            }
          });
          return next.slice(next.length - maxToasts);
        }
        return next;
      });

      if (duration > 0) {
        const timeoutId = setTimeout(() => {
          dismiss(id);
        }, duration);
        timersRef.current.set(id, timeoutId);
      }

      return id;
    },
    [dismiss, maxToasts]
  );

  const api = useMemo(
    () => ({
      notify: push,
      success: (message, options = {}) =>
        push({
          type: "success",
          title: options.title || "Tudo certo",
          message,
          duration: options.duration ?? DEFAULT_DURATION
        }),
      error: (message, options = {}) =>
        push({
          type: "error",
          title: options.title || "Algo deu errado",
          message,
          duration: options.duration ?? 4500
        }),
      warning: (message, options = {}) =>
        push({
          type: "warning",
          title: options.title || "Atenção",
          message,
          duration: options.duration ?? DEFAULT_DURATION
        }),
      info: (message, options = {}) =>
        push({
          type: "info",
          title: options.title || "",
          message,
          duration: options.duration ?? DEFAULT_DURATION
        }),
      dismiss
    }),
    [push, dismiss]
  );

  return (
    <NotifyContext.Provider value={api}>
      {children}

      {toasts.length > 0 && (
        <div
          className="ec-notify-stack"
          role="region"
          aria-live="polite"
          aria-label="Notificações rápidas"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`ec-notify-toast is-${toast.type}`}
              role={toast.type === "error" ? "alert" : "status"}
            >
              <span className="ec-notify-indicator" aria-hidden="true" />

              <div className="ec-notify-content">
                {toast.title && (
                  <strong className="ec-notify-title">{toast.title}</strong>
                )}
                {toast.message && (
                  <p className="ec-notify-message">{toast.message}</p>
                )}
              </div>

              <button
                type="button"
                className="ec-notify-close"
                aria-label="Fechar aviso"
                onClick={() => dismiss(toast.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </NotifyContext.Provider>
  );
}

export function useNotify() {
  const ctx = useContext(NotifyContext);
  if (!ctx) {
    throw new Error("useNotify deve ser usado dentro de um <NotifyProvider>.");
  }
  return ctx;
}