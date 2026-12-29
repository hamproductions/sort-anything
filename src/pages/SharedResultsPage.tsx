import { useMemo } from 'react';
import { navigate } from '~/lib/hooks';
import { decodeShared } from '~/lib/share';
import { startSession } from '~/lib/session';
import { NO_SPACE, addSession, writeJson } from '~/lib/storage';
import type { Item } from '~/lib/types';
import { ResultsView } from '~/components/ResultsView';
import { NotFound } from '~/components/NotFound';
import { DRAFT_KEY, draftFromItems, keepDraft } from '~/lib/draft';
import { useToast } from '~/components/Toast';

export const SharedResultsPage = ({ route, data }: { route: string; data: string }) => {
  const toast = useToast();
  const list = useMemo(() => decodeShared(route, data), [route, data]);

  if (!list) return <NotFound what="shared ranking" />;

  const items: Item[] = list.items.map((item, i) => ({ ...item, id: String(i) }));
  const groups = (list.ranking ?? items.map((_, i) => [i])).map((g) => g.map(String));

  const sortYourself = () => {
    const session = startSession({
      title: list.title,
      items: list.items,
      mode: 'fresh',
      shuffle: true
    });
    if (!addSession(session)) return toast(NO_SPACE);
    navigate(`/s/${session.id}`);
  };

  const openInEditor = () => {
    keepDraft();
    writeJson(DRAFT_KEY, draftFromItems(list.title, items, groups));
    navigate('/');
  };

  return (
    <>
      <div className="shared-banner">
        <p>Someone shared their ranking with you.</p>
        <button className="primary" onClick={sortYourself}>
          Sort this list yourself
        </button>
      </div>
      <ResultsView
        title={list.title}
        items={items}
        groups={groups}
        subtitle={<>{items.length} items</>}
        actions={
          <button className="ghost small" onClick={openInEditor}>
            Edit or add items
          </button>
        }
      />
    </>
  );
};
