import { currentLanguage, errorMessage, loadLanguage, locale, localizeMarkup, setLanguage, t } from './language.mjs';
import { HouseholdService, takeInvitation, routeFor } from './service.mjs';
import { domains } from './domains.mjs';
import { displayDate, displayTimestamp, mountModule } from './modules.mjs';
import { appearancePreference, setAppearancePreference } from './appearance.mjs';

const navIcons = ['⌂','▣','✓','⌂','€','🍴','⚙'];
const themes = [
  ['spring','🌸','Spring'],['summer','☀️','Summer'],['autumn','🍂','Autumn'],['winter','❄️','Winter'],
  ['valentine','💘','Valentine’s'],['easter','🐣','Easter'],['halloween','🎃','Halloween'],['christmas','🎄','Christmas']
];

const minimumPasswordLength = 12;

const root = document.querySelector('#app');
const status = document.querySelector('#status');
const config = window.FCC_AUTH_CONFIG;
let session = null, service, client, epoch = 0, pendingToken = takeInvitation(location, history);
const localAccountLanguage = config?.localTest === true && location.hostname === '127.0.0.1' &&
  /^http:\/\/127\.0\.0\.1:[0-9]+$/.test(config.url);
const accountLanguageKey = 'fcc_ui_language';
let savingLanguage = false;
const inviteOnly = config?.url === 'https://lytlyemzothzsmcbkgwx.supabase.co' ||
  (localAccountLanguage && config.localEdgeInvites === true);
const callback = new URL(location.href);
const invitationLanguage = callback.searchParams.get('lang');
if (['en','el'].includes(invitationLanguage)) {
  setLanguage(invitationLanguage);
  callback.searchParams.delete('lang');
  history.replaceState(null, '', callback.pathname + callback.search + callback.hash);
} else loadLanguage();
const callbackFragment = new URLSearchParams(callback.hash.slice(1));
const activationToken = callbackFragment.get('activate');
let activation = inviteOnly && activationToken !== null
  ? { token: activationToken, email: '', failed: !/^[0-9a-f]{64}$/.test(activationToken) }
  : null;
let invitationEmail = '';
let resumeActivation = false;
let recovery = callback.searchParams.get('flow') === 'recovery';
if (inviteOnly && (activation || callback.searchParams.has('join') || callbackFragment.has('fcc_activation'))) {
  // Retire the previous Auth invitation links without consuming their OTP.
  if (!activation) activation = { failed: true };
  callback.searchParams.delete('join');
  history.replaceState(null, '', callback.pathname + callback.search + '#onboarding');
}
let ready = false, busy = false, stopRecordSync;
const recordSyncInterval = 5000;

function node(tag, text, attrs = {}, translate = true) {
  const el = document.createElement(tag);
  if (text !== null) el.textContent = translate ? t(text) : text;
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}
function message(text = '', error = false) {
  status.textContent = error && text ? errorMessage(text) : t(text);
  status.className = error ? 'error' : '';
}
function button(label, action, kind = '') {
  const el = node('button', label, { type: 'button', class: kind });
  el.addEventListener('click', action);
  return el;
}
function link(label, route) { return node('a', label, { href: `#${route}` }); }
function field(form, name, label, type = 'text', required = true, value = '') {
  const wrapper = node('label', label);
  let input;
  if (Array.isArray(type)) {
    input = node('select', null, { name });
    type.forEach(item => input.append(node('option', item, { value: item })));
  } else {
    input = node('input', null, { name, type });
    if (type === 'email') input.autocomplete = 'email';
    if (type === 'number') { input.min = '0'; input.step = '0.01'; }
  }
  input.required = required;
  if (type === 'checkbox') input.checked = Boolean(value);
  else if (value !== null && value !== undefined && value !== '') input.value = value;
  wrapper.append(input); form.append(wrapper);
  return input;
}
function formAction(form, label, action) {
  form.append(node('button', label, { type: 'submit' }));
  form.addEventListener('submit', event => { event.preventDefault(); run(action); });
}
async function run(action) {
  if (busy) return;
  const version = epoch;
  busy = true; message();
  root.querySelectorAll('button').forEach(el => { el.disabled = true; });
  try { await action(); }
  catch (error) {
    // Never log errors/requests: invitations and auth credentials can be sensitive.
    if (version === epoch) message(error?.message || 'Request failed. Please try again.', true);
  } finally {
    busy = false;
    root.querySelectorAll('button').forEach(el => { el.disabled = false; });
  }
}
function go(route) {
  history.replaceState(null, '', location.pathname + location.search + `#${route}`);
  render();
}
function panel(title) {
  const section = node('section'); section.append(node('h1', title)); root.append(section);
  return section;
}
function removePrivateViews(keepAppearance = false) {
  stopRecordSync?.();
  stopRecordSync = undefined;
  document.querySelectorAll('dialog').forEach(el => el.remove());
  root.replaceChildren();
  if (!keepAppearance) {
    document.body.classList.remove('original-household', ...themes.map(([id]) => themeClass(id)));
    document.querySelector('#original-appearance').media = 'not all';
  }
}
async function refreshSession(next) {
  const version = ++epoch;
  session = next;
  loadLanguage(next?.user.id, 'en', localAccountLanguage ? next?.user.user_metadata?.[accountLanguageKey] : undefined);
  ready = false; service.clear(); removePrivateViews();
  root.setAttribute('aria-busy', 'true');
  if (!next) {
    ready = true; root.setAttribute('aria-busy', 'false'); message(); render(); return;
  }
  message('Checking household access…');
  try {
    await service.loadMembership(next.user.id);
    if (version !== epoch) return;
    ready = true; root.setAttribute('aria-busy', 'false'); message(); render();
  } catch (error) {
    if (version !== epoch) return;
    message('Unable to verify access. Check your connection and sign in again.', true);
    root.append(button('Retry', () => refreshSession(session)), button('Sign out', logout));
  }
}
async function logout() {
  // Remove data before waiting for the network; never clear application storage.
  const wasSession = session;
  await refreshSession(null);
  pendingToken = ''; recovery = false; activation = null; invitationEmail = ''; resumeActivation = false;
  history.replaceState(null, '', location.pathname + '#login');
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) {
    // Keep the UI locked if SDK logout fails. Do not claim the session was removed.
    session = wasSession; ready = false; removePrivateViews();
    message('Sign out failed. Retry to remove this browser’s session.', true);
    root.append(button('Retry sign out', logout));
  } else render();
}
function render() {
  if (!ready) return;
  document.title = t('Shared household · Family Command Center PRO');
  document.querySelector('body > header > span').textContent = t('Shared household');
  if (inviteOnly && !recovery && session && service.membership && (activation || pendingToken)) {
    activation = null;
    pendingToken = '';
    invitationEmail = '';
    resumeActivation = false;
    history.replaceState(null, '', location.pathname + location.search + '#dashboard');
  }
  if (activation) {
    removePrivateViews();
    renderActivation();
    return;
  }
  const requested = recovery ? 'reset' : location.hash.slice(1);
  const route = routeFor(requested, session, service.membership);
  removePrivateViews(route === 'household');
  if (session) {
    const bar = node('div', null, { class: 'toolbar' });
    bar.append(node('p', t('Signed in as') + ' ' + session.user.email), button('Sign out', () => run(logout), 'secondary'));
    root.append(bar);
  }
  if (inviteOnly && route === 'signup') renderAuth('login');
  else if (['login','signup','forgot','reset'].includes(route)) renderAuth(route);
  else if (route === 'onboarding') renderOnboarding();
  else renderHousehold();
}
async function activateInvitation(token, password) {
  const { data, error } = await client.functions.invoke('activate-household-invite', {
    body: { token, password, ...(localAccountLanguage && password !== undefined ? { language: currentLanguage() } : {}) }
  });
  if (error?.context?.status === 410) return { invalid: true };
  if (error) throw new Error('Unable to verify or activate the invitation. Please try again.');
  return data;
}

function languagePicker(parent, name, label) {
  const select = field(parent,name,label,[]);
  select.append(node('option','English',{value:'en',lang:'en'}),
    node('option','Ελληνικά',{value:'el',lang:'el'}));
  select.value = currentLanguage();
  return select;
}

function renderLanguagePicker(parent) {
  const select = languagePicker(parent,'language','Language');
  select.disabled = savingLanguage;
  select.addEventListener('change', async () => {
    const language = select.value;
    if (savingLanguage || !['en','el'].includes(language)) return;
    const userId = session?.user.id;
    const saveToAccount = localAccountLanguage && Boolean(userId) && !recovery && !activation;
    savingLanguage = saveToAccount;
    setLanguage(language, userId);
    message();
    render();
    if (!saveToAccount) {
      document.querySelector('select[name=language]')?.focus();
      return;
    }
    let saved = false;
    try {
      const {error} = await client.auth.updateUser({data:{[accountLanguageKey]:language}});
      saved = !error;
    } catch { /* The browser preference remains available on network failure. */ }
    finally {
      savingLanguage = false;
      const picker = document.querySelector('select[name=language]');
      if (picker) picker.disabled = false;
    }
    if (session?.user.id === userId && ready) {
      message(saved ? 'Language saved to your account.' : 'Could not save your language to your account.',!saved);
    }
  });
}

function resumeInvitation(token, email) {
  pendingToken = token;
  invitationEmail = email;
  resumeActivation = true;
  activation = null;
  go(session ? 'onboarding' : 'login');
  if (!session) message('Sign in with the password you set to finish joining the household.');
}

function renderActivation() {
  const section = panel('Set your password');
  renderLanguagePicker(section);
  if (activation.failed) {
    section.append(node('p','This invitation is invalid, expired or already used. Ask the household owner to send a new invitation.'));
    section.append(node('p','If you already set your password, sign in with it.'));
    section.append(button('Back to sign in', () => { activation = null; go('login'); }, 'secondary'));
    return;
  }
  if (!activation.email) {
    section.append(node('p','Verify the email invitation to continue.'));
    section.append(button('Verify invitation', () => run(async () => {
      const current = activation;
      const result = await activateInvitation(current.token);
      if (activation !== current) return;
      if (result.invalid) current.failed = true;
      else if (result.signIn) {
        resumeInvitation(current.token, result.email);
        return;
      } else current.email = result.email;
      render();
    })));
    return;
  }
  section.append(node('p', t('Invited email:')+' '+activation.email));
  const form = node('form'); section.append(form);
  const password = field(form,'password',`Password (at least ${minimumPasswordLength} characters)`,'password');
  const confirm = field(form,'confirm','Confirm password','password');
  for (const input of [password, confirm]) {
    input.minLength = minimumPasswordLength;
    input.autocomplete = 'new-password';
  }
  formAction(form,'Set password and join', async () => {
    if (Array.from(password.value).length < minimumPasswordLength) throw new Error(`Password must be at least ${minimumPasswordLength} characters.`);
    if (new TextEncoder().encode(password.value).length > 72) throw new Error('Use a password of at most 72 UTF-8 bytes.');
    if (password.value !== confirm.value) throw new Error('Passwords do not match.');
    const current = activation;
    const value = password.value;
    const result = await activateInvitation(current.token, value);
    if (activation !== current) return;
    if (result.invalid) {
      current.failed = true;
      render();
      return;
    }
    if (result.signIn) {
      resumeInvitation(current.token, result.email);
      return;
    }
    if (!result.activated) throw new Error('Activation could not finish.');
    activation = null;
    pendingToken = '';
    invitationEmail = result.email;
    history.replaceState(null, '', location.pathname + location.search + '#dashboard');
    const { error } = await client.auth.signInWithPassword({ email: result.email, password: value });
    if (error) {
      go('login');
      message('Your account is active. Sign in with the password you just set.');
    }
  });
}
function renderAuth(route) {
  const titles = { login:'Sign in', signup:'Create your account', forgot:'Reset your password', reset:'Choose a new password' };
  const section = panel(titles[route]);
  renderLanguagePicker(section);
  section.append(node('p', 'Each household member needs their own account. Use the email address your invitation was sent to.'));
  const form = node('form'); section.append(form);
  const email = route !== 'reset' ? field(form,'email','Email','email',true,invitationEmail) : null;
  if (email && route === 'login' && resumeActivation) email.readOnly = true;
  const isNewPassword = route === 'signup' || route === 'reset';
  const passwordLabel = isNewPassword ? `Password (at least ${minimumPasswordLength} characters)` : 'Password';
  const password = route === 'login' || isNewPassword ? field(form,'password',passwordLabel,'password') : null;
  if (password) password.autocomplete = isNewPassword ? 'new-password' : 'current-password';
  const name = route === 'signup' ? field(form,'name','Your display name','text',false) : null;
  const confirmation = isNewPassword ? field(form,'confirm','Confirm password','password') : null;
  if (isNewPassword) {
    password.minLength = minimumPasswordLength;
    confirmation.minLength = minimumPasswordLength;
    confirmation.autocomplete = 'new-password';
  }
  formAction(form,titles[route], async () => {
    if (isNewPassword && Array.from(password.value).length < minimumPasswordLength) {
      throw new Error(`Password must be at least ${minimumPasswordLength} characters.`);
    }
    if (confirmation && confirmation.value !== password.value) throw new Error('Passwords do not match.');
    const redirect = new URL(location.pathname === '/' ? '/shared' : location.pathname, location.origin).href;
    let result;
    if (route === 'login') result = await client.auth.signInWithPassword({ email:email.value.trim(), password:password.value });
    if (route === 'signup') result = await client.auth.signUp({ email:email.value.trim(), password:password.value,
      options:{ emailRedirectTo:redirect, data:{ display_name:name.value.trim() } } });
    if (route === 'forgot') result = await client.auth.resetPasswordForEmail(email.value.trim(), { redirectTo:`${redirect}?flow=recovery` });
    if (route === 'reset') result = await client.auth.updateUser({ password:password.value });
    if (result.error) throw result.error;
    form.reset();
    if (route === 'forgot') message('If this email can receive a reset link, an email will arrive shortly.');
    else if (route === 'signup' && !result.data.session) message('Check your email to confirm your account, then sign in. Keep your invitation link to open again after confirmation.');
    else if (route === 'reset') {
      recovery = false;
      history.replaceState(null, '', location.pathname + '#household');
      await refreshSession(session);
      message('Password updated.');
    }
  });
  if (route !== 'reset') {
    const nav = node('nav');
    nav.append(link('Sign in','login'));
    if (!inviteOnly) nav.append(link('Create account','signup'));
    else section.append(node('p',resumeActivation
      ? 'Sign in with the password you set to finish joining the household.'
      : pendingToken
      ? 'This is a household link for an existing account. New members need the activation link from a new invitation email.'
      : 'New member? Open the invitation email sent from your household.'));
    nav.append(link('Forgot password?','forgot')); section.append(nav);
  }
}
function renderOnboarding() {
  const section = panel('Set up your shared household');
  if (resumeActivation && pendingToken) {
    section.append(node('p','Finish joining with your original invitation.'));
    section.append(button('Finish joining household', () => run(async () => {
      const current = session;
      if (!current) return;
      try {
        await service.accept(pendingToken);
      } catch (error) {
        if (session?.user.id !== current.user.id) return;
        // A lost response can occur after the database has committed the join.
        await refreshSession(session);
        if (session?.user.id === current.user.id && ready && !service.membership) {
          message(error?.message || 'Request failed. Please try again.', true);
        }
        return;
      }
      if (session?.user.id !== current.user.id) return;
      pendingToken = '';
      invitationEmail = '';
      resumeActivation = false;
      history.replaceState(null, '', location.pathname + location.search + '#dashboard');
      await refreshSession(session);
    })));
    return;
  }
  section.append(node('p','Create a new, empty household or accept an invitation. Existing local data stays in the local workspace and is never uploaded automatically.'));
  const create = node('form'); create.append(node('h2','Create a household'));
  const name = field(create,'household','Household name'); name.maxLength = 80;
  const currency = field(create,'currency','Currency (three-letter code)','text',true,'EUR'); currency.pattern = '[A-Za-z]{3}';
  const date = field(create,'date','Date format',['eu','us','iso']);
  formAction(create,'Create empty household', async () => {
    await service.create(name.value,currency.value.toUpperCase(),date.value);
    pendingToken = ''; await refreshSession(session);
  });
  const join = node('form'); join.append(node('h2','Join with an invitation'));
  const token = field(join,'invitation','Invitation token','text',true,pendingToken);
  token.autocomplete = 'off'; token.spellcheck = false;
  join.append(node('small','Confirm your email first. Only the invited email can accept; expired, revoked or used tokens are rejected.'));
  formAction(join,'Accept invitation',async () => {
    await service.accept(token.value.trim()); pendingToken = ''; token.value = '';
    await refreshSession(session);
  });
  section.append(create,join);
}
const householdPages = {
  Dashboard: [],
  Calendar: ['Calendar'],
  Tasks: ['Tasks'],
  'Home Care': ['Cleaning','Home care','Service history','Inventory'],
  Finance: ['Transactions','Bills','Budgets','Savings goals','Reports'],
  Meals: ['Meals','Groceries'],
  Settings: []
};
const dashboardTables = ['household_events','household_tasks','household_bills','household_transactions',
  'household_budgets','household_meals','home_care_items','inventory_items'];

async function renderHousehold() {
  const version = epoch;
  const section = document.querySelector('#original-shell').content.firstElementChild.cloneNode(true);
  localizeMarkup(section);
  root.append(section);
  const isCurrent = () => version === epoch && section.isConnected;
  let household;
  try { household = await service.household(); }
  catch (error) { if (isCurrent()) message(error.message,true); return; }
  if (!isCurrent()) return;

  document.querySelector('#original-appearance').media = 'all';
  document.body.classList.add('original-household');
  const nav = section.querySelector('nav');
  nav.setAttribute('aria-label',t('Household navigation'));
  const page = Object.keys(householdPages).find(name => pageRoute(name) === location.hash.slice(1)) || 'Dashboard';
  Object.keys(householdPages).forEach((name,index) => {
    const entry = button(navIcons[index] + ' ' + t(name), () => { location.hash = pageRoute(name); });
    if (name === page) {
      entry.classList.add('active');
      entry.setAttribute('aria-current','page');
    }
    nav.append(entry);
  });
  const content = section.querySelector('.household-content');
  const toolbar = root.querySelector(':scope > .toolbar');
  toolbar?.remove();
  const updateAppearance = () => {
    if (!isCurrent()) return;
    applyAppearance();
    const now = new Date();
    const hour = now.getHours();
    const night = hour < 5 || hour >= 18;
    const greeting = hour >= 5 && hour < 12 ? 'Good morning' : night ? 'Good evening' : 'Good afternoon';
    const name = appearancePreference('fccUserName');
    section.querySelector('#timeGreeting').textContent = t(greeting) + (name ? ', ' + name : '') + ' ♥';
    section.querySelector('#timeSky').textContent = night ? '☾' : '';
    section.querySelector('#timeSky').classList.toggle('household-night',night);
    section.querySelector('#homeName').textContent = household.name;
    section.querySelector('#dashboardCurrency').textContent = household.currency;
    section.querySelector('#dashboardDate').textContent = displayDate(formatHouseholdDate(now,'iso'));
  };
  updateAppearance();
  const appearanceTimer = setInterval(updateAppearance,60000);
  stopRecordSync = () => clearInterval(appearanceTimer);

  if (page === 'Settings') {
    const settings = node('div',null,{class:'section',id:'settings'});
    settings.append(node('h2','Manage Household'),
      node('p',household.name + ' · ' + t(service.membership.role)),
      node('p',t('Currency:') + ' ' + household.currency),
      node('p','Date format: DD/MM/YYYY'));
    if (['owner','admin'].includes(service.membership.role)) {
      const form = node('form',null,{class:'form fcc-labeled-form'});
      const name = field(form,'family-name','Family / Home name','text',true,household.name);
      name.maxLength = 80;
      const currency = field(form,'currency','Currency','text',true,household.currency);
      currency.pattern = '[A-Za-z]{3}';
      formAction(form,'Save household settings',async () => {
        await service.updateHousehold(name.value.trim(),currency.value.toUpperCase(),household.date_format);
        if (!isCurrent()) return;
        render();
        message('Household settings saved.');
      });
      settings.append(form);
      renderInvitations(settings);
    }

    renderLanguagePicker(settings);
    settings.append(appearanceSettings(updateAppearance));
    if (toolbar) settings.append(toolbar);
    const local = node('a','Open local workspace',{href:'local.html'});
    settings.append(local,node('p','Local records stay on this device. They are never imported automatically.'));
    content.append(settings);
    return;
  }

  const records = node('div');
  const module = page === 'Dashboard' ? null : mountModule(page,content, {
    service, household, isCurrent, node, button, field, run, message,
    confirmDelete: (domain,row) => confirmDelete(domain,row,loadRecords)
  },loadRecords);
  if (!module) content.append(records);

  let renderedRows, pendingRead = false, requestVersion = 0;
  async function loadRecords() {
    const request = ++requestVersion;
    pendingRead = true;
    try {
      const tables = module?.tables || dashboardTables;
      const rows = Object.fromEntries(await Promise.all(
        tables.map(async table => [table,await service.read(domains.find(item => item.table === table))])
      ));
      if (!isCurrent() || request !== requestVersion) return;
      const snapshot = JSON.stringify(rows);
      if (snapshot === renderedRows) return;
      renderedRows = snapshot;
      if (module) module.render(rows);
      else {
        records.replaceChildren();
        renderDashboard(records,rows,household);
      }
    } catch {
      if (!isCurrent() || request !== requestVersion) return;
      renderedRows = undefined;
      if (module) module.showError();
      else records.replaceChildren(node('p','Unable to load shared records. Retrying automatically…'));
    } finally { if (request === requestVersion) pendingRead = false; }
  }
  if (!module) records.append(node('p','Loading shared records…'));
  const sync = () => {
    if (!document.hidden && !busy && !pendingRead) loadRecords();
  };
  const timer = setInterval(sync,recordSyncInterval);
  document.addEventListener('visibilitychange',sync);
  stopRecordSync = () => {
    clearInterval(timer);
    clearInterval(appearanceTimer);
    document.removeEventListener('visibilitychange',sync);
  };
  await loadRecords();
}

function pageRoute(name) { return name.toLowerCase().replaceAll(' ','-'); }

function formatHouseholdDate(date, format) {
  const parts = [date.getFullYear(),date.getMonth() + 1,date.getDate()].map(value => String(value).padStart(2,'0'));
  if (format === 'iso') return parts.join('-');
  if (format === 'us') return [parts[1],parts[2],parts[0]].join('/');
  return parts.reverse().join('/');
}

function renderDashboard(parent, rows, household) {
  const money = new Intl.NumberFormat(locale(),{style:'currency',currency:household.currency});
  const now = new Date();
  const today = formatHouseholdDate(now,'iso');
  const end = new Date(now);
  end.setDate(now.getDate() + 7);
  const weekEnd = formatHouseholdDate(end,'iso');
  const openTasks = rows.household_tasks.filter(item => !item.is_done);
  const unpaid = rows.household_bills.filter(item => !item.is_paid);
  const total = (list,key) => list.reduce((sum,item) => sum + Number(item[key] || 0),0);
  const monthly = rows.household_transactions.filter(item => item.transaction_date >= today.slice(0,7) + '-01' && item.transaction_date <= today);
  const net = list => total(list.filter(item => item.transaction_type === 'Income'),'amount') -
    total(list.filter(item => item.transaction_type === 'Expense'),'amount');
  const income = total(monthly.filter(item => item.transaction_type === 'Income'),'amount');
  const dashboard = document.querySelector('#original-dashboard').content.firstElementChild.cloneNode(true);
  localizeMarkup(dashboard);
  for (const [id,value] of [
    ['taskCount',openTasks.length],['billTotal',money.format(total(unpaid,'amount'))],
    ['balance',money.format(net(rows.household_transactions))],['savingRate',income ? (100 * net(monthly) / income).toFixed(1) + '%' : '0.0%']
  ]) dashboard.querySelector('#' + id).textContent = value;
  parent.append(dashboard);
  const dates = (list,key) => list.filter(item => item[key] && item[key] <= weekEnd)
    .sort((a,b) => a[key].localeCompare(b[key]));
  const spent = new Map();
  for (const row of monthly.filter(item => item.transaction_type === 'Expense')) {
    spent.set(row.category,(spent.get(row.category) || 0) + Number(row.amount));
  }
  for (const [heading,lines] of [
    ['week',dates(rows.household_events.filter(item => item.event_date >= today),'event_date')
      .map(item => displayDate(item.event_date) + ' · ' + item.title)],
    ['reminders',[
      ...dates(openTasks,'due_date').map(item => item.title),
      ...dates(unpaid,'due_date').map(item => item.name),
      ...dates(rows.home_care_items.filter(item => item.status !== 'Done'),'due_date').map(item => item.title),
      ...dates(rows.inventory_items.filter(item => item.warranty_until >= today),'warranty_until').map(item => item.name)
    ]],
    ['budget',rows.household_budgets.map(item => item.category + ' · ' +
      money.format(spent.get(item.category) || 0) + ' / ' + money.format(item.amount))],
    ['mealPreview',rows.household_meals.filter(item => item.day_of_week === ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][now.getDay()])
      .map(item => t(item.meal_type) + ' · ' + item.meal_name)]
  ]) {
    const card = dashboard.querySelector('#' + heading);
    for (const line of lines.slice(0,8)) card.append(node('p',line,{class:'row'},false));
    if (!lines.length) card.append(node('p','Nothing scheduled.',{class:'note'}));
  }
}

function autoTheme(date = new Date()) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 2 && day >= 7 && day <= 16) return 'valentine';
  if ((month === 3 && day >= 20) || month === 4) return 'easter';
  if (month === 10 && day >= 20) return 'halloween';
  if (month === 12) return 'christmas';
  if ([3,4,5].includes(month)) return 'spring';
  if ([6,7,8].includes(month)) return 'summer';
  if ([9,10,11].includes(month)) return 'autumn';
  return 'winter';
}

function themeClass(id) {
  return (['spring','summer','autumn','winter'].includes(id) ? 'season-' : 'special-') + id;
}
function applyAppearance() {
  const chosen = appearancePreference('fccSeasonTheme');
  const active = appearancePreference('fccThemeMode') === 'manual' && themes.some(([id]) => id === chosen) ? chosen : autoTheme();
  for (const [id] of themes) document.body.classList.toggle(themeClass(id),id === active);
  return active;
}
function appearanceSettings(update) {
  const settings = node('div');
  settings.append(node('h3','🎨 Theme'));
  const name = field(settings,'display-name','Your name','text',false,appearancePreference('fccUserName'));
  name.maxLength = 80;
  name.addEventListener('change',() => { setAppearancePreference('fccUserName',name.value.trim()); update(); });
  const mode = field(settings,'theme-mode','Theme mode',[]);
  mode.append(node('option','✨ Automatic — Follow the season',{value:'auto'}),
    node('option','🎨 Manual selection',{value:'manual'}));
  const gallery = node('div',null,{class:'theme-gallery'});
  const renderChoices = () => {
    mode.value = appearancePreference('fccThemeMode') === 'manual' ? 'manual' : 'auto';
    const active = applyAppearance();
    gallery.replaceChildren(...themes.map(([id,icon,label]) => {
      const choice = button(label,() => {
        setAppearancePreference('fccThemeMode','manual');
        setAppearancePreference('fccSeasonTheme',id);
        update();
        renderChoices();
      },'theme-choice' + (id === active ? ' active' : ''));
      choice.dataset.theme = id;
      choice.setAttribute('aria-pressed',String(id === active));
      choice.prepend(node('span',icon));
      return choice;
    }));
  };
  mode.addEventListener('change',() => {
    if (mode.value === 'manual' && !appearancePreference('fccSeasonTheme')) setAppearancePreference('fccSeasonTheme',autoTheme());
    setAppearancePreference('fccThemeMode',mode.value);
    update();
    renderChoices();
  });
  settings.append(gallery);
  renderChoices();
  return settings;
}

function modal(title) {
  const dialog = node('dialog',null,{'aria-label':title});
  dialog.append(node('h2',title)); document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove());
  return dialog;
}
function confirmDelete(domain,row,refresh) {
  const dialog = modal('Delete this shared record?');
  dialog.append(node('p','This removes the record for every household member. Local data is unaffected. Deleting a home care item also removes its shared service history.'));
  dialog.append(button('Delete',()=>run(async()=>{
    const version = epoch; await service.remove(domain,row);
    if (version !== epoch) return;
    dialog.close(); await refresh(); message('Shared record deleted.');
  }),'danger'),button('Cancel',()=>dialog.close(),'secondary')); dialog.showModal();
}
function renderInvitations(parent) {
  const section = node('div',null,{class:'household-invitations'}); section.append(node('h3','Invite Member'));
  const form = node('form'), output = node('output'); output.hidden = true;
  const email = field(form,'invite-email','Their email','email');
  const role = field(form,'role','Role',['member','admin']);
  const inviteLanguage = inviteOnly && service.membership.role === 'owner'
    ? languagePicker(form,'invite-language','Invitation email language') : null;
  formAction(form,inviteOnly && service.membership.role === 'owner' ? 'Send invitation email' : 'Create invitation',async()=>{
    const version = epoch;
    if (inviteOnly && service.membership.role === 'owner') {
      const { error } = await client.functions.invoke('send-household-invite', {
        body: { email: email.value.trim(), role: role.value, language: inviteLanguage.value }
      });
      if (error) {
        const details = await error.context?.json?.().catch(() => null);
        throw new Error(details?.error || 'Could not send the invitation email. Check pending invitations before retrying.');
      }
      if (version === epoch) message('Invitation email sent.');
      return;
    }
    const data = await service.invite(email.value,role.value);
    if (version !== epoch || !output.isConnected) return;
    const invitation = data[0];
    const url = new URL(location.pathname,location.origin); url.hash = `invite=${invitation.invitation_token}`;
    output.hidden = false;
    output.replaceChildren(node('p','Copy this link and send it privately to the invited person. No email is sent automatically. The token is only displayed now.'),node('p',url.href),node('small',t('Expires:') + ' ' + displayTimestamp(invitation.expires_at)),button('Hide invitation link',()=>{output.replaceChildren();output.hidden=true;},'secondary'));
    output.append(button('Copy invitation link',async () => {
      try { await navigator.clipboard.writeText(url.href); message('Invitation link copied.'); }
      catch { message('Select and copy the displayed invitation link.',true); }
    }));
    message('Invitation created.');
  });
  const list = node('div');
  section.append(form,output,button('List invitations',()=>run(async()=>{
    const version = epoch; const invitations = await service.invitations();
    if (version !== epoch || !list.isConnected) return;
    list.replaceChildren();
    invitations.forEach(invite=>{
      const row = node('p',`${invite.invited_email} · ${t(invite.role)} · ${t(invite.status)} · ${t('expires')} ${displayTimestamp(invite.expires_at)}`);
      if (invite.status === 'pending') row.append(button('Revoke',()=>run(async()=>{
        const version = epoch; await service.revoke(invite.invitation_id);
        if (version !== epoch) return;
        output.replaceChildren(); output.hidden = true; list.replaceChildren(); message('Invitation revoked.');
      }),'secondary'));
      list.append(row);
    });
    if (!invitations.length) list.append(node('p','No invitations.'));
  }),'secondary'),list); parent.append(section);
}

if (!config?.url || !config?.key || !window.supabase?.createClient) {
  root.setAttribute('aria-busy','false');
  message('Shared household sign-in is not configured or the authentication library could not load. Build with the public Supabase environment variables and check your connection. Your local workspace is still available.',true);
} else {
  client = window.supabase.createClient(config.url,config.key,{
    auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, storageKey:'fcc-supabase-auth-v1' }
  });
  service = new HouseholdService(client);
  // Do not call asynchronous Supabase APIs while its auth callback holds a lock.
  client.auth.onAuthStateChange((event,next)=>{
    if (localAccountLanguage && event === 'USER_UPDATED' && savingLanguage && next && session?.user.id === next.user.id) {
      session = next;
      return;
    }
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    // Clear protected views synchronously, including on another tab's sign-out.
    ++epoch; service.clear(); ready = false; removePrivateViews();
    setTimeout(()=>refreshSession(next),0);
  });
  const restoreSession = async () => {
    const version = ++epoch;
    ready = false;
    const { data, error } = await client.auth.getSession();
    if (version !== epoch) return;
    if (error) { message('Unable to restore session. Reload to retry.',true); return; }
    await refreshSession(data.session);
  };
  restoreSession();
  window.addEventListener('hashchange',()=>{
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (inviteOnly && (fragment.has('activate') || fragment.has('fcc_activation'))) {
      location.reload();
      return;
    }
    if (fragment.has('invite')) pendingToken = takeInvitation(location,history);
    render();
  });
  window.addEventListener('pagehide',()=>{service.clear();removePrivateViews();});
  window.addEventListener('pageshow',event=>{if(event.persisted) restoreSession();});
}
