import { useCallback } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import type { Announcements, DragEndEvent, UniqueIdentifier } from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import { ownSwipes } from '~/lib/own-swipes';

export const SortableList = ({
  ids,
  names,
  onMove,
  children
}: {
  ids: string[];
  /** What is read out while an item moves, in the order of `ids`. */
  names: string[];
  onMove: (from: number, to: number) => void;
  children: ReactNode;
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const nameOf = ({ id }: { id: UniqueIdentifier }) => names[ids.indexOf(String(id))];
  const placeOf = ({ id }: { id: UniqueIdentifier }) =>
    `${ids.indexOf(String(id)) + 1} of ${ids.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `${nameOf(active)} picked up, ${placeOf(active)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active)}, now ${placeOf(over)}.` : undefined,
    onDragEnd: ({ active, over }) => `${nameOf(active)} dropped, ${placeOf(over ?? active)}.`,
    onDragCancel: ({ active }) => `${nameOf(active)} stays at ${placeOf(active)}.`
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onMove(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <DndContext
      accessibility={{ announcements }}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
};

export const useSortableRow = (id: string) => {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging
  } = useSortable({ id });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    ...(isDragging ? { position: 'relative', zIndex: 5 } : {})
  };
  const ref = useCallback(
    (element: HTMLElement | null) => {
      setActivatorNodeRef(element);
      const release = ownSwipes(element);
      return () => {
        setActivatorNodeRef(null);
        release?.();
      };
    },
    [setActivatorNodeRef]
  );
  return {
    setNodeRef,
    style,
    isDragging,
    handle: { ref, ...attributes, ...listeners }
  };
};

export const DragHandle = ({
  label,
  handle
}: {
  label: string;
  handle: ReturnType<typeof useSortableRow>['handle'];
}) => (
  <button
    type="button"
    className="drag-handle"
    aria-label={label}
    title="Drag to reorder"
    {...handle}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </svg>
  </button>
);
