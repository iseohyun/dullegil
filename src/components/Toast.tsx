import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { subscribeToast } from '../services/toast';
import s from './Toast.module.css';

export function Toast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => subscribeToast(setMsg), []);
  if (!msg) return null;
  return createPortal(
    <div className={s.toast} role="status" aria-live="polite">
      {msg}
    </div>,
    document.body,
  );
}
