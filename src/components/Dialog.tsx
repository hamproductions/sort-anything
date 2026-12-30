import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { ToastRegion } from './Toast';

/** A real dialog: it holds the focus, closes with Escape and gives the focus back. The element itself is the backdrop. */
export const Dialog = ({
  className,
  label,
  labelledBy,
  closesBeside = true,
  onClose,
  children
}: {
  className: string;
  label?: string;
  labelledBy?: string;
  closesBeside?: boolean;
  onClose: () => void;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    if (!ref.current?.open) ref.current?.showModal();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={label}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (closesBeside && event.target === event.currentTarget) onClose();
      }}
    >
      {children}
      {/* Everything behind an open dialog is silent and covered, so messages have their place in here too. */}
      <ToastRegion />
    </dialog>
  );
};
