import { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

export function useTheme() {
  const [dark, setDark] = useState<boolean>(false);

  const theme: ThemeMode = dark ? 'dark' : 'light';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const setTheme = (mode: ThemeMode) => {
    setDark(mode === 'dark');
  };

  return { dark, setDark, theme, setTheme, toggleTheme: () => setDark((d) => !d) };
}