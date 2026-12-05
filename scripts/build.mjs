import { mkdir, rm, cp, readFile, writeFile } from 'node:fs/promises';

export function publicConfig(env, { localTest = false } = {}) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY).');
  const parsed = new URL(url);
  const validOrigin = localTest
    ? parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1' && Boolean(parsed.port)
    : parsed.protocol === 'https:';
  if (!validOrigin || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw new Error(localTest ? 'Local Supabase must use http://127.0.0.1 with an explicit port.' : 'SUPABASE_URL must be an HTTPS project origin.');
  }
  if (!key.startsWith('sb_publishable_')) {
    let payload;
    try { payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()); } catch {}
    if (payload?.role !== 'anon') throw new Error('Only a publishable or anon key may be included in browser assets.');
  }
  const config = { url: parsed.origin, key };
  if (localTest) {
    config.localTest = true;
    if (env.FCC_LOCAL_EDGE_INVITES === 'yes') config.localEdgeInvites = true;
  }
  return config;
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

export function bilingualLocalWorkspace(source) {
  const languagePicker = id => `<label for="${id}">Language</label><select id="${id}">` +
    '<option value="en" lang="en">English</option><option value="el" lang="el">Ελληνικά</option></select>';
  const mainScript = /<script>\s*const \$=id=>document\.getElementById\(id\),KEY=.*?<\/script>/s;
  if (!mainScript.test(source)) throw new Error('Missing original Local Workspace startup script.');
  return source.replace(mainScript,'<script defer src="auth/local-workspace.js"></script>')
    .replace('<p class="onboard-lead">',languagePicker('onboardLanguage')+'<p class="onboard-lead">')
    .replace('<h3>🏡 Family & Home</h3>',languagePicker('localLanguage')+'\n<h3>🏡 Family & Home</h3>')
    .replace('greeting.textContent = text','greeting.textContent = window.fccLocalTranslate?.(text) ?? text')
    .replace('  setInterval(updateTimeGreeting, 60000);',
      "  document.addEventListener('fcc-language-change', updateTimeGreeting);\n  setInterval(updateTimeGreeting, 60000);");
}

export async function build(env = process.env, { allowUnconfigured = false, localTest = false } = {}) {
  const hasConfig = Boolean(env.SUPABASE_URL || env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY);
  // Cloudflare may validate static assets before auth has been configured.
  // Partial or invalid configuration must still fail before replacing output.
  const config = allowUnconfigured && !hasConfig ? null : publicConfig(env,{localTest});
  const output = localTest ? 'dist-local' : 'dist';
  await rm(output, { recursive: true, force: true });
  await mkdir(`${output}/auth`, { recursive: true });
  // Only the current local workspace and authenticated application are served.
  // Historical HTML snapshots, SQL, tests and environment files are excluded.
  await cp('auth', `${output}/auth`, { recursive: true });
  const localWorkspace = await readFile('index.html','utf8');
  const shared = await readFile('shared.html','utf8');
  const appearance = originalAppearance(localWorkspace,localTest
    ? shared.replace("connect-src 'self' https://*.supabase.co",`connect-src 'self' ${config.url}`)
    : shared);
  await writeFile(`${output}/auth/household-art.css`,appearance.css);
  await writeFile(`${output}/shared.html`,appearance.html);
  const bilingualLocal = bilingualLocalWorkspace(localWorkspace);
  await writeFile(`${output}/local.html`,bilingualLocal);
  const staging = config?.url === 'https://lytlyemzothzsmcbkgwx.supabase.co';
  await writeFile(`${output}/index.html`,staging || localTest ? appearance.html : bilingualLocal);
  await writeFile(`${output}/auth/config.js`, `window.FCC_AUTH_CONFIG = ${JSON.stringify(config).replaceAll('<', '\\u003c')};\n`);
  if (!config) console.log('Built static workspaces with shared authentication disabled: public Supabase configuration is absent.');
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await build(process.env,{localTest:process.argv.includes('--local-test')});
