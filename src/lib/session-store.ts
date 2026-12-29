import { useEffect, useRef, useState } from 'react';
import { navigate } from './hooks';
import { loadSession, saveSession, sessionKey } from './storage';
import type { Session } from './types';

/** The ranking as it is stored. Another tab may work on the same one: the later change counts in both. */
export const useStoredSession = (id: string, onReplaced?: () => void) => {
  const [session, setSession] = useState<Session | undefined>(() => loadSession(id));
  const [isSaved, setIsSaved] = useState(true);
  const latest = useRef(session);
  latest.current = session;

  useEffect(() => {
    if (session) setIsSaved(saveSession(session));
  }, [session]);

  useEffect(() => {
    const follow = () => {
      const stored = loadSession(id);
      if (!stored || !latest.current || stored.updatedAt <= latest.current.updatedAt) return;
      onReplaced?.();
      setSession(stored);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== sessionKey(id)) return;
      if (event.newValue === null) navigate('/');
      else follow();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', follow);
    document.addEventListener('visibilitychange', follow);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', follow);
      document.removeEventListener('visibilitychange', follow);
    };
  }, [id, onReplaced]);

  return [session, setSession, isSaved] as const;
};
