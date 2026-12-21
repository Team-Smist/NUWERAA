import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
/** Place content-owned actions in the AppShell toolbar after it mounts. */
export function PageActionPortal({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById('role-page-actions'));
  }, []);
  return slot ? createPortal(children, slot) : null;
}
