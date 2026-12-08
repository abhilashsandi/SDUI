'use client';

import type { ColorToken } from '@sdui/schema';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Show = (message: string, color?: ColorToken) => void;

const ToastContext = createContext<Show>(() => {});

export const useToast = () => useContext(ToastContext);

/** Lives in the layout, so a message survives navigation. */
export function Toaster({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; color: ColorToken } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback<Show>((message, color = 'default') => {
    clearTimeout(timer.current);
    setToast({ message, color });
    timer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      {/* Always present, so screen readers announce what appears in it. */}
      <div role="status" className="toast-region">
        {toast && (
          <p className="toast" style={{ borderColor: `var(--sdui-color-${toast.color})` }}>
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  );
}
