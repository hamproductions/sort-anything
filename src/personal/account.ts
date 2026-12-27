import { createDirect } from '~/lib/personal-sync/direct';
import { appIsRunning, collections } from './collections';

export const ACCOUNT_URL = 'https://personal.ham-san.net/account/';

export const account = createDirect({
  app: 'sort-anything',
  publicUrl: 'https://hamproductions.github.io/sort-anything/',
  offersNewer: true,
  collections
});

/** Answers true when the browser leaves to connect, so the app need not start. */
export const openPersonal = async () => {
  const isLeaving = await account.open().catch(() => false);
  appIsRunning();
  return isLeaving;
};
