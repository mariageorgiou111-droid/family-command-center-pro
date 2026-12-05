// Share only these original display preferences with the local workspace on this origin.
const keys = new Set(['fccUserName','fccThemeMode','fccSeasonTheme']);
export function appearancePreference(key) {
  if (!keys.has(key)) return '';
  try { return window.localStorage.getItem(key) || ''; } catch { return ''; }
}
export function setAppearancePreference(key,value) {
  if (!keys.has(key)) return;
  try { window.localStorage.setItem(key,value); } catch { /* Storage can be disabled. */ }
}
