// Real Chromium + a fake SDK: verifies UI, guards and browser persistence.
// This never contacts Supabase. Real RLS checks are separate and opt-in.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { originalAppearance } from '../scripts/build.mjs';
const appearance = originalAppearance(await readFile('index.html','utf8'),await readFile('shared.html','utf8'));

const server=createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/blank'){res.end('<!doctype html><title>Test</title>');return;}
    const requestedFile = path === '/auth/staging-test-config.js' ? '/auth/config.js' : path;
    let content = path === '/auth/household-art.css' ? Buffer.from(appearance.css) : await readFile('.' + requestedFile);
    if(path==='/shared.html') {
      let html = appearance.html.replace(/<script src="https:\/\/cdn[^>]+><\/script>/,'<script src="tests/mock-sdk.js"></script>');
      if (new URL(req.url,'http://localhost').searchParams.has('staging-test')) html = html.replace('auth/config.js','auth/staging-test-config.js');
      content = Buffer.from(html);
    }
    if(path==='/auth/staging-test-config.js') {
      content=Buffer.from('window.FCC_AUTH_CONFIG={url:"https://lytlyemzothzsmcbkgwx.supabase.co",key:"sb_publishable_test"};');
    } else if(path==='/auth/config.js') content=Buffer.from('window.FCC_AUTH_CONFIG={url:"https://test.supabase.co",key:"sb_publishable_test"};');
    res.setHeader('Content-Type',path.endsWith('.mjs')||path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html');
    res.end(content);
  }catch{res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const profile=await mkdtemp('/tmp/fcc-phase2b-browser-test-');
const chrome=spawn(process.env.CHROMIUM_PATH||'/usr/bin/chromium',['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
let socket;
try {
  const endpoint=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Chromium startup timed out')),15000);
    chrome.on('error',reject);
    chrome.stderr.on('data',chunk=>{const match=chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timeout);resolve(match[1]);}});
    chrome.on('exit',code=>reject(new Error(`Chromium exited ${code}`)));
  });
  socket=new WebSocket(endpoint);await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
  let id=0;const pending=new Map();
  socket.addEventListener('message',({data})=>{const item=JSON.parse(data);if(item.id){const p=pending.get(item.id);pending.delete(item.id);item.error?p.reject(new Error(item.error.message)):p.resolve(item.result);}});
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const requestId=++id;pending.set(requestId,{resolve,reject});socket.send(JSON.stringify({id:requestId,method,params,...(sessionId?{sessionId}:{})}));});
  const {targetInfos}=await send('Target.getTargets');
  const {sessionId}=await send('Target.attachToTarget',{targetId:targetInfos.find(t=>t.type==='page').targetId,flatten:true});
  const command=(method,params)=>send(method,params,sessionId);
  await command('Page.enable');await command('Runtime.enable');
  const evaluate=async(expression)=>{
    const result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.text+JSON.stringify(result.exceptionDetails.exception));
    return result.result.value;
  };
  const wait=async(expression)=>{
    const until=Date.now()+10000;
    while(Date.now()<until){if(await evaluate(expression)) return;await new Promise(r=>setTimeout(r,50));}
    throw new Error(`Timed out: ${expression}\n${await evaluate('document.body.innerText')}`);
  };
  const navigate=async(path)=>{await command('Page.navigate',{url:origin+path});await wait('document.readyState === "complete"');};
  const click=label=>evaluate(`Array.from(document.querySelectorAll('button')).find(x=>x.textContent===${JSON.stringify(label)}).click()`);
  const submit=values=>evaluate(`(()=>{const entries=Object.entries(${JSON.stringify(values)});const form=Array.from(document.forms).find(item=>entries.every(([key])=>item.elements.namedItem(key)));for(const [key,value] of entries)form.elements.namedItem(key).value=value;form.requestSubmit();})()`);
  await navigate('/blank');
  const sentinel=JSON.stringify({tasks:[{id:'local-one',t:'Keep my data'}],unknownFutureField:'preserve'});
  await evaluate(`localStorage.setItem('fccProDataV7_6_QA',${JSON.stringify(sentinel)});localStorage.setItem('fccFamilyName','Local family');`);
  await navigate('/shared.html#household');
  await wait('document.querySelector("h1")?.textContent === "Sign in"');
  assert.equal(await evaluate('document.querySelector("#app").textContent.includes("Add record")'),false);
  await evaluate('mockState.failLogin=true');
  await submit({email:'owner@example.com',password:'password123'});
  await wait('document.querySelector("#status").textContent.includes("Invalid login")');
  await evaluate('mockState.failLogin=false');
  await submit({email:'owner@example.com',password:'password123'});
  await wait('document.querySelector("h1")?.textContent.includes("Set up")');
  // A protected route cannot bypass missing membership.
  await evaluate('location.hash="household"');
  await wait('document.querySelector("h1")?.textContent.includes("Set up")');
  await submit({household:'Our household',currency:'EUR',date:'eu'});
  await wait('document.querySelector("#homeName")?.textContent === "Our household"');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await wait('document.documentElement.scrollWidth <= 390');
  for (const [label,required] of [
    ['Calendar','#eventDate'],['Tasks','#newTask'],['Home Care','#historyParent'],
    ['Finance','#annualReportBtn'],['Meals','#mealDay']
  ]) {
    await evaluate(`Array.from(document.querySelectorAll('#nav button')).find(button => button.textContent.includes(${JSON.stringify(label)})).click()`);
    await wait(`Boolean(document.querySelector(${JSON.stringify(required)}))`);
    assert.equal(await evaluate('document.querySelector("#app").textContent.includes("Add record")'),false);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= 390'),true);
  }
  await evaluate('location.hash="tasks"');
  await wait('Boolean(document.querySelector("#taskDue"))');
  assert.equal(await evaluate('document.querySelector("#taskDue").type'),'date');
  assert.equal(await evaluate('document.querySelector("#taskDue").lang'),'en-GB');
  await evaluate(`(() => {const control = document.querySelector('#taskDue'); control.value = '2026-12-05'; control.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  assert.equal(await evaluate('document.querySelector("#taskDue").nextElementSibling.textContent'),'05/12/2026');
  assert.equal(await evaluate('document.querySelector("#taskDue").value'),'2026-12-05');
  await evaluate('location.hash="meals"');
  await wait('document.querySelectorAll(".shared-week > div").length === 7');
  await evaluate(`Array.from(document.querySelectorAll('#nav button')).find(button => button.textContent.includes('Settings')).click()`);
  await wait('document.querySelector("#app").textContent.includes("Our household · owner")');
  assert.equal(await evaluate('document.querySelector("#app").textContent.includes("Invite Member")'),true);
  assert.equal(await evaluate('document.querySelectorAll(".theme-choice").length'),8);
  await evaluate(`document.querySelector('.theme-choice[data-theme="winter"]').click()`);
  await wait('document.body.classList.contains("season-winter")');
  assert.equal(await evaluate('localStorage.getItem("fccThemeMode")'),'manual');
  assert.equal(await evaluate('document.querySelector("#original-appearance").media'),'all');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= 390'),true);
  const setLanguage = language => evaluate(`(() => {
    const select = document.querySelector('select[name=language]');
    select.value = '${language}';
    select.dispatchEvent(new Event('change'));
  })()`);
  await setLanguage('el');
  await wait('document.documentElement?.lang === "el" && document.querySelector("#app").textContent.includes("Γλώσσα")');
  const greekPages = {dashboard:'Αρχική',calendar:'Ημερολόγιο',tasks:'Εργασίες','home-care':'Φροντίδα σπιτιού',finance:'Οικονομικά',meals:'Γεύματα',settings:'Ρυθμίσεις'};
  for (const [width,height] of [[1920,1080],[1366,768],[1024,768],[768,1024],[390,844],[320,720]]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width < 900});
    for (const [page,label] of Object.entries(greekPages)) {
      await evaluate(`location.hash=${JSON.stringify(page)}`);
      await wait(`document.querySelector('#nav [aria-current=page]')?.textContent.endsWith(${JSON.stringify(label)})`);
      assert.equal(await evaluate(`document.documentElement.scrollWidth <= ${width}`),true,`Greek ${page} overflows at ${width}px`);
    }
  }
  assert.equal(await evaluate('Object.keys(localStorage).some(key=>key.startsWith("fcc.language.") && key!=="fcc.language.guest" && localStorage.getItem(key)==="el")'),true);
  await setLanguage('en');
  await wait('document.querySelector("#app").textContent.includes("Invite Member")');
  for (const [width,height] of [[1920,1080],[1366,768],[1024,768],[768,1024],[390,844],[320,720]]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width < 900});
    for (const page of ['dashboard','calendar','tasks','home-care','finance','meals','settings']) {
      await evaluate(`location.hash=${JSON.stringify(page)}`);
      await wait(`document.querySelector('#nav [aria-current=page]')?.textContent.slice(2).toLowerCase().replaceAll(' ','-').endsWith(${JSON.stringify(page)})`);
      assert.equal(await evaluate(`document.documentElement.scrollWidth <= ${width}`),true,`${page} overflows at ${width}px`);
    }
    await wait('document.querySelector("#original-appearance").media === "all" && getComputedStyle(document.querySelector(".original-household .app")).display === "grid"');
    const logoLayout = await evaluate(`(() => {
      const art = document.querySelector('aside > .home-art');
      const brand = document.querySelector('aside > .brand');
      const nav = document.querySelector('aside > nav');
      const illustration = art.getBoundingClientRect();
      return getComputedStyle(art).display === 'none' ||
        (brand.getBoundingClientRect().bottom <= illustration.top &&
         illustration.bottom <= nav.getBoundingClientRect().top + 1);
    })()`);
    assert.equal(logoLayout,true,`Sidebar logo overlaps content at ${width}px`);
  }
  await submit({'invite-email':'member@example.com',role:'member'});
  await wait('document.querySelector("output")?.textContent.includes("#invite=")');
  assert.equal(await evaluate('Object.values(localStorage).some(x=>x.includes("a".repeat(64)))'),false);
  await click('Hide invitation link');
  assert.equal(await evaluate('document.querySelector("output").textContent'),'');
  await click('List invitations');await wait('document.querySelector("#app").textContent.includes("member@example.com")');
  await click('Revoke');await wait('document.querySelector("#status").textContent.includes("revoked")');
  await click('Sign out');await wait('document.querySelector("h1")?.textContent === "Sign in"');
  assert.equal(await evaluate('localStorage.getItem("fcc-supabase-auth-v1")'),null);
  assert.equal(await evaluate('document.querySelector("#app").textContent.includes("Our household")'),false);
  // Confirmed signup, forgot-password and recovery UI paths.
  await evaluate('location.hash="signup"');await wait('document.querySelector("h1")?.textContent === "Create your account"');
  await submit({email:'new@example.com',password:'password123',confirm:'password123',name:'New member'});
  await wait('document.querySelector("#status").textContent.includes("at least 12 characters")');
  assert.equal(await evaluate('mockState.calls.some(call=>call[0]==="signup")'),false);
  await submit({email:'new@example.com',password:'password1234',confirm:'password1234',name:'New member'});
  await wait('document.querySelector("#status").textContent.includes("Check your email")');
  await evaluate('location.hash="forgot"');await wait('document.querySelector("h1")?.textContent === "Reset your password"');
  await submit({email:'new@example.com'});await wait('document.querySelector("#status").textContent.includes("email will arrive")');
  await evaluate('location.hash="login"');await wait('document.querySelector("h1")?.textContent === "Sign in"');
  await submit({email:'owner@example.com',password:'password123'});await wait('document.querySelector("h1")?.textContent.includes("Set up")');
  await navigate('/shared.html#household');
  await wait('document.querySelector("h1")?.textContent.includes("Set up")');
  assert.equal(await evaluate('document.querySelector("#app").textContent.includes("owner@example.com")'),true);
  await evaluate('mockAuthEvent("PASSWORD_RECOVERY",JSON.parse(localStorage.getItem("fcc-supabase-auth-v1")))');
  await wait('document.querySelector("h1")?.textContent === "Choose a new password"');
  assert.equal(await evaluate(`document.querySelector('input[name=password]').minLength`),12);
  await submit({password:'shortpass11',confirm:'shortpass11'});
  await wait('document.querySelector("#status").textContent.includes("at least 12 characters")');
  assert.equal(await evaluate('mockState.calls.some(call=>call[0]==="reset")'),false);
  await submit({password:'newpassword123',confirm:'newpassword123'});
  await wait('document.querySelector("#status").textContent === "Password updated."');
  await click('Sign out');await wait('document.querySelector("h1")?.textContent === "Sign in"');
  await navigate('/shared.html#invite='+'b'.repeat(64));
  await wait('location.hash === "#onboarding"');
  await wait('document.querySelector("h1")?.textContent === "Sign in"');
  assert.equal(await evaluate('location.hash'),'#onboarding');
  await submit({email:'wrong@example.com',password:'password123'});
  await wait('document.querySelector("form input[name=invitation]")?.value.length === 64');
  await evaluate('document.querySelector("input[name=invitation]").form.requestSubmit()');
  await wait('document.querySelector("#status").textContent.includes("different email")');
  assert.equal(await evaluate('document.querySelector("#app").textContent.includes("Add record")'),false);
  await evaluate('mockAuthEvent("SIGNED_OUT",null)');
  await wait('document.querySelector("h1")?.textContent === "Sign in"');
  assert.equal(await evaluate('localStorage.getItem("fccProDataV7_6_QA")'),sentinel);
  assert.equal(await evaluate('localStorage.getItem("fccFamilyName")'),'Local family');
  await evaluate('localStorage.removeItem("fcc-supabase-auth-v1")');
  await navigate('/shared.html?staging-test#signup');
  await wait('document.querySelector("h1")?.textContent === "Sign in"');
  assert.equal(await evaluate("Array.from(document.links).some(link=>link.hash==='#signup')"),false);
  await submit({email:'owner@example.com',password:'password123'});
  await wait('document.querySelector("h1")?.textContent.includes("Set up")');
  await submit({household:'Our household',currency:'EUR',date:'eu'});
  await wait('document.querySelector("#homeName")?.textContent === "Our household"');
  await evaluate('location.hash="settings"');
  await wait('document.body.innerText.includes("Send invitation email")');
  await submit({'invite-email':'invitee@example.com',role:'member'});
  await wait('document.querySelector("#status").textContent === "Invitation email sent."');
  assert.equal(await evaluate('mockState.calls.some(call=>call[0]==="send-household-invite")'),true);
  await click('Sign out');
  await navigate('/shared.html?staging-test&join='+'c'.repeat(64)+'#type=invite');
  await wait('document.body.innerText.includes("invalid, expired or already used")');
  assert.equal(await evaluate('location.search.includes("join")'),false);
  const activationUrl = (token) => '/shared.html?staging-test#activate='+token;
  await navigate('/shared.html?staging-test&lang=el#activate='+'e'.repeat(64));
  await wait('document.documentElement.lang === "el" && document.querySelector("h1")?.textContent !== "Set your password"');
  assert.equal(await evaluate('location.search.includes("lang=")'),false);
  await setLanguage('en');
  await wait('document.querySelector("h1")?.textContent === "Set your password"');
  await navigate(activationUrl('e'.repeat(64)));
  await wait('document.querySelector("h1")?.textContent === "Set your password"');
  await click('Verify invitation');
  await wait('document.body.innerText.includes("invalid, expired or already used")');
  assert.equal(await evaluate('document.querySelector("input[name=password]")'),null);
  await navigate(activationUrl('d'.repeat(64)));
  await wait('document.querySelector("h1")?.textContent === "Set your password"');
  await click('Verify invitation');
  await wait('document.body.innerText.includes("Invited email: invitee@example.com")');
  await submit({password:'shortpass11',confirm:'shortpass11'});
  await wait('document.querySelector("#status").textContent.includes("at least 12 characters")');
  await evaluate('mockState.revoked=true');
  await submit({password:'newpassword123',confirm:'newpassword123'});
  await wait('document.body.innerText.includes("invalid, expired or already used")');
  assert.equal(await evaluate('Boolean(mockState.activated)'),false);
  assert.equal(await evaluate('mockState.calls.some(call=>call[0]==="reset")'),false);
  await navigate(activationUrl('d'.repeat(64)));
  await wait('document.querySelector("h1")?.textContent === "Set your password"');
  await click('Verify invitation');
  await wait('document.body.innerText.includes("Invited email: invitee@example.com")');
  await submit({password:'newpassword123',confirm:'newpassword123'});
  await wait('document.querySelector("#homeName")?.textContent === "Our household"');
  assert.equal(await evaluate('location.hash.includes("activate")'),false);
  assert.equal(await evaluate('location.hash'),'#dashboard');
  await command('Page.reload');
  await wait('document.querySelector("#homeName")?.textContent === "Our household"');
  await navigate(activationUrl('d'.repeat(64)));
  await wait('document.querySelector("#homeName")?.textContent === "Our household"');
  assert.equal(await evaluate('location.hash'),'#dashboard');
  assert.equal(await evaluate('mockState.calls.some(call=>call[0]==="activate-household-invite")'),false);
  await evaluate('dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true})); dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}))');
  await wait('document.querySelector("#homeName")?.textContent === "Our household"');

  console.log('PASS: Chromium auth forms, protected routes, onboarding, invite display/revocation, recovery, logout, reload persistence, auth-event clearing and local data preservation. SDK mocked; no live RLS claim.');
} finally {
  socket?.close();chrome.kill('SIGTERM');server.close();
  await new Promise(resolve=>chrome.exitCode !== null ? resolve() : chrome.once('exit',resolve));
  await rm(profile,{recursive:true,force:true});
}
