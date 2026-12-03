import { HouseholdService, takeInvitation, routeFor } from './service.mjs';
import { domains } from './domains.mjs';
import { appearancePreference, setAppearancePreference } from './appearance.mjs';

const navIcons = ['⌂','▣','✓','⌂','€','🍴','⚙'];
const themes = [
  ['spring','🌸','Spring'],['summer','☀️','Summer'],['autumn','🍂','Autumn'],['winter','❄️','Winter'],
  ['valentine','💘','Valentine’s'],['easter','🐣','Easter'],['halloween','🎃','Halloween'],['christmas','🎄','Christmas']
];

const root = document.querySelector('#app');
const status = document.querySelector('#status');
const config = window.FCC_AUTH_CONFIG;
let session = null, service, client, epoch = 0, pendingToken = takeInvitation(location, history);
let selectedDomain = domains[0], showReports = false, reportPeriod = 'Month', recovery = new URLSearchParams(location.search).get('flow') === 'recovery';
let ready = false, busy = false, stopRecordSync;
const recordSyncInterval = 5000;

function node(tag, text, attrs = {}) {
  const el = document.createElement(tag);
  if (text !== null) el.textContent = text;
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}
function message(text = '', error = false) {
  status.textContent = text;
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
    if (type === 'password') { input.minLength = 8; input.autocomplete = 'new-password'; }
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
  session = next; ready = false; service.clear(); removePrivateViews();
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
  pendingToken = ''; recovery = false;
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
  const requested = recovery ? 'reset' : location.hash.slice(1);
  const route = routeFor(requested, session, service.membership);
  removePrivateViews(route === 'household');
  if (session) {
    const bar = node('div', null, { class: 'toolbar' });
    bar.append(node('p', `Signed in as ${session.user.email}`), button('Sign out', () => run(logout), 'secondary'));
    root.append(bar);
  }
  if (['login','signup','forgot','reset'].includes(route)) renderAuth(route);
  else if (route === 'onboarding') renderOnboarding();
  else renderHousehold();
}
function renderAuth(route) {
  const titles = { login:'Sign in', signup:'Create your account', forgot:'Reset your password', reset:'Choose a new password' };
  const section = panel(titles[route]);
  section.append(node('p', 'Each household member needs their own account. Use the email address your invitation was sent to.'));
  const form = node('form'); section.append(form);
  const email = route !== 'reset' ? field(form,'email','Email','email') : null;
  const password = ['login','signup','reset'].includes(route) ? field(form,'password','Password (at least 8 characters)','password') : null;
  if (route === 'login') password.autocomplete = 'current-password';
  const name = route === 'signup' ? field(form,'name','Your display name','text',false) : null;
  const confirmation = ['signup','reset'].includes(route) ? field(form,'confirm','Confirm password','password') : null;
  formAction(form,titles[route], async () => {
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
    nav.append(link('Sign in','login'),link('Create account','signup'),link('Forgot password?','forgot')); section.append(nav);
  }
}
function renderOnboarding() {
  const section = panel('Set up your shared household');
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
  root.append(section);
  const isCurrent = () => version === epoch && section.isConnected;
  let household;
  try { household = await service.household(); }
  catch (error) { if (isCurrent()) message(error.message,true); return; }
  if (!isCurrent()) return;

  document.querySelector('#original-appearance').media = 'all';
  document.body.classList.add('original-household');
  const nav = section.querySelector('nav');
  nav.setAttribute('aria-label','Household navigation');
  const page = Object.keys(householdPages).find(name => pageRoute(name) === location.hash.slice(1)) || 'Dashboard';
  Object.keys(householdPages).forEach((name,index) => {
    const entry = button(navIcons[index] + ' ' + name, () => { location.hash = pageRoute(name); });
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
    section.querySelector('#timeGreeting').textContent = greeting + (name ? ', ' + name : '') + ' ♥';
    section.querySelector('#timeSky').textContent = night ? '☾' : '';
    section.querySelector('#timeSky').classList.toggle('household-night',night);
    section.querySelector('#homeName').textContent = household.name;
    section.querySelector('#dashboardCurrency').textContent = household.currency;
    section.querySelector('#dashboardDate').textContent = formatHouseholdDate(now,household.date_format);
  };
  updateAppearance();
  const appearanceTimer = setInterval(updateAppearance,60000);
  stopRecordSync = () => clearInterval(appearanceTimer);

  if (page === 'Settings') {
    const settings = node('div',null,{class:'section',id:'settings'});
    settings.append(node('h2','Manage Household'),
      node('p',household.name + ' · ' + service.membership.role),
      node('p','Currency: ' + household.currency),
      node('p','Date format: ' + formatHouseholdDate(new Date(),household.date_format)));
    if (['owner','admin'].includes(service.membership.role)) renderInvitations(settings);
    settings.append(appearanceSettings(updateAppearance));
    if (toolbar) settings.append(toolbar);
    const local = node('a','Open local workspace',{href:'local.html'});
    settings.append(local,node('p','Local records stay on this device. They are never imported automatically.'));
    content.append(settings);
    return;
  }

  const records = node('div');
  let domain;
  if (page !== 'Dashboard') {
    const group = householdPages[page];
    const reporting = page === 'Finance' && showReports;
    domain = group.filter(label => label !== 'Reports').map(label => domains.find(item => item.label === label))
      .find(item => item.table === selectedDomain.table) || domains.find(item => item.label === group[0]);
    selectedDomain = domain;
    const panel = node('div',null,{class:'section'});
    panel.append(node('h2',page));
    const selector = node('select',null,{'aria-label':'Shared collection'});
    group.forEach(label => {
      const item = domains.find(candidate => candidate.label === label);
      selector.append(node('option',label,{value:item?.table || 'reports'}));
    });
    selector.value = reporting ? 'reports' : domain.table;
    selector.addEventListener('change',() => {
      showReports = selector.value === 'reports';
      if (!showReports) selectedDomain = domains.find(item => item.table === selector.value);
      render();
    });
    const toolbar = node('div',null,{class:'toolbar'});
    toolbar.append(selector);
    if (reporting) {
      const periodForm = node('div');
      const period = field(periodForm,'report-period','Report period',['Month','Year'],true,reportPeriod);
      period.addEventListener('change',() => { reportPeriod = period.value; render(); });
      toolbar.append(periodForm);
    } else toolbar.append(button('Add record',()=>openEditor(domain)));
    panel.append(toolbar,records);
    content.append(panel);
  } else content.append(records);

  let renderedRows, pendingRead = false;
  async function loadRecords() {
    pendingRead = true;
    try {
      const reporting = page === 'Finance' && showReports;
      const rows = reporting ? await service.read(domains.find(item => item.table === 'household_transactions')) :
        domain ? await service.read(domain) : Object.fromEntries(await Promise.all(
        dashboardTables.map(async table => [table,await service.read(domains.find(item => item.table === table))])
      ));
      if (!isCurrent()) return;
      const snapshot = JSON.stringify(rows);
      if (snapshot === renderedRows) return;
      renderedRows = snapshot;
      records.replaceChildren();
      if (reporting) { renderFinanceReport(records,rows,household); return; }
      if (!domain) { renderDashboard(records,rows,household); return; }
      if (!rows.length) records.append(node('p','No shared records yet.'));
      rows.forEach(row => {
        const card = node('article',null,{class:'record'});
        card.append(node('pre',domain.fields.map(([key,label])=>`${label}: ${row[key] ?? '—'}`).join('\n')));
        card.append(button('Edit',()=>openEditor(domain,row)),button('Delete',()=>confirmDelete(domain,row),'danger'));
        records.append(card);
      });
    } catch {
      if (!isCurrent()) return;
      renderedRows = undefined;
      records.replaceChildren(node('p','Unable to load shared records. Retrying automatically…'));
    } finally { pendingRead = false; }
  }
  records.append(node('p','Loading shared records…'));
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

function renderFinanceReport(parent, rows, household) {
  const today = formatHouseholdDate(new Date(),'iso');
  const prefix = today.slice(0,reportPeriod === 'Month' ? 7 : 4);
  const transactions = rows.filter(row => row.transaction_date?.startsWith(prefix));
  const totals = { Income: 0, Expense: 0 };
  for (const row of transactions) {
    if (Object.hasOwn(totals,row.transaction_type)) totals[row.transaction_type] += Number(row.amount);
  }
  const money = new Intl.NumberFormat(undefined,{style:'currency',currency:household.currency});
  parent.append(node('h3',prefix),node('p','Income: ' + money.format(totals.Income)),
    node('p','Expenses: ' + money.format(totals.Expense)),
    node('p','Balance: ' + money.format(totals.Income - totals.Expense)),
    node('p','Transactions: ' + transactions.length));
  parent.append(button('Print report',()=>window.print(),'secondary'));
}

function renderDashboard(parent, rows, household) {
  const money = new Intl.NumberFormat(undefined,{style:'currency',currency:household.currency});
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
      .map(item => item.event_date + ' · ' + item.title)],
    ['reminders',[
      ...dates(openTasks,'due_date').map(item => item.title),
      ...dates(unpaid,'due_date').map(item => item.name),
      ...dates(rows.home_care_items.filter(item => item.status !== 'Done'),'due_date').map(item => item.title),
      ...dates(rows.inventory_items.filter(item => item.warranty_until >= today),'warranty_until').map(item => item.name)
    ]],
    ['budget',rows.household_budgets.map(item => item.category + ' · ' +
      money.format(spent.get(item.category) || 0) + ' / ' + money.format(item.amount))],
    ['mealPreview',rows.household_meals.filter(item => item.day_of_week === ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][now.getDay()])
      .map(item => item.meal_type + ' · ' + item.meal_name)]
  ]) {
    const card = dashboard.querySelector('#' + heading);
    for (const line of lines.slice(0,8)) card.append(node('p',line,{class:'row'}));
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
function openEditor(domain, original = null) {
  const dialog = modal(`${original ? 'Edit' : 'Add'} ${domain.label}`);
  const form = node('form'); dialog.append(form);
  const inputs = domain.fields.map(([key,label,type,required]) => {
    let value = original?.[key] ?? (type === 'number' ? 0 : '');
    if (type === 'datetime-local' && value) value = new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16);
    const isHomeCareItem = key === 'home_care_item_id';
    const input = field(form,key,isHomeCareItem ? 'Home care item' : label,isHomeCareItem ? [] : type,required,value);
    if (isHomeCareItem) {
      input.append(node('option','Loading home care items…',{value:''}));
      input.disabled = true;
    }
    if (original && (key === domain.key || key === 'home_care_item_id')) input.disabled = true;
    return [key,type,input];
  });
  formAction(form,'Save shared record',async () => {
    const version = epoch;
    const values = Object.fromEntries(inputs.map(([key,type,input]) => [key,
      type === 'checkbox' ? input.checked : type === 'number' ? Number(input.value) :
      type === 'datetime-local' ? (input.value ? new Date(input.value).toISOString() : null) :
      ['date','time'].includes(type) ? input.value || null : input.value.trim()]));
    await service.write(domain,values,original);
    if (version !== epoch) return;
    dialog.close(); render(); message('Shared record saved.');
  });
  form.append(button('Cancel',()=>dialog.close(),'secondary')); dialog.showModal();
  const homeCareItem = inputs.find(([key]) => key === 'home_care_item_id')?.[2];
  if (homeCareItem) loadHomeCareChoices(dialog, form, homeCareItem, original);
}

async function loadHomeCareChoices(dialog, form, select, original) {
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  const version = epoch;
  try {
    const items = await service.homeCareChoices();
    if (version !== epoch || !dialog.isConnected) return;
    select.replaceChildren(node('option',items.length ? 'Select a home care item' : 'Add a Home care item first',{value:''}));
    for (const item of items) {
      const details = [item.title,item.provider,item.due_date].filter(Boolean).join(' · ');
      select.append(node('option',details,{value:item.id}));
    }
    const originalId = original?.home_care_item_id;
    if (originalId) select.value = originalId;
    select.disabled = Boolean(original) || !items.length;
    submit.disabled = original ? select.value !== originalId : !items.length;
  } catch {
    if (version === epoch && dialog.isConnected) {
      select.options[0].textContent = 'Could not load home care items. Reopen this form to retry.';
    }
  }
}
function confirmDelete(domain,row) {
  const dialog = modal('Delete this shared record?');
  dialog.append(node('p','This removes the record for every household member. Local data is unaffected. Deleting a home care item also removes its shared service history.'));
  dialog.append(button('Delete',()=>run(async()=>{
    const version = epoch; await service.remove(domain,row);
    if (version !== epoch) return;
    dialog.close(); render(); message('Shared record deleted.');
  }),'danger'),button('Cancel',()=>dialog.close(),'secondary')); dialog.showModal();
}
function renderInvitations(parent) {
  const section = node('div',null,{class:'household-invitations'}); section.append(node('h3','Invite Member'));
  const form = node('form'), output = node('output'); output.hidden = true;
  const email = field(form,'invite-email','Their email','email');
  const role = field(form,'role','Role',['member','admin']);
  formAction(form,'Create invitation',async()=>{
    const version = epoch;
    const data = await service.invite(email.value,role.value);
    if (version !== epoch || !output.isConnected) return;
    const invitation = data[0];
    const url = new URL(location.pathname,location.origin); url.hash = `invite=${invitation.invitation_token}`;
    output.hidden = false;
    output.replaceChildren(node('p','Copy this link and send it privately to the invited person. No email is sent automatically. The token is only displayed now.'),node('p',url.href),node('small',`Expires: ${new Date(invitation.expires_at).toLocaleString()}`),button('Hide invitation link',()=>{output.replaceChildren();output.hidden=true;},'secondary'));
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
      const row = node('p',`${invite.invited_email} · ${invite.role} · ${invite.status} · expires ${new Date(invite.expires_at).toLocaleString()}`);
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
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    // Clear protected views synchronously, including on another tab's sign-out.
    ++epoch; service.clear(); ready = false; removePrivateViews();
    setTimeout(()=>refreshSession(next),0);
  });
  const initialEpoch = epoch;
  client.auth.getSession().then(({data,error})=>{
    if (initialEpoch !== epoch) return;
    if (error) { message('Unable to restore session. Reload to retry.',true); return; }
    refreshSession(data.session);
  });
  window.addEventListener('hashchange',()=>{
    if (new URLSearchParams(location.hash.slice(1)).has('invite')) pendingToken = takeInvitation(location,history);
    render();
  });
  window.addEventListener('pagehide',()=>{service.clear();removePrivateViews();});
  window.addEventListener('pageshow',event=>{if(event.persisted) refreshSession(session);});
}
