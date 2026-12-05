import test from 'node:test';
import assert from 'node:assert/strict';
import { currentLanguage, loadLanguage, setLanguage } from '../auth/language.mjs';
import { publicConfig } from '../scripts/build.mjs';

test('local auth build accepts only loopback and Cloudflare builds reject loopback HTTP', () => {
  const local = { SUPABASE_URL:'http://127.0.0.1:54321', SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture' };
  const options = { localTest:true };
  assert.deepEqual(publicConfig(local,options), {url:local.SUPABASE_URL,key:local.SUPABASE_PUBLISHABLE_KEY,localTest:true});
  assert.throws(() => publicConfig(local), /HTTPS/);
  const wantsEdges = {...local,FCC_LOCAL_EDGE_INVITES:'yes'};
  assert.equal(publicConfig(wantsEdges,options).localEdgeInvites,true);
  assert.equal(publicConfig({...wantsEdges,SUPABASE_URL:'https://remote.supabase.co'}).localEdgeInvites,undefined);
  assert.throws(() => publicConfig({...local,SUPABASE_URL:'https://remote.supabase.co'},options), /127\.0\.0\.1/);
  assert.throws(() => publicConfig({...local,SUPABASE_PUBLISHABLE_KEY:'sb_secret_fixture'},options), /publishable or anon/);
});

test('account locale wins over this browser and invalid metadata cannot set a language', () => {
  const entries = new Map();
  globalThis.document = {documentElement:{}};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(key,value) => entries.set(key,value),
    getItem:key => entries.get(key)
  }});
  try {
    setLanguage('el','owner-a');
    loadLanguage('owner-a','en','en');
    assert.equal(currentLanguage(),'en');
    loadLanguage('owner-a','en','admin');
    assert.equal(currentLanguage(),'el');
    loadLanguage('member-a','en','en');
    assert.equal(currentLanguage(),'en');
    entries.clear();
    loadLanguage('owner-a','en','el');
    assert.equal(globalThis.document.documentElement.lang,'el');
  } finally {
    delete globalThis.localStorage;
    delete globalThis.document;
  }
});
