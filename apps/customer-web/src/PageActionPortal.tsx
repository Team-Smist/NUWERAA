import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
/** Renders content-owned actions in the shared AppShell toolbar. */
export function PageActionPortal({children}:{children:ReactNode}){
 const slot=typeof document==='undefined'?null:document.getElementById('role-page-actions');
 return slot?createPortal(children,slot):null;
}
