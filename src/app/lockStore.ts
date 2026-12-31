import { create } from 'zustand';
import { loadPinRecord } from '../services/security/pin';

interface LockState {
  locked: boolean;
  lock: () => void;
  unlock: () => void;
}

/** The app starts locked when a PIN is set. The lock is not stored, so every launch asks for the PIN. */
export const useLock = create<LockState>()((set) => ({
  locked: loadPinRecord() !== null,
  lock: () => set({ locked: true }),
  unlock: () => set({ locked: false }),
}));
