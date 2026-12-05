// Exercises real Supabase services using freshly generated local-only accounts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { publicConfig } from '../scripts/build.mjs';

const {url,key} = publicConfig(process.env,{localTest:true});
const mail = new URL(process.env.FCC_LOCAL_MAIL_URL || 'http://127.0.0.1:54324');
assert.match(mail.origin,/^http:\/\/127\.0\.0\.1:[0-9]+$/);
const suffix = randomUUID().slice(0,8);
const password = randomUUID();

async function fetchLocal(target, options) {
  const request = new URL(target);
  assert.equal(request.hostname,'127.0.0.1');
  return fetch(request,{...options,redirect:'manual',signal:AbortSignal.timeout(6000)});
}

async function api(path, {token, method='GET', body}={}) {
  const res = await fetchLocal(url+path,{method,headers:{
    apikey:key, ...(token ? {Authorization:'Bearer '+token} : {}),
    'Content-Type':'application/json', Prefer:'return=representation'
  },...(body ? {body:JSON.stringify(body)} : {})});
  assert.ok(res.ok,`${method} ${path.split('?')[0]} returned ${res.status}`);
  const raw = await res.text();
  return raw ? JSON.parse(raw) : null;
}

async function confirmEmail(email) {
  for (let attempt=0;attempt<30;attempt++) {
    const list = await (await fetchLocal(new URL('/api/v1/messages',mail))).json();
    const item = list.messages?.find(message => message.To.some(address => address.Address===email));
    if (item) {
      const message = await (await fetchLocal(new URL('/api/v1/message/'+item.ID,mail))).json();
      const confirmation = message.HTML.match(/href="([^"]*\/verify\?[^"]+)"/)?.[1]?.replaceAll('&amp;','&');
      assert.ok(confirmation,'Supabase confirmation link missing in Mailpit');
      const target = new URL(confirmation);
      assert.equal(target.origin,url);
      const result = await fetchLocal(target);
      assert.ok([302,303].includes(result.status),'Supabase did not redirect after confirmation');
      assert.doesNotMatch(result.headers.get('location') || '', /error=/);
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  assert.fail('Mailpit did not receive confirmation');
}

const login = email => api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
async function account(role) {
  const email = `fcc-${role}-${suffix}@example.test`;
  await api('/auth/v1/signup',{method:'POST',body:{email,password}});
  await confirmEmail(email);
  const {access_token:token} = await login(email);
  return {email,token};
}
const rpc = (name,token,body) => api('/rest/v1/rpc/'+name,{token,method:'POST',body});
const rows = token => api('/rest/v1/household_tasks?select=id,title,household_id',{token});
const [owner, member, outsider] = await Promise.all(['owner','member','outsider'].map(account));
console.log('PASS Auth confirmation via Mailpit and password login');

const createHousehold = (title, token) => rpc('create_household',token,{p_name:title,p_currency:'EUR',p_date_format:'eu'});
await createHousehold('Fixture A '+suffix,owner.token);
await createHousehold('Fixture B '+suffix,outsider.token);
const [membership] = await api('/rest/v1/household_memberships?select=household_id&role=eq.owner',{token:owner.token});
const [{invitation_token}] = await rpc('create_household_invitation',owner.token,{
  p_household_id:membership.household_id,p_invited_email:member.email,p_role:'member',p_expires_in:'7 days'
});
await rpc('accept_household_invitation',member.token,{p_invitation_token:invitation_token});
const [task] = await api('/rest/v1/household_tasks',{method:'POST',token:owner.token,body:{
  id:randomUUID(),title:'Fixture '+suffix,household_id:membership.household_id,priority:'Normal'
}});
assert.ok((await rows(member.token)).some(row=>row.id===task.id));
assert.ok(!(await rows(outsider.token)).some(row=>row.id===task.id));
assert.deepEqual(await api('/rest/v1/household_tasks?id=eq.'+task.id,{
  method:'PATCH',token:outsider.token,body:{title:'Outsider fixture'}
}),[]);
assert.deepEqual(await api('/rest/v1/household_tasks?id=eq.'+task.id,{
  method:'DELETE',token:outsider.token
}),[]);
await api('/rest/v1/household_tasks?id=eq.'+task.id,{method:'PATCH',token:member.token,body:{title:'Updated '+suffix}});
assert.ok((await rows(owner.token)).some(row=>row.id===task.id && row.title==='Updated '+suffix));
console.log('PASS household invitation acceptance, shared reads and writes, outsider read/update/delete isolation');

const profile = token => api('/auth/v1/user',{token});
for (const [user,language] of [[owner,'el'],[member,'en']]) {
  const result = await api('/auth/v1/user',{method:'PUT',token:user.token,body:{data:{fcc_ui_language:language}}});
  assert.equal(result.user_metadata.fcc_ui_language,language);
  const fresh = await login(user.email);
  assert.equal((await profile(fresh.access_token)).user_metadata.fcc_ui_language,language);
}
assert.equal((await profile(owner.token)).user_metadata.fcc_ui_language,'el');
assert.equal((await profile(outsider.token)).user_metadata.fcc_ui_language,undefined);
console.log('PASS account languages independent and retained in fresh authenticated sessions');

if (process.env.FCC_LOCAL_BROWSER_SDK) {
  const { spawnSync } = await import('node:child_process');
  const browser = spawnSync('python3',['tests/local-supabase-browser.py'],{
    input:JSON.stringify({owner:owner.email,member:member.email,password,suffix}),
    stdio:['pipe','inherit','inherit']
  });
  assert.equal(browser.status,0,'Loopback WebKit checks failed');
}
