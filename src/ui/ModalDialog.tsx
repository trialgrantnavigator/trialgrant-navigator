/** The overlay + popup box, with proper popup behavior (useDialog). */
import type { ReactNode } from 'react';
import { useDialog } from './useDialog';

export function ModalDialog({ onClose, labelledBy, children }: { onClose: () => void; labelledBy: string; children: ReactNode }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
