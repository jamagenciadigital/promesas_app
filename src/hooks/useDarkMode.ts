import { useEffect, useState } from 'react';

type ThemeMode = 'system' | 'light' | 'dark';

function getStoredMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  const savedTheme = localStorage.getItem('theme');
  return savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system' ? savedTheme : 'system';
}

function resolveMode(mode: ThemeMode) {
  if (mode !== 'system') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useDarkMode() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return resolveMode(getStoredMode()) === 'dark';
    }
    return false;
  });

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.toggle('dark', isDarkMode);
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
    root.style.colorScheme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  const toggleDarkMode = () => setIsDarkMode(!isDarkMode);

  const setSystemMode = () => {
    localStorage.setItem('theme', 'system');
    setIsDarkMode(resolveMode('system') === 'dark');
  };

  return { isDarkMode, toggleDarkMode, setIsDarkMode, setSystemMode };
}
