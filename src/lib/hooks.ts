import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import { readJson, writeJson } from './storage';

const subscribeHash = (callback: () => void) => {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
};

export const useHashRoute = () => {
  const hash = useSyncExternalStore(subscribeHash, () => location.hash);
  const [, name = '', ...rest] = hash.replace(/^#/, '').split('/');
  return { name, param: rest.join('/') };
};

export const navigate = (path: string) => {
  location.hash = path;
  window.scrollTo({ top: 0 });
};

export const usePersistentState = <T>(key: string, initial: T) => {
  const [value, setValue] = useState<T>(() => readJson<T>(key) ?? initial);
  useEffect(() => {
    writeJson(key, value);
  }, [key, value]);
  return [value, setValue] as const;
};

export type Theme = 'system' | 'light' | 'dark';

export const useTheme = () => {
  const [theme, setTheme] = usePersistentState<Theme>('sa:theme', 'system');
  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);
  const cycle = useCallback(
    () => setTheme((t) => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system')),
    [setTheme]
  );
  return { theme, cycle };
};

export const useHotkeys = (handler: (event: KeyboardEvent) => void, enabled = true) => {
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      )
        return;
      if (event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
      handler(event);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [handler, enabled]);
};

/** Closes what a button has opened: by a press beside it, or by Escape, which gives the focus back to the button. */
export const useDismiss = (
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  setOpen: (open: boolean) => void
) => {
  useEffect(() => {
    if (!open) return;
    const onPress = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      /** The page has an Escape too, which must not leave it now. */
      event.stopImmediatePropagation();
      ref.current?.querySelector('button')?.focus();
      setOpen(false);
    };
    window.addEventListener('mousedown', onPress);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPress);
      window.removeEventListener('keydown', onKey);
    };
  }, [ref, open, setOpen]);
};

const DEFAULT_TITLE = 'Sort Anything: rank any list by picking between two';

export const useDocumentTitle = (title?: string) => {
  useEffect(() => {
    document.title = title?.trim() ? `${title.trim()} – Sort Anything` : DEFAULT_TITLE;
  }, [title]);
};
