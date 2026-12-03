import { mkdir, rm, copyFile, cp, readFile, writeFile } from 'node:fs/promises';

export function publicConfig(env) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY).');
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw new Error('SUPABASE_URL must be an HTTPS project origin.');
  }
  if (!key.startsWith('sb_publishable_')) {
    let payload;
    try { payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()); } catch {}
    if (payload?.role !== 'anon') throw new Error('Only a publishable or anon key may be included in browser assets.');
  }
  return { url: parsed.origin, key };
}

// Keep original visual assets and markup as the source of truth. No legacy data scripts are loaded.
export function originalAppearance(source, shared) {
  const sidebar = source.match(/<aside>.*?<\/aside>/s)?.[0];
  const hero = source.match(/<div class="top">.*?(?=<div id="dashboard")/s)?.[0];
  const dashboard = source.match(/<div id="dashboard".*?(?=<div id="calendar")/s)?.[0];
  const styles = [...source.matchAll(/<style[^>]*>(.*?)<\/style>/gs)].map(match => match[1]);
  if (!sidebar || !hero || !dashboard || !styles.length) throw new Error('Missing original dashboard appearance.');
  const safeHero = hero.replace(/<select[^>]*>.*?<\/select>/gs,'')
    .replace(/ id="([^"]+)" style="([^"]+)"/g,(_,id,style) => {
      styles.push(`#${id}{${style}}`);
      return ` id="${id}"`;
    });
  const modules = source.match(/<div id="calendar".*?(?=<div id="settings")/s)?.[0];
  if (!modules) throw new Error('Missing original module forms.');
  const safeModules = modules.replace(/ on[a-z]+="[^"]*"/gi,'').replace(/ style="[^"]*"/gi,'');
  const html = shared.replace('<!-- original-dashboard -->',
    `<template id="original-shell"><div class="app">${sidebar}<main>${safeHero}<div class="household-content"></div></main></div></template>
` +
    `<template id="original-dashboard">${dashboard}</template>\n` +
    `<template id="original-modules">${safeModules}</template>`);
  return { html, css: styles.join('\n') };
}

export async function build(env = process.env, { allowUnconfigured = false } = {}) {
  const hasConfig = Boolean(env.SUPABASE_URL || env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY);
  // Cloudflare may validate static assets before auth has been configured.
  // Partial or invalid configuration must still fail before replacing output.
  const config = allowUnconfigured && !hasConfig ? null : publicConfig(env);
  await rm('dist', { recursive: true, force: true });
  await mkdir('dist/auth', { recursive: true });
  // Only the current local workspace and authenticated application are served.
  // Historical HTML snapshots, SQL, tests and environment files are excluded.
  await Promise.all(['index.html', 'shared.html'].map(file => copyFile(file, `dist/${file}`)));
  await cp('auth', 'dist/auth', { recursive: true });
  const localWorkspace = await readFile('index.html','utf8');
  const appearance = originalAppearance(localWorkspace,await readFile('shared.html','utf8'));
  await writeFile('dist/auth/household-art.css',appearance.css);
  await writeFile('dist/shared.html',appearance.html);
  await copyFile('index.html','dist/local.html');
  if (config?.url === 'https://lytlyemzothzsmcbkgwx.supabase.co') {
    // The staging entry opens the shared workspace. The original workspace remains on the same origin.
    await writeFile('dist/index.html',appearance.html);
  }
  await writeFile('dist/auth/config.js', `window.FCC_AUTH_CONFIG = ${JSON.stringify(config).replaceAll('<', '\\u003c')};\n`);
  if (!config) console.log('Built static workspaces with shared authentication disabled: public Supabase configuration is absent.');
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await build();
