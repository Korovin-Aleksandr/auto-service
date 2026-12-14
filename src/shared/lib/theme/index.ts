export const themePreferences = ['light', 'dark', 'system'] as const;
export type ThemePreference = typeof themePreferences[number];

export const themeStorageKey = 'auto_theme';

export function parseThemePreference(value: string | null | undefined): ThemePreference {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return 'system';
}

export function readThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    return parseThemePreference(window.localStorage.getItem(themeStorageKey));
  } catch {
    return 'system';
  }
}

export function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference === 'light' || preference === 'dark') return preference;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function applyThemePreference(preference: ThemePreference) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (preference === 'light' || preference === 'dark') {
    root.dataset.theme = preference;
  } else {
    delete root.dataset.theme;
  }
  try {
    window.localStorage.setItem(themeStorageKey, preference);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

/**
 * Runs before first paint to prevent a theme flash without breaking Next.js cacheComponents.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${themeStorageKey}');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}}catch(e){}})();`;
