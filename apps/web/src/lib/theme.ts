import { useState } from 'react';

export const THEME = { LIGHT: 'light', DARK: 'dark' } as const;

export type Theme = (typeof THEME)[keyof typeof THEME];

/** Same key as the inline script in index.html, which applies it before the first paint. */
const STORAGE_KEY = 'radar-theme';

function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? THEME.DARK : THEME.LIGHT;
}

/** Light/dark toggle. The initial value follows the saved choice or the system setting. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  function toggle(): void {
    const next = theme === THEME.DARK ? THEME.LIGHT : THEME.DARK;
    document.documentElement.classList.toggle('dark', next === THEME.DARK);
    localStorage.setItem(STORAGE_KEY, next);
    setTheme(next);
  }

  return { theme, toggle };
}
