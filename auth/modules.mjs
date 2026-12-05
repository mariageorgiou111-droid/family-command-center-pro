import { locale, localizeMarkup, t } from './language.mjs';
import { domains } from './domains.mjs';

const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const mealTypes = ['Breakfast','Lunch','Dinner','Snack'];
const sections = {
  Calendar: ['calendar','events'],
  Tasks: ['tasks','tasks'],
  'Home Care': ['home','cleaning','care','inventory','history'],
  Finance: ['finance','transactions','bills','budgets','savings'],
  Meals: ['meals','meals','groceries']
};
const specs = {
  events: ['household_events','calendarRows',null,{title:'eventTitle',event_date:'eventDate',event_time:'eventTime',notes:'eventNotes'}],
  tasks: ['household_tasks','taskList',null,{title:'newTask',due_date:'taskDue',priority:'taskPriority',category:'taskCategory',notes:'taskNotes'}],
  cleaning: ['cleaning_tasks','cleanRows','cleanBtn',{title:'cleanTitle',frequency:'cleanFreq',schedule:'cleanDay',assigned_to_text:'cleanPerson',notes:'cleanNotes'}],
  care: ['home_care_items','careRows','careAddBtn',{title:'careTitle',last_serviced_on:'careLast',status:'careStatus',frequency:'careFreq',due_date:'careDue',provider:'careProvider',cost:'careCost',notes:'careNotes'}],
  inventory: ['inventory_items','invRows','invBtn',{name:'invName',purchase_date:'invPurchase',warranty_until:'invWarranty',model_serial:'invModel',notes:'invNotes'}],
  history: ['home_care_history','historyRows','historyAdd',{home_care_item_id:'historyParent',service_date:'historyDate',cost:'historyCost',provider:'historyProvider',notes:'historyNotes'}],
  transactions: ['household_transactions','txRows','txAddBtn',{description:'txDesc',amount:'txAmount',transaction_type:'txType',category:'txCategory'}],
  bills: ['household_bills','billRows','billAddBtn',{name:'billName',amount:'billAmount',due_date:'billDue'}],
  budgets: ['household_budgets','budgetRows',null,{category:'budgetCat',amount:'budgetAmount'}],
  savings: ['savings_goals','goalRows','goalAddBtn',{name:'goalName',target_amount:'goalTarget',saved_amount:'goalSaved',deadline:'goalDeadline'}],
  meals: ['household_meals','mealRows','mealSaveBtn',{day_of_week:'mealDay',meal_type:'mealType',meal_name:'mealName',notes:'mealNotes'}],
  groceries: ['grocery_items','groceryRows','grocerySaveBtn',{item_name:'groceryItem',quantity:'groceryQty',category:'groceryCat'}]
};
const completion = {
  tasks:['is_done','completed_at','Done','Reopen'],
  cleaning:['is_done','last_completed_on','Done','Reopen'],
  bills:['is_paid','paid_at','Mark paid','Mark unpaid'],
  groceries:['is_bought',null,'Bought','Undo']
};
const dayString = d => [d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');

export function displayDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export function displayTimestamp(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const time = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
  return displayDate(dayString(date)) + ' ' + time;
}

export function mountModule(page, target, context, reload) {
  const {service,household,isCurrent,node,button,field,run,message,confirmDelete} = context;
  const [id,...keys] = sections[page];
  const template = document.querySelector('#original-modules');
  const section = template.content.querySelector('#'+id).cloneNode(true);
  localizeMarkup(section);
  section.classList.add('active');
  target.append(section);
  const el = id => section.querySelector('#'+id);
  const money = new Intl.NumberFormat(locale(),{style:'currency',currency:household.currency});
  const now = new Date();
  const today = dayString(now);
  let rows = {};
  const painters = [];
  const localMessage = node('p','Loading shared records…',{role:'status',class:'note'});
  section.prepend(localMessage);

  if (page === 'Home Care') {
    const history = node('div',null,{class:'section'});
    const form = node('div',null,{class:'form fcc-labeled-form'});
    for (const [id,label,type] of [
      ['historyParent','Maintenance item',[]],['historyDate','Service date','date'],
      ['historyCost','Cost','number'],['historyProvider','Provider','text'],['historyNotes','Notes','text']
    ]) field(form,id,label,type,false).id=id;
    form.append(node('button','Add service entry',{id:'historyAdd',class:'action'}));
    history.append(node('h2','Service History'),form,node('div',null,{id:'historyRows'}));
    section.append(history);
  }
  if (page === 'Tasks') {
    const taskForm = el('newTask').closest('.form');
    const category = field(taskForm,'task-category','Category (optional)','text',false);
    category.id='taskCategory';
    category.maxLength=80;
    category.setAttribute('list','taskCategoryChoices');
    taskForm.querySelector('button').before(category.closest('label'));
    taskForm.append(node('datalist',null,{id:'taskCategoryChoices'}));
    const filter = field(section,'task-filter','Priority',['All priorities','High','Normal','Low']);
    filter.closest('label').classList.add('shared-task-filter');
    filter.id='taskFilter';
    el('taskList').before(filter.closest('label'));
    filter.addEventListener('change',()=>paint());
    const categoryFilter = field(section,'task-category-filter','Filter by category',[]);
    categoryFilter.id='taskCategoryFilter';
    categoryFilter.closest('label').classList.add('shared-task-filter');
    el('taskList').before(categoryFilter.closest('label'));
    categoryFilter.addEventListener('change',()=>paint());
  }
  if (page === 'Calendar') {
    const month = field(section,'calendar-month','Calendar month','month',true,today.slice(0,7));
    month.closest('label').classList.add('shared-calendar-filter');
    month.id='calendarMonth';
    el('calendarRows').before(month.closest('label'));
    month.addEventListener('change',()=>paint());
    el('eventDate').value=today;
  }
  if (page === 'Finance') setupFinance();

  for (const key of keys) bindCollection(key);
  section.querySelectorAll('input[type=date], input[type=month], input[type=time]').forEach(input=>{input.lang='en-GB';});

  function bindCollection(key) {
    const [table,listId,buttonId,mapping] = specs[key];
    const domain = domains.find(item=>item.table===table);
    const list = el(listId);
    const form = el(Object.values(mapping)[0]).closest('.form');
    const save = buttonId ? el(buttonId) : form.querySelector('button');
    const initialLabel = save.textContent;
    let editing = null;
    const inputs = Object.entries(mapping).map(([field,id])=>[field,el(id)]);
    if (key==='history') el('historyDate').value=today;
    const defaults = inputs.map(([,input])=>input.value);
    const cancel = button('Cancel',reset,'ghost');
    cancel.hidden=true;
    form.append(cancel);
    const dateReadouts = new Map();
    inputs.forEach(([key,input])=>{
      const descriptor=domain.fields.find(([column])=>column===key);
      if (!input.closest('label') && !input.getAttribute('aria-label')) input.setAttribute('aria-label',t(descriptor[1]));
      input.required=descriptor[3];
      if (input.type==='date') {
        const readout=node('small',null);
        const update=()=>{readout.textContent=input.value ? displayDate(input.value) : 'DD/MM/YYYY';};
        input.after(readout);
        input.addEventListener('input',update);
        input.addEventListener('change',update);
        dateReadouts.set(input,update);
        update();
      }
    });

    function reset() {
      editing=null;
      inputs.forEach(([key,input],index)=>{input.disabled=false; input.value=defaults[index]; dateReadouts.get(input)?.();});
      if (key==='cleaning') scheduleOptions();
      save.textContent=initialLabel;
      cancel.hidden=true;
    }

    function scheduleOptions(selected='') {
      const frequency=el('cleanFreq').value;
      const choices=frequency==='Daily' ? ['Every day'] : frequency==='Monthly' ?
        Array.from({length:31},(_,i)=>String(i+1)) :
        ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
      const select=el('cleanDay');
      select.replaceChildren(...choices.map(value=>node('option',frequency==='Monthly' ? t('Day of each month')+' '+value : value,{value})));
      if (choices.includes(selected)) select.value=selected;
    }

    if (key==='cleaning') {
      scheduleOptions();
      el('cleanFreq').addEventListener('change',()=>scheduleOptions());
    }

    async function saveRecord() {
      const values = {};
      for (const [column,input] of inputs) {
        if (!input.reportValidity() || (input.required && !input.value.trim())) {
          throw new Error('Complete the required fields.');
        }
        values[column] = input.type==='number' ? Number(input.value) :
          ['date','time'].includes(input.type) || (key==='tasks' && column==='category') ? input.value.trim() || null : input.value.trim();
      }
      const existing = rows[table] || [];
      let original = editing;
      if (key==='transactions') {
        const month=el('financeMonth').value || today.slice(0,7);
        values.transaction_date=original?.transaction_date || (month===today.slice(0,7) ? today : month+'-01');
        if (values.amount<=0) throw new Error('Enter an amount greater than zero.');
      }
      if (key==='savings' && values.target_amount<=0) throw new Error('Enter a target greater than zero.');
      if (key==='meals' && !original) original=existing.find(row=> row.day_of_week===values.day_of_week && row.meal_type===values.meal_type);
      if (key==='budgets' && !original) original=existing.find(row=>row.category===values.category);
      const payload = Object.fromEntries(domain.fields.map(([column,,type])=>[
        column, Object.hasOwn(values,column) ? values[column] : original?.[column] ?? (type==='checkbox' ? false : ['date','time','datetime-local'].includes(type) ? null : type==='number' ? 0 : '')
      ]));
      await service.write(domain,payload,original);
      if (!isCurrent()) return;
      reset();
      await reload();
      if (isCurrent()) message('Shared record saved.');
    }

    save.addEventListener('click',()=>run(saveRecord));
    inputs.forEach(([,input])=>input.addEventListener('keydown',event=>{
      if (event.key==='Enter') { event.preventDefault(); run(saveRecord); }
    }));
    if (key==='groceries') {
      const clear=section.querySelector('#groceryRows + button');
      clear?.addEventListener('click',()=>run(async()=>{
        const bought=(rows[table] || []).filter(row=>row.is_bought);
        if (!bought.length || !window.confirm('Remove the bought items from the shared shopping list?')) return;
        try {
          for (const row of bought) {
            if (!isCurrent()) break;
            await service.remove(domain,row);
          }
        } finally { if (isCurrent()) await reload(); }
      }));
    }

    function edit(row) {
      editing=row;
      if (key==='cleaning') {
        el('cleanFreq').value=row.frequency;
        scheduleOptions(row.schedule);
      }
      for (const [column,input] of inputs) {
        const value=row[column] ?? '';
        if (input.tagName==='SELECT' && value && !Array.from(input.options).some(option=>option.value===value)) {
          input.append(node('option',String(value),{value:String(value)},false));
        }
        input.value=value;
        dateReadouts.get(input)?.();
        input.disabled=column===domain.key || column==='home_care_item_id';
      }
      save.textContent=t('Save changes');
      cancel.hidden=false;
      form.scrollIntoView({block:'nearest'});
      inputs.find(([,input])=>!input.disabled)?.[1].focus();
    }

    function renderRow(row) {
      const heading = row.title || row.name || row.description || row.meal_name || row.item_name ||
        row.category || (rows.home_care_items || []).find(item=>item.id===row.home_care_item_id)?.title || t('Service entry');
      const card=node('article',null,{class:'row shared-module-row'});
      const details=node('span');
      details.append(node('b',heading,{},false));
      const extra=domain.fields.filter(([column])=>!['title','name','description','meal_name','item_name','home_care_item_id','completed_at'].includes(column))
        .map(([column,label,type])=>{
          const value=row[column];
          if (value==null || value==='') return '';
          const display=type==='checkbox' ? value ? t('Yes') : t('No') :
            ['cost','amount','target_amount','saved_amount'].includes(column) ? money.format(value) :
            type==='date' ? displayDate(value) : type==='datetime-local' ? displayTimestamp(value) : value;
          return t(label)+': '+(Array.isArray(type) ? t(display) : display);
        }).filter(Boolean);
      details.append(node('small',extra.join(' · ')));
      const actions=node('span',null,{class:'shared-row-actions'});
      const state=completion[key];
      if (state) actions.append(button(row[state[0]] ? state[3] : state[2],()=>run(async()=>{
        const [column,timestamp]=state;
        const values={...row,[column]:!row[column]};
        if (timestamp) values[timestamp]=values[column] ? timestamp==='last_completed_on' ? dayString(new Date()) : new Date().toISOString() : null;
        await service.write(domain,values,row);
        if (isCurrent()) await reload();
      }),'ghost'));
      actions.append(button('Edit',()=>edit(row),'ghost'),button('Delete',()=>confirmDelete(domain,row),'ghost danger'));
      card.append(details,actions);
      return card;
    }

    painters.push(()=>{
      let visible=rows[table] || [];
      if (key==='history') {
        const parent=el('historyParent');
        const prior=parent.value;
        const choices=rows.home_care_items || [];
        parent.replaceChildren(node('option',choices.length ? 'Select maintenance item' : 'Add a maintenance item first',{value:''}),
          ...choices.map(item=>node('option',item.title,{value:item.id},false)));
        parent.value=prior;
        parent.required=true;
        save.disabled=!choices.length;
      }
      if (key==='tasks') {
        const categories=[...new Set(visible.map(row=>row.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
        const filter=el('taskCategoryFilter');
        const selected=filter.value;
        el('taskCategoryChoices').replaceChildren(...categories.map(value=>node('option',null,{value})));
        filter.replaceChildren(node('option','All categories',{value:''}),node('option','Uncategorized',{value:'-'}),
          ...categories.map(value=>node('option',value,{value:'category:'+value},false)));
        filter.value=Array.from(filter.options).some(option=>option.value===selected) ? selected : '';
        if (el('taskFilter').selectedIndex>0) visible=visible.filter(row=>row.priority===el('taskFilter').value);
        if (filter.value) visible=visible.filter(row=>filter.value==='-' ? !row.category : row.category===filter.value.slice(9));
      }
      if (key==='events') visible=visible.filter(row=>!row.event_date || row.event_date.startsWith(el('calendarMonth').value))
        .slice().sort((a,b)=>(a.event_date || '').localeCompare(b.event_date || '') || (a.event_time || '').localeCompare(b.event_time || ''));
      if (key==='transactions') visible=visible.filter(row=>row.transaction_date?.startsWith(el('financeMonth').value));
      if (key==='bills') visible=visible.filter(row=>!row.due_date || row.due_date.startsWith(el('billMonth').value));
      if (key==='meals') {
        const grid=node('div',null,{class:'shared-week'});
        for (const day of days) {
          const column=node('div',null,{class:'section'});
          column.append(node('h3',day));
          for (const type of mealTypes) {
            const row=visible.find(item=>item.day_of_week===day && item.meal_type===type);
            if (row) column.append(renderRow(row));
            else column.append(button('+ '+t(type),()=>{
              reset();el('mealDay').value=day;el('mealType').value=type;el('mealName').focus();
            },'ghost'));
          }
          grid.append(column);
        }
        list.replaceChildren(grid);
      } else list.replaceChildren(...(visible.length ? visible.map(renderRow) : [node('p','No shared records yet.',{class:'note'})]));
    });
  }

  function setupFinance() {
    const tabs=Array.from(el('financeTabs').querySelectorAll('button'));
    const ids=['transactions','bills','budgetpro','savings','reports'];
    let mode='monthly';
    tabs.forEach((tab,index)=>tab.addEventListener('click',()=>{
      tabs.forEach((item,other)=>{
        item.classList.toggle('active',index===other);
        el('fin-'+ids[other]).classList.toggle('active',index===other);
      });
    }));
    el('financeMonth').value=today.slice(0,7);
    el('billMonth').value=today.slice(0,7);
    [el('financeMonth'),el('billMonth')].forEach(input=>input.addEventListener('change',()=>{
      el('financeMonth').value=input.value;
      el('billMonth').value=input.value;
      const [year,month]=input.value.split('-');
      if (year && month) { el('reportYear').value=year; el('reportMonth').value=month; }
      paint();
    }));
    el('reportMonth').setAttribute('aria-label','Report month');
    el('reportYear').setAttribute('aria-label','Report year');
    for (let month=0;month<12;month++) {
      const value=String(month+1).padStart(2,'0');
      el('reportMonth').append(node('option',new Intl.DateTimeFormat(locale(),{month:'long'}).format(new Date(2026,month,1)),{value}));
    }
    const fillYears=()=>{
      const previous=el('reportYear').value || today.slice(0,4);
      const years=[...new Set([previous,today.slice(0,4),...(rows.household_transactions || [])
        .map(row=>row.transaction_date?.slice(0,4)).filter(Boolean)])].sort().reverse();
      el('reportYear').replaceChildren(...years.map(value=>node('option',value,{value})));
      el('reportYear').value=previous;
    };
    el('reportMonth').value=today.slice(5,7);
    el('reportYear').addEventListener('change',paint);
    el('reportMonth').addEventListener('change',paint);
    for(const period of ['monthly','annual']) el(period+'ReportBtn').addEventListener('click',()=>{mode=period;paint();});
    el('fin-reports').querySelector('.report-controls').append(button('Print report',()=>window.print(),'ghost'));
    const totals = list => {
      const income=list.filter(row=>row.transaction_type==='Income').reduce((n,row)=>n+Number(row.amount),0);
      const expense=list.filter(row=>row.transaction_type==='Expense').reduce((n,row)=>n+Number(row.amount),0);
      return [income,expense,income-expense,income ? ((income-expense)/income*100).toFixed(1)+'%' : '0.0%'];
    };
    const breakdown = (list,id,chartId) => {
      const categories = new Map();
      for (const row of list.filter(item=>item.transaction_type==='Expense')) {
        categories.set(row.category,(categories.get(row.category) || 0)+Number(row.amount));
      }
      const colors=['#738b72','#cf7c68','#d7ad62','#6b939f','#91789c','#779a91','#a46c69','#7890a3'];
      const slices=[...categories];
      const canvas=node('canvas',null,{width:'180',height:'180','aria-hidden':'true'});
      const drawing=canvas.getContext('2d');
      const sum=slices.reduce((total,[,amount])=>total+amount,0);
      if (drawing && sum>0) {
        let start=-Math.PI/2;
        slices.forEach(([,amount],index)=>{
          const end=start+amount/sum*2*Math.PI;
          drawing.beginPath();drawing.arc(90,90,63,start,end);
          drawing.lineWidth=28;drawing.strokeStyle=colors[index%colors.length];drawing.stroke();
          start=end;
        });
      }
      el(chartId).replaceChildren(canvas);
      el(id).replaceChildren(...(slices.length ? slices.map(([category,amount])=>node('p',category+' · '+money.format(amount))) : [node('p','No expenses for this period.')]));
    };
    painters.push(()=>{
      fillYears();
      const transactions=rows.household_transactions || [];
      const bills=rows.household_bills || [];
      const selectedMonth=el('financeMonth').value;
      const monthly=transactions.filter(row=>row.transaction_date?.startsWith(el('reportYear').value+'-'+el('reportMonth').value));
      const yearly=transactions.filter(row=>row.transaction_date?.startsWith(el('reportYear').value));
      const period=totals(transactions.filter(row=>row.transaction_date?.startsWith(selectedMonth)));
      const unpaid=bills.filter(row=>!row.is_paid && (!row.due_date || row.due_date.startsWith(selectedMonth))).reduce((n,row)=>n+Number(row.amount),0);
      ['incomeKpi','expenseKpi','billsKpi','finBalance'].forEach((id,index)=>el(id).textContent=money.format([period[0],period[1],unpaid,period[2]][index]));
      for (const [prefix,list,ids,legend,chart] of [
        ['monthly',monthly,['monthlyIncomeKpi','monthlyExpenseKpi','monthlyBalanceKpi','monthlyRateKpi'],'expenseLegend','expenseDonut'],
        ['annual',yearly,['annualIncome','annualExpenses','annualBalance','annualRate'],'annualLegend','annualDonut']
      ]) {
        el(prefix+'Report').hidden=mode!==prefix;
        el(prefix+'ReportBtn').classList.toggle('active',mode===prefix);
        const amounts=totals(list);
        ids.forEach((id,index)=>el(id).textContent=index===3 ? amounts[index] : money.format(amounts[index]));
        breakdown(list,legend,chart);
      }
      el('reportMonth').hidden=mode==='annual';
      el('reportSummary').replaceChildren(node('p',monthly.length+' '+t('transactions')));
      el('annualInsights').replaceChildren(node('p',yearly.length+' '+t('transactions')));
      const months = Array.from(el('reportMonth').options).map(option=>[
        option.textContent,totals(yearly.filter(row=>row.transaction_date.slice(5,7)===option.value))
      ]);
      const maximum=Math.max(1,...months.flatMap(([,values])=>values.slice(0,2)));
      el('annualBars').replaceChildren(...months.map(([label,values])=>{
        const bar=node('div',null,{class:'shared-finance-bar'});
        bar.append(node('b',label));
        ['Income','Expenses'].forEach((kind,index)=>{
          const meter=node('progress',null,{value:String(values[index]),max:String(maximum),'aria-label':label+' '+t(kind)});
          bar.append(node('span',t(kind)+' '+money.format(values[index])),meter);
        });
        return bar;
      }));
      el('annualExtra').replaceChildren(node('p',t('Open bills:')+' '+money.format(bills.filter(row=>!row.is_paid).reduce((n,row)=>n+Number(row.amount),0))),
        node('p',t('Saved in goals:')+' '+money.format((rows.savings_goals || []).reduce((n,row)=>n+Number(row.saved_amount),0))));
    });
  }

  function paint() {
    for (const painter of painters) painter();
  }
  return {
    tables: keys.map(key=>specs[key][0]),
    render(next) {
      rows=next;
      localMessage.textContent='';
      paint();
      if (page==='Home Care') {
        const plus=new Date(now);plus.setDate(now.getDate()+30);
        const through=dayString(plus);
        const care=rows.home_care_items;
        const upcoming=value=>value && value>=today && value<=through;
        el('homeDueSoon').textContent=care.filter(row=>row.status!=='Done' && upcoming(row.due_date)).length;
        el('homeOverdue').textContent=care.filter(row=>row.status!=='Done' && row.due_date && row.due_date<today).length;
        el('homeCompleted').textContent=care.filter(row=>row.status==='Done' && row.last_serviced_on?.startsWith(today.slice(0,7))).length;
        el('homeWarranty').textContent=rows.inventory_items.filter(row=>upcoming(row.warranty_until)).length;
      }
    },
    showError() {
      rows={};
      for (const key of keys) el(specs[key][1]).replaceChildren();
      localMessage.textContent=t('Unable to load shared records. Retrying automatically…');
    }
  };
}
