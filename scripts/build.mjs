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
  const artwork = {
    classic: localWorkspace.match(/background:#e9dfcf url\("(data:image\/[^"]+)"/)?.[1],
    autumn: localWorkspace.match(/body\.season-autumn::before\{[^\n]*?url\(["']?(data:image\/[^"'\s)]+)/)?.[1],
    winter: localWorkspace.match(/body\.season-winter::before\{[^\n]*?url\(["']?(data:image\/[^"'\s)]+)/)?.[1],
    christmas: localWorkspace.match(/body\.special-christmas::before\{[^\n]*?url\(["']?(data:image\/[^"'\s)]+)/)?.[1]
  };
  if (Object.values(artwork).some(image => !image)) throw new Error('Missing original dashboard artwork.');
  await writeFile('dist/auth/household-art.css',Object.entries(artwork)
    .map(([theme,image]) => `body:has([data-season="${theme}"]){--household-background:url("${image}")}\n`).join(''));
  await copyFile('index.html','dist/local.html');
  if (config?.url === 'https://lytlyemzothzsmcbkgwx.supabase.co') {
    // The staging entry opens the shared workspace. The original workspace remains on the same origin.
    await copyFile('shared.html','dist/index.html');
  }
  await writeFile('dist/auth/config.js', `window.FCC_AUTH_CONFIG = ${JSON.stringify(config).replaceAll('<', '\\u003c')};\n`);
  if (!config) console.log('Built static workspaces with shared authentication disabled: public Supabase configuration is absent.');
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await build();
