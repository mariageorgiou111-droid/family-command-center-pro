import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { publicConfig } from '../scripts/build.mjs';

const {url,key} = publicConfig(process.env,{localTest:true});
function loopback(value) {
  const target = new URL(value);
  assert.match(target.origin,/^http:\/\/127\.0\.0\.1:[0-9]+$/);
  assert.equal(target.origin,value);
  return value;
}
const origin = loopback(process.env.FCC_LOCAL_APP_ORIGIN);
const mail = loopback(process.env.FCC_LOCAL_MAIL_URL);
const password = randomUUID();
const tag = randomUUID().slice(0,8);
const account = role => `fcc-${role}-${tag}@example.test`;

async function request(base,path,body,token,method=body ? 'POST' : 'GET') {
  const response = await fetch(base+path,{
    method,redirect:'manual',signal:AbortSignal.timeout(9000),
    headers:{apikey:key,...(base===url ? {Origin:origin} : {}),'Content-Type':'application/json',...(token ? {Authorization:'Bearer '+token} : {})},
    ...(body ? {body:JSON.stringify(body)} : {})
  });
  const result = await response.text();
  let data;
  try { data = JSON.parse(result); } catch { data = null; }
  return {status:response.status,data,location:response.headers.get('location')};
}
async function message(email) {
  for (let i=0;i<30;i++) {
    const {data} = await request(mail,'/api/v1/messages');
    const entry = data?.messages?.find(item=>item.To.some(to=>to.Address===email));
    if (entry) return (await request(mail,'/api/v1/message/'+entry.ID)).data;
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  assert.fail('Invitation or confirmation email did not reach Mailpit');
}
function href(email) {
  const link = email.HTML.match(/href="([^"]+)"/)?.[1];
  assert.ok(link);
  return new URL(link.replaceAll('&amp;','&'));
}
const user = account('owner');
assert.equal((await request(url,'/auth/v1/signup',{email:user,password})).status,200);
const confirm = href(await message(user));
assert.equal(confirm.origin,url);
assert.match(confirm.pathname,/\/verify$/);
assert.ok([302,303].includes((await request(url,confirm.pathname+confirm.search)).status));
const login = email => request(url,'/auth/v1/token?grant_type=password',{email,password});
const owner = await login(user);
assert.equal(owner.status,200);
const bearer = owner.data.access_token;
const rpc = (name,body) => request(url,'/rest/v1/rpc/'+name,body,bearer);
assert.equal((await rpc('create_household',{p_name:'Edge fixture '+tag,p_currency:'EUR',p_date_format:'eu'})).status,200);
const tenant = await request(url,'/rest/v1/household_memberships?select=household_id',null,bearer);
assert.equal(tenant.status,200);
const household = tenant.data[0].household_id;
const activate = (token,secret) => request(url,'/functions/v1/activate-household-invite',{token,...(secret ? {password:secret} : {})},key);
async function invite(role,language) {
  const email = account(role);
  const sent = await request(url,'/functions/v1/send-household-invite',{email,language,role:'member'},bearer);
  assert.equal(sent.status,200,`Invitation delivery returned ${sent.status}: ${sent.data?.error || ''}`);
  const item = await message(email);
  const link = href(item);
  assert.equal(link.origin,origin);
  assert.equal(link.searchParams.get('lang'),language);
  assert.equal(item.Subject,language==='el' ? 'Πρόσκληση στο Family Command Center PRO' : 'You’ve been invited to Family Command Center PRO');
  return {email,link:link.href,token:new URLSearchParams(link.hash.slice(1)).get('activate')};
}
const en = await invite('english','en');
const el = await invite('greek','el');
const revoked = await invite('revoked','el');
const expired = await invite('expired','en');
const listed = await rpc('list_household_invitations',{p_household_id:household});
assert.equal(listed.status,200);
const id = listed.data.find(row=>row.invited_email===revoked.email)?.invitation_id;
assert.ok(id);
assert.equal((await rpc('revoke_household_invitation',{p_invitation_id:id})).status,200);

const fixture = process.env.FCC_LOCAL_PSQL;
const databasePort = process.env.FCC_LOCAL_DB_PORT;
assert.ok(fixture && /^\d+$/.test(databasePort || ''),'A loopback PostgreSQL client and port are required for the expiry fixture');
const expiry = spawnSync(fixture,['-h','127.0.0.1','-p',databasePort,'-X','-v','ON_ERROR_STOP=1','-v','email='+expired.email],{
  input:"UPDATE fcc_private.household_invitations SET created_at=now()-interval '2 days', expires_at=now()-interval '1 day' WHERE invited_email=:'email' AND status='pending';",
  encoding:'utf8'
});
assert.equal(expiry.status,0);
assert.match(expiry.stdout,/UPDATE 1/);
for (const fixture of [revoked,expired]) {
  assert.equal((await activate(fixture.token)).status,410);
  assert.equal((await activate(fixture.token,password)).status,410);
  assert.equal((await login(fixture.email)).status,400);
}
const changed = (en.token[0]==='a'?'b':'a')+en.token.slice(1);
assert.equal((await activate(changed,password)).status,410);
assert.equal((await activate('broken',password)).status,400);
assert.equal((await activate(en.token,'short')).status,400);
console.log('PASS Mailpit bilingual delivery, expiry, revocation, tampering and password validation');

const interrupted = await invite('interrupted','el');
const parallel = await invite('parallel','en');
function localSql(input) {
  const result = spawnSync(fixture,['-h','127.0.0.1','-p',databasePort,'-X','-v','ON_ERROR_STOP=1','-At'],{
    input,encoding:'utf8'
  });
  assert.equal(result.status,0,'Loopback SQL fixture failed');
  return result.stdout.trim();
}
assert.match(interrupted.email,/^fcc-interrupted-[0-9a-f]{8}@example\.test$/);
localSql(`
CREATE FUNCTION public.fcc_test_fail_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE id=NEW.user_id AND email='${interrupted.email}') THEN
    RAISE EXCEPTION 'fixture membership failure';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fcc_test_fail_membership BEFORE INSERT ON public.household_memberships
  FOR EACH ROW EXECUTE FUNCTION public.fcc_test_fail_membership();
`);
try {
  assert.equal((await request(url,'/functions/v1/activate-household-invite',{
    token:interrupted.token,password,language:'el'
  },key)).status,503);
} finally {
  localSql('DROP TRIGGER fcc_test_fail_membership ON public.household_memberships; DROP FUNCTION public.fcc_test_fail_membership();');
}
const recoveryUser = await login(interrupted.email);
assert.equal(recoveryUser.status,200);
assert.equal(recoveryUser.data.user.user_metadata.fcc_ui_language,'el');
const recoveryToken = recoveryUser.data.access_token;
assert.deepEqual((await request(url,'/rest/v1/household_memberships?select=household_id',null,recoveryToken)).data,[]);
assert.equal((await activate(interrupted.token,'Different fixture password!')).data.signIn,true);
assert.equal((await request(url,'/auth/v1/token?grant_type=password',{email:interrupted.email,password:'Different fixture password!'})).status,400);
const results = await Promise.all([activate(parallel.token,password),activate(parallel.token,password)]);
assert.deepEqual(results.map(result=>result.status).sort(),[200,410]);
assert.equal((await login(parallel.email)).status,200);
console.log('PASS Auth survives a rolled-back membership write; concurrent activation is single-use');

if (process.env.FCC_LOCAL_BROWSER_SDK) {
  const browser = spawnSync('python3',['tests/local-edge-browser.py'],{
    input:JSON.stringify({en,el,password,user,interrupted}),stdio:['pipe','inherit','inherit']
  });
  assert.equal(browser.status,0,'Loopback Edge browser checks failed');
} else {
  for (const fixture of [en,el]) {
    assert.equal((await activate(fixture.token)).data.email,fixture.email);
    assert.equal((await activate(fixture.token,password)).status,200);
  }
}
if (!process.env.FCC_LOCAL_BROWSER_SDK) {
  const resumed = await request(url,'/rest/v1/rpc/accept_household_invitation',{
    p_invitation_token:interrupted.token
  },recoveryToken);
  assert.equal(resumed.status,200);
}
const signedInAgain = await login(interrupted.email);
assert.equal(signedInAgain.data.user.user_metadata.fcc_ui_language,'el');
for (const entry of [interrupted,parallel]) {
  assert.match(entry.email,/^fcc-[a-z]+-[0-9a-f]{8}@example\.test$/);
  const counts = localSql(`SELECT count(DISTINCT users.id),count(memberships.user_id)
    FROM auth.users users LEFT JOIN public.household_memberships memberships
      ON memberships.user_id=users.id WHERE users.email='${entry.email}';`);
  assert.equal(counts,'1|1');
}
assert.equal((await request(url,'/rest/v1/rpc/accept_household_invitation',{
  p_invitation_token:interrupted.token
},recoveryToken)).status,409);
console.log('PASS recovered account has one membership, unchanged credentials and preserved Greek preference');

for (const fixture of [en,el]) {
  assert.equal((await login(fixture.email)).status,200);
  assert.equal((await activate(fixture.token)).status,410);
  assert.equal((await activate(fixture.token,'New fixture password!')).status,410);
  assert.equal((await login(fixture.email)).status,200);
}
console.log('PASS English and Greek activation, password sign-in and used-link rejection');
