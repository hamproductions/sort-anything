import type { Json } from '~/lib/personal-sync';
import { localStorageCollection, quietStorage } from '~/lib/personal-sync/browser';
import { createDirect } from '~/lib/personal-sync/direct';
import { entryCollection, whole, type TextStorage } from '~/lib/personal-sync/stored';
import { DRAFT_KEY } from '~/lib/draft';
import { isSessionKey, listSessionsIn, sessionKey } from '~/lib/storage';
import type { Session } from '~/lib/types';

export const ACCOUNT_URL = 'https://personal.ham-san.net/account/';

const storage: TextStorage = {
  ...quietStorage,
  set(key, text) {
    quietStorage.set(key, text);
    listSessionsIn(quietStorage.keys());
  }
};

/** Two devices that went on with the same ranking: the one with more comparisons counts, then the later one. */
const farther = (base: Json, mine: Json, theirs: Json) => {
  const [here, there] = [mine as Session, theirs as Session];
  const difference = there.comparisons - here.comparisons || there.updatedAt - here.updatedAt;
  return difference === 0 ? whole(base, mine, theirs) : difference > 0 ? theirs : mine;
};

const rankings = entryCollection({
  mark: 'sort-anything-rankings',
  live: true,
  storage,
  includes: isSessionKey
});

let isRunning = false;

/** The page of a ranking holds it in memory and would write its old state over a newer one. */
const isOnScreen = (key: string) => {
  const [, page, id] = window.location.hash.split('/');
  return isRunning && (page === 's' || page === 'done') && sessionKey(id) === key;
};

export const account = createDirect({
  app: 'sort-anything',
  publicUrl: 'https://hamproductions.github.io/sort-anything/',
  offersNewer: true,
  collections: {
    rankings: {
      ...rankings,
      replace: async (key, decide) => (isOnScreen(key) ? 'not yet' : rankings.replace(key, decide)),
      rule: () => (path) => (path.length === 1 && path[0] === 'value' ? farther : undefined),
      title: (_key, content) => (content as { value?: Session }).value?.title
    },
    draft: localStorageCollection({
      mark: 'sort-anything-draft',
      includes: (key) => key === DRAFT_KEY,
      titles: { [DRAFT_KEY]: 'List in the editor' },
      rules: { [DRAFT_KEY]: (path) => (path.length === 0 ? whole : undefined) }
    })
  }
});

/** Answers true when the browser leaves to connect, so the app need not start. */
export const openPersonal = async () => {
  const isLeaving = await account.open().catch(() => false);
  isRunning = true;
  return isLeaving;
};
