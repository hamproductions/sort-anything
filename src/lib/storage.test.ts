import { beforeEach, expect, it, vi } from 'vitest';
import { addSession, loadSession, listSessionIds, saveSession } from './storage';
import type { Session } from './types';

const session = (id: string, steps = 0): Session => ({
  id,
  title: id,
  items: [],
  engine: { kind: 'merge', state: { arr: [], currentSize: 1, leftStart: 0 } },
  history: Array.from({ length: steps }, () => ({
    engine: { kind: 'merge', state: { arr: [], currentSize: 1, leftStart: 0 } },
    comparisons: 1
  })),
  comparisons: 1,
  createdAt: 1,
  updatedAt: 1
});

beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    removeItem: (key: string) => entries.delete(key),
    setItem: (key: string, text: string) => {
      const used = [...entries].reduce((sum, [k, v]) => (k === key ? sum : sum + v.length), 0);
      if (used + text.length > 60_000) throw new Error('full');
      entries.set(key, text);
    }
  });
});

it('keeps the rankings of two devices when one more is saved', () => {
  for (let i = 0; i < 80; i++) saveSession(session(`r${i}`));
  expect(saveSession(session('new'))).toBe(true);
  expect(listSessionIds()).toHaveLength(81);
  expect(loadSession('r0')?.title).toBe('r0');
});

it('gives up old undo steps, not rankings, when the browser is full', () => {
  for (let i = 0; i < 4; i++) saveSession(session(`r${i}`, 150));
  expect(saveSession(session('new', 150))).toBe(true);
  expect(listSessionIds()).toHaveLength(5);
  for (const id of listSessionIds()) expect(loadSession(id)?.id).toBe(id);
});

it('leaves nothing behind of a ranking that does not fit', () => {
  const huge = { ...session('huge'), title: 'x'.repeat(70_000) };
  expect(addSession(huge)).toBe(false);
  expect(listSessionIds()).toEqual([]);
  expect(addSession(session('small'))).toBe(true);
  expect(listSessionIds()).toEqual(['small']);
});
