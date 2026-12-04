import { build, publicConfig } from './build.mjs';

// Asset generation only; never deploys or modifies the database.
const expectedOrigin = 'https://lytlyemzothzsmcbkgwx.supabase.co';
const config = publicConfig(process.env);
if (config.url !== expectedOrigin) {
  throw new Error('Private beta build requires the designated staging project.');
}
await build({ SUPABASE_URL: config.url, SUPABASE_PUBLISHABLE_KEY: config.key });
await import('./validate-cloudflare-dist.mjs');
console.log('Staging-only asset validation passed; live authentication remains to be tested.');
