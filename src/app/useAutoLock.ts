import { useEffect } from 'react';
import { loadPinRecord } from '../services/security/pin';
import { useLock } from './lockStore';

/** How long the app may stay in the background before it asks for the PIN again. */
export const AUTO_LOCK_AFTER_MS = 60000;

/** Locks the app when it returns to the foreground after being hidden for AUTO_LOCK_AFTER_MS. */
export function useAutoLock(): void {
  useEffect(() => {
    let hiddenAt: number | null = null;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const hiddenFor = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (hiddenFor >= AUTO_LOCK_AFTER_MS && loadPinRecord() !== null) useLock.getState().lock();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);
}
