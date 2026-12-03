import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Prints arbitrary content (a receipt, a label) without the rest of the app.
 * Returns [portal, print]: render `portal` anywhere and call `print(<Content />)`.
 */
export function usePrint() {
  const [content, setContent] = useState(null);

  useEffect(() => {
    if (!content) return;
    document.body.classList.add('printing');
    const done = () => {
      document.body.classList.remove('printing');
      setContent(null);
    };
    window.addEventListener('afterprint', done, { once: true });
    const timer = setTimeout(() => window.print(), 100);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('printing');
    };
  }, [content]);

  const portal = content ? createPortal(<div className="print-root">{content}</div>, document.body) : null;
  return [portal, setContent];
}
