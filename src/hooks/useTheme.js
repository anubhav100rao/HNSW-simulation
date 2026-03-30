import { useState, useEffect } from 'react';

const STORAGE_KEY = 'hnsw-theme';

/**
 * Manages the app's color-theme preference ('dark' or 'light').
 * Defaults to 'dark' and persists the user's choice in localStorage.
 */
export function useTheme() {
  const [preference, setPreference] = useState(
    () => localStorage.getItem(STORAGE_KEY) || 'dark'
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', preference);
    localStorage.setItem(STORAGE_KEY, preference);
  }, [preference]);

  return [preference, setPreference];
}
