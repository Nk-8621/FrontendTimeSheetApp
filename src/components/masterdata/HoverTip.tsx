import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './EffectiveHoursPanel.module.css';

/** EFFECTIVE HOURS (Dec 2026): small hover/focus tooltip. Drawn in a portal
 * with fixed position, so table scroll areas don't cut it off. */
export function HoverTip({ tip, children, block = false }: { tip: ReactNode; children: ReactNode; block?: boolean }) {
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const below = r.top < 120;
    setPos({ x: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150), y: below ? r.bottom + 8 : r.top - 8, below });
  };
  const Tag = block ? 'div' : 'span';
  return (
    <Tag
      className={styles.tipHost}
      tabIndex={0}
      onMouseEnter={(e) => show(e.currentTarget)}
      onMouseLeave={() => setPos(null)}
      onFocus={(e) => show(e.currentTarget)}
      onBlur={() => setPos(null)}
    >
      {children}
      {pos && createPortal(
        <div role="tooltip" className={`${styles.tip} ${pos.below ? styles.tipBelow : ''}`} style={{ left: pos.x, top: pos.y }}>{tip}</div>,
        document.body,
      )}
    </Tag>
  );
}
