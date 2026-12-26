import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Icon } from "./ui.tsx";
import "./choice-sheet.css";

export function ChoiceSheet({ title, closeLabel, onClose, children, footer, className }: {
  title: string; closeLabel: string; onClose: () => void; children: ReactNode; footer?: ReactNode; className?: string;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    dialog.showModal();
    titleRef.current?.focus({ preventScroll: true });
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  return <dialog className={className ? "choice-sheet " + className : "choice-sheet"} ref={panel} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="choice-sheet-layout">
      <header>
        <h2 id={titleId} ref={titleRef} tabIndex={-1}>{title}</h2>
        <button type="button" className="choice-sheet-close" aria-label={closeLabel} onClick={onClose}><Icon name="close"/></button>
      </header>
      <div className="choice-sheet-content">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  </dialog>;
}
