import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

type ToastAction = { label: string; run: () => void };
type Message = { text: string; key: number; action?: ToastAction };

const shownFor = (text: string) => Math.max(2400, text.length * 70);

type ToastFn = (message: string, action?: ToastAction) => void;

const ToastContext = createContext<ToastFn>(() => {});
const MessageContext = createContext<{ message?: Message; dismiss: () => void }>({
  dismiss: () => {}
});

export const useToast = () => useContext(ToastContext);

export const ToastRegion = () => {
  const { message, dismiss } = useContext(MessageContext);
  const region = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<EventTarget>(null);

  /** The buttons go away with the message, so the focus goes back to where it was before, unless the action moved it. */
  const close = (run?: () => void) => {
    const back = cameFrom.current;
    run?.();
    if (region.current?.contains(document.activeElement) && back instanceof HTMLElement)
      back.focus();
    dismiss();
  };

  return (
    <div className="toast-region" role="status" aria-live="polite" ref={region}>
      {message && (
        <div
          className="toast"
          key={message.key}
          onFocus={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              cameFrom.current = event.relatedTarget;
          }}
        >
          <span>{message.text}</span>
          {message.action && (
            <>
              <button className="toast-action" onClick={() => close(message.action?.run)}>
                {message.action.label}
              </button>
              <button
                className="toast-close"
                aria-label="Close message"
                title="Close"
                onClick={() => close()}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [message, setMessage] = useState<Message>();
  const timer = useRef<number>(undefined);
  const dismiss = useCallback(() => setMessage(undefined), []);

  /** A message with an action waits for an answer. It ends with the next message, or with its page. */
  const toast = useCallback<ToastFn>(
    (text, action) => {
      window.clearTimeout(timer.current);
      setMessage({ text, key: Date.now(), action });
      if (!action) timer.current = window.setTimeout(dismiss, shownFor(text));
    },
    [dismiss]
  );

  useEffect(() => {
    const leave = () => setMessage((current) => (current?.action ? undefined : current));
    window.addEventListener('hashchange', leave);
    return () => window.removeEventListener('hashchange', leave);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      <MessageContext.Provider value={{ message, dismiss }}>
        {children}
        <ToastRegion />
      </MessageContext.Provider>
    </ToastContext.Provider>
  );
};
