'use strict';

const themeStorageKey = 'putt-tracker-theme';
const availableThemes = new Set(['light', 'dark', 'system']);
const themeRoot = document.documentElement;
let activeTheme = 'light';

try {
  const savedTheme = localStorage.getItem(themeStorageKey);
  if (availableThemes.has(savedTheme)) activeTheme = savedTheme;
} catch {
  // Keep the light theme when browser storage is unavailable.
}
themeRoot.dataset.theme = activeTheme;

document.addEventListener('DOMContentLoaded', () => {
  const themePicker = document.querySelector('#theme-picker');
  if (!themePicker) return;
  themePicker.value = activeTheme;
  themePicker.addEventListener('change', () => {
    activeTheme = themePicker.value;
    themeRoot.dataset.theme = activeTheme;
    try {
      localStorage.setItem(themeStorageKey, activeTheme);
    } catch {
      // The selected theme still applies for this page when storage is unavailable.
    }
  });
});
