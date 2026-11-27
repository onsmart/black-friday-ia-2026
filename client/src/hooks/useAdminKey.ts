import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "bfia-admin-key";
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Senha do painel guardada apenas nesta aba (sessionStorage). */
export function getAdminKey(): string | null {
  if (typeof window === "undefined") return null;
  return read();
}

function write(value: string | null) {
  try {
    if (value) window.sessionStorage.setItem(STORAGE_KEY, value);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // sessionStorage indisponível: a senha vale só até recarregar.
  }
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAdminKey() {
  const key = useSyncExternalStore(subscribe, getAdminKey, () => null);
  const signIn = useCallback((password: string) => write(password.trim()), []);
  const logout = useCallback(() => write(null), []);
  return { key, signIn, logout };
}
