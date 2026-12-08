import { useEffect, useRef } from 'react';

export function useModalDialog() {
  const dialog = useRef(null);

  useEffect(() => {
    const node = dialog.current;
    const opener = document.activeElement;
    node.showModal();

    return () => {
      node.close();
      if (
        opener instanceof HTMLElement &&
        opener !== document.body &&
        opener.isConnected &&
        !opener.matches(':disabled')
      ) {
        opener.focus({ preventScroll: true });
      } else if (document.activeElement === document.body) {
        document.getElementById('main-content')?.focus();
      }
    };
  }, []);

  return dialog;
}
