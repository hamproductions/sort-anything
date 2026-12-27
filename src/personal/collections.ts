import { hashOf, type Collection, type Json } from '~/lib/personal-sync';
import { localStorageCollection, quietStorage } from '~/lib/personal-sync/browser';
import { entryCollection, whole, type TextStorage } from '~/lib/personal-sync/stored';
import { DRAFT_KEY } from '~/lib/draft';
import { isSessionKey, listSessionsIn, sessionKey } from '~/lib/storage';
import type { Session } from '~/lib/types';

const storage: TextStorage = {
  ...quietStorage,
  set(key, text) {
    quietStorage.set(key, text);
    listSessionsIn(quietStorage.keys());
  }
};

/**
 * The picks of two devices cannot be mixed: the ranking with more comparisons goes on, then the later one.
 * A new title counts wherever it was written, and so does an order adjusted by hand after the same picks.
 */
const joinRankings = (base: Json, mine: Json, theirs: Json) => {
  const [before, here, there] = [base as Session | undefined, mine as Session, theirs as Session];
  const isTheirsLater = there.updatedAt > here.updatedAt;
  const difference = there.comparisons - here.comparisons || Number(isTheirsLater) - 0.5;
  const isSame = (left: Json, right: Json) => hashOf(left ?? null) === hashOf(right ?? null);
  const field = <Key extends 'title' | 'override'>(key: Key): Session[Key] => {
    if (before && isSame(before[key], here[key])) return there[key];
    if (before && isSame(before[key], there[key])) return here[key];
    return isTheirsLater ? (there[key] ?? here[key]) : (here[key] ?? there[key]);
  };
  return {
    ...(difference > 0 ? there : here),
    title: field('title'),
    ...(here.comparisons === there.comparisons ? { override: field('override') } : {})
  };
};

const rankings = entryCollection({
  mark: 'personal-sync:sort-anything-rankings',
  live: true,
  storage,
  includes: isSessionKey
});

const keyOnScreen = () => {
  const [, page, id] = window.location.hash.split('/');
  return page === 's' || page === 'done' ? sessionKey(id) : undefined;
};
const lockOf = (key: string) => `sort-anything:on-screen:${key}`;

let isRunning = false;
let leave = () => {};

/** Tells the other windows of this browser which ranking is open here, until this window shows another page. */
const announce = () => {
  leave();
  const key = keyOnScreen();
  if (!key || !navigator.locks) return;
  const left = new Promise<void>((done) => {
    leave = done;
  });
  void navigator.locks.request(lockOf(key), { mode: 'shared' }, () => left);
};

export const appIsRunning = () => {
  isRunning = true;
  announce();
  window.addEventListener('hashchange', announce);
};

/** A window that shows a ranking holds it in memory and would write its old state over a newer one. */
const isOnScreen = async (key: string) => {
  if (isRunning && keyOnScreen() === key) return true;
  const { held = [] } = (await navigator.locks?.query()) ?? {};
  return held.some(({ name }) => name === lockOf(key));
};

export const collections: Record<string, Collection> = {
  rankings: {
    ...rankings,
    replace: async (key, decide) =>
      (await isOnScreen(key)) ? 'not yet' : rankings.replace(key, decide),
    rule: () => (path) => (path.length === 1 && path[0] === 'value' ? joinRankings : undefined),
    title: (_key, content) => (content as { value?: Session }).value?.title
  },
  draft: localStorageCollection({
    mark: 'sort-anything-draft',
    includes: (key) => key === DRAFT_KEY,
    titles: { [DRAFT_KEY]: 'List in the editor' },
    rules: { [DRAFT_KEY]: (path) => (path.length === 0 ? whole : undefined) }
  })
};
