import type { Session } from './types';

const INDEX_KEY = 'sa:sessions';
const SESSION_PREFIX = 'sa:session:';
export const sessionKey = (id: string) => `${SESSION_PREFIX}${id}`;
export const isSessionKey = (key: string) => key.startsWith(SESSION_PREFIX);
const MAX_HISTORY = 150;
const KEPT_WHEN_FULL = 10;

export const readJson = <T>(key: string): T | undefined => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
};

export const writeJson = (key: string, value: unknown) => {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export const listSessionIds = () => readJson<string[]>(INDEX_KEY) ?? [];

export const loadSession = (id: string) => readJson<Session>(sessionKey(id));

export const listSessions = () =>
  listSessionIds()
    .map(loadSession)
    .filter((s): s is Session => !!s)
    .sort((a, b) => b.updatedAt - a.updatedAt);

/** Writes the list of rankings from what is there, the latest first. */
export const listSessionsIn = (keys: string[]) => {
  const sessions = keys
    .filter(isSessionKey)
    .map((key) => readJson<Session>(key))
    .filter((session): session is Session => !!session)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  writeJson(
    INDEX_KEY,
    sessions.map(({ id }) => id)
  );
};

export const deleteSession = (id: string) => {
  writeJson(sessionKey(id), undefined);
  writeJson(
    INDEX_KEY,
    listSessionIds().filter((x) => x !== id)
  );
};

const shortened = (session: Session, steps: number) => ({
  ...session,
  history: session.history.slice(-steps)
});

/** Rankings are never dropped to make room: what one device drops disappears on every device. Old undo steps go instead. */
const freeSpace = (except: string) =>
  listSessions()
    .filter(({ id, history }) => id !== except && history.length > KEPT_WHEN_FULL)
    .forEach((session) => writeJson(sessionKey(session.id), shortened(session, KEPT_WHEN_FULL)));

export const saveSession = (session: Session) => {
  const ids = listSessionIds();
  if (ids[0] !== session.id)
    writeJson(INDEX_KEY, [session.id, ...ids.filter((x) => x !== session.id)]);
  if (writeJson(sessionKey(session.id), shortened(session, MAX_HISTORY))) return true;
  freeSpace(session.id);
  return (
    writeJson(sessionKey(session.id), shortened(session, MAX_HISTORY)) ||
    writeJson(sessionKey(session.id), shortened(session, KEPT_WHEN_FULL))
  );
};

/** Stores a new ranking, or leaves nothing of it behind when there is no space. */
export const addSession = (session: Session) => {
  const isSaved = saveSession(session);
  if (!isSaved) deleteSession(session.id);
  return isSaved;
};

export const NO_SPACE = 'No space left in this browser. Delete an old ranking, then try again.';

export const createId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
