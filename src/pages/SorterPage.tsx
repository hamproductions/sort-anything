import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { navigate, useDocumentTitle, useHotkeys } from '~/lib/hooks';
import { estimateRemaining, getPair, getProgress } from '~/lib/engine';
import type { Choice } from '~/lib/merge-sort';
import { ownSwipesIfPageFits } from '~/lib/own-swipes';
import { applyChoice, applyDrop, applyUndo } from '~/lib/session';
import { useStoredSession } from '~/lib/session-store';
import { NO_SPACE, loadSession, saveSession } from '~/lib/storage';
import type { Item, Session } from '~/lib/types';
import { useToast } from '~/components/Toast';
import { NotFound } from '~/components/NotFound';
import {
  MediaSurface,
  PlaybackButtons,
  ProgressStrip,
  Thumb,
  playerKey,
  useCoverVisible,
  useItemImage,
  useMediaInfo,
  usePlayer
} from '~/components/MediaPlayer';
import { isArtTrack, parseMedia } from '~/lib/media';

const Side = ({
  side,
  items,
  outcome,
  onPick,
  onDrop
}: {
  side: 'left' | 'right';
  items: Item[];
  outcome?: 'won' | 'lost' | 'tie';
  onPick: () => void;
  onDrop: () => void;
}) => {
  const { playingKey } = usePlayer();
  const coverItem = items.find((item) => item.image || item.media);
  const image = useItemImage(coverItem);
  const coverUrl = coverItem?.image ? undefined : coverItem?.media;
  const coverInfo = useMediaInfo(coverUrl);
  const square = parseMedia(coverUrl)?.kind === 'spotify' || isArtTrack(coverInfo);
  const playingItem = items.find((item) => playingKey === playerKey(item));
  const media = parseMedia(playingItem?.media);
  const cover = useCoverVisible(playingItem);
  return (
    <div
      className={`side side-${side}${outcome ? ` ${outcome}` : ''}${media ? ` is-playing playing-${media.kind}${cover ? ' show-cover' : ''}` : ''}`}
    >
      <div className="side-card">
        {playingItem && (
          <div className="side-media">
            <MediaSurface item={playingItem} />
          </div>
        )}
        <button
          className={`side-pick${image ? ' has-art' : ''}`}
          onClick={onPick}
          onKeyDown={(event) => {
            /** The focus is on the next pair by now, and a key held down would pick there too. */
            if (event.key === 'Enter' && event.repeat) event.preventDefault();
          }}
          aria-keyshortcuts={side === 'left' ? 'ArrowLeft' : 'ArrowRight'}
          aria-label={`Pick ${items.map((item) => item.label).join(' and ')}`}
        >
          {image && (
            <span className="side-art">
              <Thumb className="side-image-fill" src={image} />
              <Thumb className={`side-image${square ? ' is-square' : ''}`} src={image} />
            </span>
          )}
          <span className="side-labels">
            {items.map((item) => (
              <span key={item.id} className="side-label" title={item.label}>
                {item.label}
              </span>
            ))}
          </span>
        </button>
        {playingItem && <ProgressStrip item={playingItem} className="side-progress" />}
      </div>
      <div className="side-tools">
        {items.map((item) => (
          <PlaybackButtons key={item.id} item={item} />
        ))}
        <button className="ghost small" onClick={onDrop}>
          {items.length > 1 ? 'Remove these' : 'Remove'}
        </button>
      </div>
    </div>
  );
};

/** Nobody can read a new pair in this time: a second tap this soon was still meant for the last one. */
const TOO_FAST_MS = 150;

export const SorterPage = ({ id }: { id: string }) => {
  const toast = useToast();
  const [exiting, setExiting] = useState<Choice>();
  const pending = useRef<{ choice: Choice; ms: number; timer: number }>(undefined);
  const dropPending = useCallback(() => {
    window.clearTimeout(pending.current?.timer);
    pending.current = undefined;
    setExiting(undefined);
  }, []);
  const [session, setSession, isSaved] = useStoredSession(id, dropPending);
  const { toggle, stop } = usePlayer();
  useDocumentTitle(session ? `Sorting ${session.title}`.trim() : undefined);

  useEffect(() => {
    if (session?.finishedAt && loadSession(session.id)?.finishedAt) navigate(`/done/${session.id}`);
  }, [session, isSaved]);

  const byId = useMemo(
    () => new Map(session?.items.map((item) => [item.id, item])),
    [session?.items]
  );
  const pair = session ? getPair(session.engine) : undefined;
  const pairKey = pair ? `${pair.left.join()}|${pair.right.join()}` : '';

  useEffect(() => stop, [pairKey, stop]);

  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, [pairKey]);

  const playSide = useCallback(
    (side: 'left' | 'right') => {
      const ids = pair?.[side] ?? [];
      const item = ids.map((x) => byId.get(x)).find((candidate) => candidate?.media);
      if (item) toggle(item);
    },
    [pair, byId, toggle]
  );

  const faceoff = useRef<HTMLDivElement>(null);
  const focusedSide = useRef<'left' | 'right'>(undefined);

  /** Both cards are built new for the next pair. The focus is noted before, and goes to the same side after. */
  const change = useCallback(
    (next: (session: Session) => Session) => {
      const side = document.activeElement?.closest('.side');
      focusedSide.current = !side ? undefined : side.matches('.side-left') ? 'left' : 'right';
      setSession((s) => (s ? next(s) : s));
    },
    [setSession]
  );

  useLayoutEffect(() => {
    if (focusedSide.current)
      faceoff.current
        ?.querySelector<HTMLElement>(`.side-${focusedSide.current} .side-pick`)
        ?.focus({ preventScroll: true });
    focusedSide.current = undefined;
  }, [pairKey]);

  const commit = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    window.clearTimeout(current.timer);
    pending.current = undefined;
    setExiting(undefined);
    change((s) => (getPair(s.engine) ? applyChoice(s, current.choice, current.ms) : s));
  }, [change]);

  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(
    () => () => {
      const current = pending.current;
      if (!current) return;
      window.clearTimeout(current.timer);
      const latest = sessionRef.current;
      if (latest && getPair(latest.engine) && loadSession(latest.id))
        saveSession(applyChoice(latest, current.choice, current.ms));
    },
    []
  );

  const pick = useCallback(
    (choice: Choice) => {
      commit();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      pending.current = {
        choice,
        ms: Math.round(performance.now() - shownAt.current),
        timer: window.setTimeout(commit, reduced ? 0 : 190)
      };
      setExiting(choice);
    },
    [commit]
  );

  const tap = (choice: Choice) => {
    if (pending.current || performance.now() - shownAt.current < TOO_FAST_MS) return;
    pick(choice);
  };

  const undo = useCallback(() => {
    commit();
    change((s) => (s.history.length === 0 ? s : applyUndo(s)));
  }, [commit, change]);

  const drop = (ids: string[]) => {
    commit();
    const labels = ids.map((x) => byId.get(x)?.label).join(', ');
    change((s) => applyDrop(s, ids));
    toast(`Removed ${labels}. Undo brings it back.`);
  };

  const onKey = useCallback(
    (event: KeyboardEvent) => {
      const map: Record<string, () => void> = {
        ArrowLeft: () => pick('left'),
        a: () => pick('left'),
        '1': () => pick('left'),
        ArrowRight: () => pick('right'),
        d: () => pick('right'),
        '2': () => pick('right'),
        ArrowDown: () => pick('tie'),
        s: () => pick('tie'),
        '3': () => pick('tie'),
        ArrowUp: undo,
        w: undo,
        Backspace: undo,
        z: undo,
        q: () => playSide('left'),
        e: () => playSide('right'),
        Escape: () => navigate('/')
      };
      const action = map[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action || event.repeat) return;
      if (event.ctrlKey && event.key.toLowerCase() !== 'z') return;
      const active = document.activeElement;
      /** While the list of rankings is open, the keys belong to it. */
      if (active?.closest('.menu')?.querySelector('[aria-expanded="true"]')) return;
      /** Single letters and digits are only for the sorter itself, so that they do nothing from the header. */
      if (event.key.length === 1 && !event.ctrlKey && !active?.closest('.sorter')) return;
      if (active === document.body) faceoff.current?.focus({ preventScroll: true });
      event.preventDefault();
      action();
    },
    [pick, undo, playSide]
  );

  useHotkeys(onKey, !!session);

  if (!session) return <NotFound what="sorting session" />;
  if (!pair)
    return isSaved ? null : (
      <div className="note" role="alert">
        <span>{NO_SPACE}</span>
        <button className="small" onClick={() => setSession((s) => s && { ...s })}>
          Try again
        </button>
      </div>
    );

  const left = pair.left.map((x) => byId.get(x)).filter((item): item is Item => !!item);
  const right = pair.right.map((x) => byId.get(x)).filter((item): item is Item => !!item);
  const progress = getProgress(session.engine, session.comparisons);
  const hasMedia = [...left, ...right].some((item) => item.media);
  const remaining = estimateRemaining(session.engine);
  const names = (items: Item[]) => items.map((item) => item.label).join(' and ');
  const question = `Pick ${session.comparisons + 1}: ${names(left)} or ${names(right)}`;

  return (
    <div className="sorter" ref={ownSwipesIfPageFits}>
      <div className="sorter-head">
        {session.title ? (
          <h1 className="sorter-title">{session.title}</h1>
        ) : (
          <h1 className="sr-only">Sorting</h1>
        )}
        <div className="sorter-stats">
          <span>Pick {session.comparisons + 1}</span>
          <span className="muted">about {remaining} to go</span>
        </div>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Sorting progress"
      >
        <span style={{ width: `${progress * 100}%` }} />
      </div>

      <p className="sr-only" role="status">
        {question}
      </p>
      <div className="faceoff" role="group" aria-label={question} ref={faceoff} data-start>
        <Fragment key={pairKey}>
          <Side
            side="left"
            items={left}
            outcome={
              exiting === 'tie'
                ? 'tie'
                : exiting
                  ? exiting === 'left'
                    ? 'won'
                    : 'lost'
                  : undefined
            }
            onPick={() => tap('left')}
            onDrop={() => drop(pair.left)}
          />
          <div className="versus" aria-hidden="true">
            vs
          </div>
          <Side
            side="right"
            items={right}
            outcome={
              exiting === 'tie'
                ? 'tie'
                : exiting
                  ? exiting === 'right'
                    ? 'won'
                    : 'lost'
                  : undefined
            }
            onPick={() => tap('right')}
            onDrop={() => drop(pair.right)}
          />
        </Fragment>
      </div>

      <div className="sorter-actions">
        <button className="ghost" onClick={undo} disabled={session.history.length === 0}>
          Undo <kbd>↑</kbd>
        </button>
        <button className={`tie${exiting === 'tie' ? ' flash' : ''}`} onClick={() => tap('tie')}>
          Tie, or can’t decide <kbd>↓</kbd>
        </button>
        <button className="ghost" onClick={() => navigate('/')}>
          Save and leave <kbd>Esc</kbd>
        </button>
      </div>
      <p className="sorter-hint">
        <kbd>←</kbd> <kbd>→</kbd> pick, <kbd>↓</kbd> tie, <kbd>↑</kbd> undo
        {hasMedia && (
          <>
            , <kbd>Q</kbd> <kbd>E</kbd> play
          </>
        )}
        . {isSaved ? 'Progress saves by itself.' : NO_SPACE}
      </p>
    </div>
  );
};
