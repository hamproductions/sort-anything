import { useSyncExternalStore } from 'react';
import { describeSync } from '~/lib/personal-sync/pages';
import { account, ACCOUNT_URL } from './account';

export const AccountLine = () => {
  const status = useSyncExternalStore(account.sync.subscribe, account.sync.getStatus);
  return account.isConnected() ? (
    <a className="button ghost small menu-account" href={ACCOUNT_URL}>
      {describeSync(status)}
    </a>
  ) : (
    <button className="ghost small menu-account" onClick={() => void account.connect()}>
      Sync with my account
    </button>
  );
};
