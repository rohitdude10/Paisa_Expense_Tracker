import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const $ = (id) => document.getElementById(id);
const CATEGORIES = ["Food & dining","Groceries","Transport","Shopping","Housing / rent","Utilities","Health","Entertainment","Travel","Education","Personal care","Insurance","Other"];
const CATEGORY_META = {
  "Food & dining":["🍜","#68b9a0"],"Groceries":["🛒","#e9b45c"],"Transport":["🚕","#6e9ee8"],"Shopping":["🛍️","#c18be6"],
  "Housing / rent":["🏠","#7d9aaf"],"Utilities":["💡","#e58b72"],"Health":["💊","#e77e9a"],"Entertainment":["🎬","#b49ae8"],
  "Travel":["✈️","#6ebdc8"],"Education":["📚","#a7bd72"],"Personal care":["🧴","#d59b76"],"Insurance":["🛡️","#7fa6cf"],"Other":["✦","#9aa8b8"]
};
const money = (n) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n)||0);
const isoToday = () => new Date().toLocaleDateString("en-CA");
const monthNow = () => isoToday().slice(0,7);
const yearNow = () => Number(isoToday().slice(0,4));
const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN",{month:"long",year:"numeric"});
const escapeHtml = (s="") => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let supabase = null, user = null, expenses = [], recurring = [], budgets = [], profile = null, goals = [], goalContributions = [], bills = [], billPayments = [];
let categoryChart = null, trendChart = null, annualChart = null, annualCategoryChart = null, incomeExpenseChart = null, forecastChart = null;
let authMode = "signin", activePage = "dashboard";

function toast(message, error=false){const el=document.createElement("div");el.className="toast"+(error?" error":"");el.textContent=message;$("toast-region").append(el);setTimeout(()=>el.remove(),3600);}
function setTheme(theme){document.documentElement.dataset.theme=theme;localStorage.setItem("paisa-theme",theme);$("theme-toggle").textContent=theme==="dark"?"☼":"☾";}
function initTheme(){setTheme(localStorage.getItem("paisa-theme")||"dark");}
function fillCategorySelect(id, all=false){const select=$(id);if(!select)return;select.innerHTML=(all?'<option value="">All categories</option>':"")+CATEGORIES.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");}
function setAuthMessage(msg,error=true){$("auth-message").textContent=msg;$("auth-message").style.color=error?"var(--danger)":"var(--accent)";}
function showAuth(){ $("auth-view").classList.remove("hidden");$("app-view").classList.add("hidden"); }
function showApp(){ $("auth-view").classList.add("hidden");$("app-view").classList.remove("hidden");const label=profile?.display_name||user?.email||"P";$("user-avatar").textContent=label.trim().slice(0,1).toUpperCase(); }
function setAuthMode(mode){authMode=mode;$("auth-title").innerHTML=mode==="signin"?'Take control of your <span class="auth-gradient-text">money.</span>':'Create your <span class="auth-gradient-text">Paisa account.</span>'; $("auth-submit").textContent=mode==="signin"?"Sign in":"Create account";$("auth-toggle").textContent=mode==="signin"?"New here? Create an account":"Already have an account? Sign in";$("auth-password").autocomplete=mode==="signin"?"current-password":"new-password";setAuthMessage("");}

async function initSupabase(){
  if(!window.supabase){setAuthMessage("Supabase library could not load. Check your internet connection.");return;}
  if(SUPABASE_URL.includes("YOUR_")||SUPABASE_PUBLISHABLE_KEY.includes("YOUR_")){setAuthMessage("Setup required: add your Supabase URL and publishable key in js/config.js.");return;}
  const {createClient}=window.supabase;
  supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  const {data:{session},error}=await supabase.auth.getSession();
  if(error){setAuthMessage(error.message);return;}
  if(session){user=session.user;await enterApp();}
  else showAuth();
  supabase.auth.onAuthStateChange((_event,session)=>{setTimeout(async()=>{if(session){user=session.user;await enterApp();}else{user=null;showAuth();}},0);});
}

async function enterApp(){
  showApp();$("today-label").textContent=new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"}).toUpperCase();
  $("dashboard-month").value=monthNow();
  await loadAll();renderAll();
}
async function loadAll(){
  $("sync-state").textContent="● Syncing with cloud…";
  const [e,r,b,p,g,gc,bi,bp]=await Promise.all([
    supabase.from("expenses").select("*").order("expense_date",{ascending:false}).limit(10000),
    supabase.from("recurring_expenses").select("*").order("created_at",{ascending:false}),
    supabase.from("budgets").select("*").order("month",{ascending:false}),
    supabase.from("profiles").select("*").eq("id",user.id).maybeSingle(),
    supabase.from("savings_goals").select("*").order("created_at",{ascending:false}),
    supabase.from("savings_goal_contributions").select("*").order("contribution_date",{ascending:false}),
    supabase.from("bills").select("*").order("due_date",{ascending:true}),
    supabase.from("bill_payments").select("*").order("paid_at",{ascending:false})
  ]);
  const error=e.error||r.error||b.error||p.error||g.error||gc.error||bi.error||bp.error;
  if(error){toast(error.message,true);$("sync-state").textContent="● Sync issue";return;}
  expenses=e.data||[];recurring=r.data||[];budgets=b.data||[];goals=g.data||[];goalContributions=gc.data||[];bills=bi.data||[];billPayments=bp.data||[];
  profile=p.data||{id:user.id,display_name:user.user_metadata?.full_name||"",phone:null,currency:"INR",monthly_income:null,monthly_budget:null,savings_goal:null,theme:localStorage.getItem("paisa-theme")||"dark"};
  if(!p.data){const {error:pe}=await supabase.from("profiles").upsert(profile,{onConflict:"id"});if(pe)toast(`Profile setup: ${pe.message}`,true);}
  setTheme(profile.theme||"dark");renderProfile();notifyDueBills();$("sync-state").textContent="● Synced with cloud";
}
function activeRecurring(){return recurring.filter(x=>x.is_active);}
function recurringMonthlyTotal(){return activeRecurring().reduce((sum,r)=>sum+(Number(r.amount)/(r.frequency==="annual"?12:1)),0);}
function recurringForMonth(month){return activeRecurring().filter(r=>r.start_date<=`${month}-31`).reduce((sum,r)=>sum+(Number(r.amount)/(r.frequency==="annual"?12:1)),0);}
function dailyForMonth(month){return expenses.filter(e=>e.expense_date?.startsWith(month)).reduce((s,e)=>s+Number(e.amount),0);}
function totalForMonth(month){return dailyForMonth(month)+recurringForMonth(month);}
function categoryTotalsForMonth(month){const map={};expenses.filter(e=>e.expense_date?.startsWith(month)).forEach(e=>map[e.category]=(map[e.category]||0)+Number(e.amount));activeRecurring().forEach(r=>{if(r.start_date<=`${month}-31`)map[r.category]=(map[r.category]||0)+Number(r.amount)/(r.frequency==="annual"?12:1);});return map;}
function yearMonthlyTotals(year){return Array.from({length:12},(_,i)=>{const m=`${year}-${String(i+1).padStart(2,"0")}`;return totalForMonth(m);});}
function yearCategoryTotals(year){const map={};expenses.filter(e=>e.expense_date?.startsWith(String(year))).forEach(e=>map[e.category]=(map[e.category]||0)+Number(e.amount));activeRecurring().forEach(r=>{const startYear=Number(r.start_date.slice(0,4));for(let y=Math.max(year,startYear);y<=year;y++){if(y===year)map[r.category]=(map[r.category]||0)+Number(r.amount)*(r.frequency==="annual"?1:12);}});return map;}
function chartColors(){return CATEGORIES.map(c=>CATEGORY_META[c][1]);}
function chartDefaults(){return {responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>`${ctx.label||ctx.dataset.label}: ${money(ctx.raw)}`}}}};}
function renderDashboard(){
  const month=$("dashboard-month").value||monthNow(),today=isoToday(),year=Number(month.slice(0,4));
  const monthTotal=totalForMonth(month),yearTotal=yearMonthlyTotals(year).reduce((a,b)=>a+b,0);
  $("stat-month").textContent=money(monthTotal);$("stat-today").textContent=money(expenses.filter(e=>e.expense_date===today).reduce((s,e)=>s+Number(e.amount),0));
  $("stat-year").textContent=money(yearTotal);const days=new Date(year,Number(month.slice(5,7)),0).getDate();$("stat-average").textContent=money(monthTotal/days);
  $("stat-month-note").textContent=`${money(dailyForMonth(month))} daily · ${money(recurringForMonth(month))} recurring allocation`;
  $("stat-year-note").textContent=`${year} total including recurring allocation`;
  const totals=categoryTotalsForMonth(month),labels=Object.keys(totals).filter(k=>totals[k]>0),values=labels.map(k=>totals[k]);
  $("donut-total").textContent=money(monthTotal);$("category-count").textContent=`${labels.length} categories`;
  if(categoryChart)categoryChart.destroy();
  categoryChart=new Chart($("category-chart"),{type:"doughnut",data:{labels,datasets:[{data:values,backgroundColor:labels.map(k=>CATEGORY_META[k]?.[1]||"#9aa8b8"),borderWidth:0,hoverOffset:7}]},options:{...chartDefaults(),cutout:"76%",plugins:{...chartDefaults().plugins,tooltip:{callbacks:{label:ctx=>`${ctx.label}: ${money(ctx.raw)}`}}}}});
  $("category-legend").innerHTML=labels.map((k,i)=>`<div class="legend-item"><i class="legend-dot" style="background:${CATEGORY_META[k]?.[1]||"#9aa8b8"}"></i><span>${escapeHtml(k)}</span><b>${Math.round(values[i]/(monthTotal||1)*100)}%</b></div>`).join("")||'<p class="muted tiny">No spending recorded for this month.</p>';
  const daily=Array.from({length:days},(_,i)=>expenses.filter(e=>e.expense_date===`${month}-${String(i+1).padStart(2,"0")}`).reduce((s,e)=>s+Number(e.amount),0));
  const cumulativeRecurring=recurringForMonth(month)/days;
  if(trendChart)trendChart.destroy();
  trendChart=new Chart($("trend-chart"),{type:"line",data:{labels:Array.from({length:days},(_,i)=>i+1),datasets:[{label:"Daily transactions",data:daily,borderColor:"#65c99b",backgroundColor:"rgba(101,201,155,.12)",fill:true,tension:.35,pointRadius:2},{label:"Recurring daily allocation",data:Array(days).fill(cumulativeRecurring),borderColor:"#e9b45c",borderDash:[5,5],pointRadius:0,tension:0}]},options:{...chartDefaults(),scales:{x:{grid:{display:false},ticks:{color:"#91a0b5",maxTicksLimit:8}},y:{grid:{color:"rgba(145,160,181,.12)"},ticks:{color:"#91a0b5",callback:v=>money(v)}}}}});
  renderTransactions($("recent-list"),expenses.slice(0,5),false);
  renderDashboardBudgetSummary(month);
  renderGoalStats();renderBills();
}
function transactionHTML(e,actions=true){
 const meta=CATEGORY_META[e.category]||["✦","#9aa8b8"];
 return `<div class="transaction-row"><div class="category-icon">${meta[0]}</div><div><div class="transaction-name">${escapeHtml(e.description||e.category)}</div><div class="transaction-meta">${escapeHtml(e.category)} · ${new Date(e.expense_date+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"})} · ${escapeHtml(e.payment_method||"")}</div></div><div class="transaction-amount">−${money(e.amount)}</div>${actions?`<div class="row-actions"><button class="mini-btn" data-edit-expense="${e.id}">Edit</button><button class="mini-btn" data-duplicate-expense="${e.id}">Duplicate</button><button class="mini-btn" data-delete-expense="${e.id}">Delete</button></div>`:""}</div>`;
}
function renderTransactions(container,items,actions=true){container.classList.toggle("empty-state",items.length===0);container.innerHTML=items.length?items.map(e=>transactionHTML(e,actions)).join():"No transactions found.";}
function renderTransactionPage(){
 const q=$("transaction-search").value.trim().toLowerCase(),from=$("transaction-from").value,to=$("transaction-to").value;
 const c=$("transaction-category").value,payment=$("transaction-payment").value;
 const min=$("transaction-min").value===""?null:Number($("transaction-min").value),max=$("transaction-max").value===""?null:Number($("transaction-max").value);
 const items=expenses.filter(e=>{
   const amount=Number(e.amount),haystack=`${e.description||""} ${e.category||""} ${e.payment_method||""} ${amount}`.toLowerCase();
   return (!from||e.expense_date>=from)&&(!to||e.expense_date<=to)&&(!c||e.category===c)&&(!payment||e.payment_method===payment)&&
     (min===null||amount>=min)&&(max===null||amount<=max)&&(!q||haystack.includes(q));
 });
 $("transaction-result-count").textContent=`Showing ${items.length} of ${expenses.length} transactions`;
 renderTransactions($("transaction-list"),items,true);
}
function renderRecurring(){
 const list=$("recurring-list");list.classList.toggle("empty-state",!recurring.length);
 list.innerHTML=recurring.length?recurring.map(r=>`<article class="recurring-card"><div class="recurring-top"><div><strong>${escapeHtml(r.name)}</strong><p class="subtle-line">${escapeHtml(r.category)} · ${r.frequency==="annual"?"Annual":"Monthly"}</p></div><span class="badge">${r.is_active?"Active":"Paused"}</span></div><div class="recurring-amount">${money(r.amount)}<span class="subtle-line"> / ${r.frequency==="annual"?"year":"month"}</span></div><p class="subtle-line">Monthly equivalent: ${money(Number(r.amount)/(r.frequency==="annual"?12:1))}</p><div class="row-actions" style="margin-top:14px"><button class="mini-btn" data-edit-recurring="${r.id}">Edit</button><button class="mini-btn" data-toggle-recurring="${r.id}">${r.is_active?"Pause":"Activate"}</button><button class="mini-btn" data-delete-recurring="${r.id}">Delete</button></div></article>`).join():"No recurring expenses added yet.";
}
function monthBefore(month){const [y,m]=month.split("-").map(Number);return m===1?`${y-1}-12`:`${y}-${String(m-1).padStart(2,"0")}`;}
function monthSpendParts(month){return {daily:dailyForMonth(month),recurring:recurringForMonth(month),total:totalForMonth(month)};}
function forecastCurrentMonth(){
 const month=monthNow(),parts=monthSpendParts(month),[year,monthNumber]=month.split("-").map(Number);
 const elapsed=Math.max(1,Math.min(new Date().getDate(),new Date(year,monthNumber,0).getDate()));
 const days=new Date(year,monthNumber,0).getDate();
 return {value:(parts.daily/elapsed)*days+parts.recurring,parts,elapsed,days};
}
function spendingAnomalies(month){
 const prior=[1,2,3].map(offset=>{let m=month;for(let i=0;i<offset;i++)m=monthBefore(m);return m;});
 const current=categoryTotalsForMonth(month),results=[];
 for(const [category,amount] of Object.entries(current)){
  const history=prior.map(m=>categoryTotalsForMonth(m)[category]||0);
  const activeHistory=history.filter(v=>v>0);
  if(activeHistory.length<2)continue;
  const average=history.reduce((a,b)=>a+b,0)/history.length;
  if(average>=250 && amount>average*1.5 && amount-average>=500){
   results.push({category,amount,average,change:(amount/average-1)*100});
  }
 }
 return results.sort((a,b)=>b.change-a.change).slice(0,5);
}
function renderReports(){
 const year=Number($("report-year").value||yearNow()),months=yearMonthlyTotals(year),total=months.reduce((a,b)=>a+b,0),high=Math.max(...months),highIndex=months.indexOf(high);
 const income=Number(profile?.monthly_income)||0,selectedMonth=year===yearNow()?monthNow():`${year}-12`,selectedParts=monthSpendParts(selectedMonth),savings=income-selectedParts.total,savingsRate=income>0?savings/income*100:null;
 $("report-total").textContent=money(total);$("report-average").textContent=money(total/12);$("report-high").textContent=high?money(high):"—";$("report-high-note").textContent=high?new Date(year,highIndex,1).toLocaleDateString("en-IN",{month:"long"}):"No spending yet";
 $("analytics-income").textContent=income?money(income):"Not set";
 $("analytics-expenses").textContent=money(selectedParts.total);
 $("analytics-expenses-note").textContent=`${monthLabel(selectedMonth)} · daily + recurring`;
 $("analytics-savings-rate").textContent=savingsRate===null?"—":`${savingsRate.toFixed(1)}%`;
 $("analytics-savings-note").textContent=income?`${money(savings)} ${savings>=0?"surplus":"deficit"} for ${monthLabel(selectedMonth)}`:"Add monthly income in My profile";
 const forecast=forecastCurrentMonth();
 $("analytics-forecast").textContent=year===yearNow()?money(forecast.value):"—";
 $("analytics-forecast-note").textContent=year===yearNow()?`At current pace · ${forecast.elapsed}/${forecast.days} days elapsed`:`Forecast available for ${yearNow()}`;
 if(annualChart)annualChart.destroy();
 annualChart=new Chart($("annual-chart"),{type:"bar",data:{labels:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],datasets:[{label:"Expenses",data:months,backgroundColor:"#65c99b",borderRadius:7,maxBarThickness:28}]},options:{...chartDefaults(),scales:{x:{grid:{display:false},ticks:{color:"#91a0b5"}},y:{grid:{color:"rgba(145,160,181,.12)"},ticks:{color:"#91a0b5",callback:v=>money(v)}}}}});
 const cats=yearCategoryTotals(year),labels=Object.keys(cats).filter(k=>cats[k]>0),vals=labels.map(k=>cats[k]);
 if(annualCategoryChart)annualCategoryChart.destroy();
 annualCategoryChart=new Chart($("annual-category-chart"),{type:"doughnut",data:{labels,datasets:[{data:vals,backgroundColor:labels.map(k=>CATEGORY_META[k]?.[1]||"#9aa8b8"),borderWidth:0}]},options:{...chartDefaults(),cutout:"68%"}});
 if(incomeExpenseChart)incomeExpenseChart.destroy();
 incomeExpenseChart=new Chart($("income-expense-chart"),{type:"bar",data:{labels:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],datasets:[{label:"Income (profile estimate)",data:Array(12).fill(income),backgroundColor:"rgba(101,201,155,.72)",borderRadius:6},{label:"Expenses",data:months,backgroundColor:"rgba(229,139,114,.78)",borderRadius:6}]},options:{...chartDefaults(),plugins:{...chartDefaults().plugins,legend:{display:true,labels:{color:"#91a0b5",usePointStyle:true,boxWidth:8}}},scales:{x:{grid:{display:false},ticks:{color:"#91a0b5"}},y:{grid:{color:"rgba(145,160,181,.12)"},ticks:{color:"#91a0b5",callback:v=>money(v)}}}}});
 const historyMonths=Array.from({length:6},(_,i)=>{let m=monthNow();for(let j=0;j<5-i;j++)m=monthBefore(m);return m;});
 const historyActual=historyMonths.map(m=>totalForMonth(m));
 const forecastData=historyMonths.map((m,i)=>i===5?forecast.value:null);
 if(forecastChart)forecastChart.destroy();
 forecastChart=new Chart($("forecast-chart"),{type:"line",data:{labels:historyMonths.map(m=>new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN",{month:"short",year:"2-digit"})),datasets:[{label:"Actual spending",data:historyActual,borderColor:"#65c99b",backgroundColor:"rgba(101,201,155,.12)",fill:true,tension:.3,pointRadius:3},{label:"Current month forecast",data:forecastData,borderColor:"#e9b45c",backgroundColor:"#e9b45c",borderDash:[6,4],pointRadius:5,spanGaps:false}]},options:{...chartDefaults(),plugins:{...chartDefaults().plugins,legend:{display:true,labels:{color:"#91a0b5",usePointStyle:true,boxWidth:8}}},scales:{x:{grid:{display:false},ticks:{color:"#91a0b5"}},y:{grid:{color:"rgba(145,160,181,.12)"},ticks:{color:"#91a0b5",callback:v=>money(v)}}}}});
 const anomalies=spendingAnomalies(selectedMonth);$("anomaly-subtitle").textContent=`${monthLabel(selectedMonth)} compared with the previous 3 months`;
 $("anomaly-list").innerHTML=anomalies.length?anomalies.map(a=>`<div class="anomaly-item"><div><strong>${escapeHtml(a.category)}</strong><p class="subtle-line">${money(a.amount)} this month · average ${money(a.average)} over previous 3 months</p></div><span class="anomaly-change">↑ ${Math.round(a.change)}%</span></div>`).join(""):'<p class="muted tiny">No unusual spending detected, or there is not enough history yet. An alert requires at least two prior months of category activity and a 50%+ increase of at least ₹500.</p>';
 $("monthly-summary").innerHTML=months.map((v,i)=>{const m=`${year}-${String(i+1).padStart(2,"0")}`,prev=monthBefore(m),daily=dailyForMonth(m),rec=recurringForMonth(m),previous=totalForMonth(prev),change=previous>0?(v-previous)/previous*100:null,rate=income>0?(income-v)/income*100:null;return `<tr><td>${new Date(year,i,1).toLocaleDateString("en-IN",{month:"long"})}</td><td>${money(v)}</td><td>${money(previous)}</td><td class="${change===null?"":change>0?"analytics-negative":"analytics-positive"}">${change===null?"—":`${change>0?"+":""}${change.toFixed(1)}%`}</td><td>${income?money(income):"—"}</td><td>${rate===null?"—":`${rate.toFixed(1)}%`}</td></tr>`;}).join("");
}
function budgetSpent(b){return expenses.filter(e=>e.expense_date?.startsWith(b.month)&&e.category===b.category).reduce((sum,e)=>sum+Number(e.amount),0);}
function budgetStatus(spent,limit){const pct=limit>0?spent/limit*100:0;return {pct,status:pct>100?"over":pct>=80?"warning":"healthy"};}
function renderDashboardBudgetSummary(month){
 const target=$("dashboard-budget-summary");if(!target)return;
 const items=budgets.filter(b=>b.month===month);
 if(!items.length){target.innerHTML='<p class="muted tiny">No budgets set for this month. <button class="text-button" data-goto="budgets">Create a budget →</button></p>';return;}
 target.innerHTML=items.map(b=>{const spent=budgetSpent(b),limit=Number(b.monthly_limit),{pct,status}=budgetStatus(spent,limit);return `<div class="dashboard-budget-item"><div class="budget-top"><strong>${escapeHtml(b.category)}</strong><span class="budget-status ${status}">${Math.round(pct)}% used</span></div><div class="budget-progress"><span class="${status==='over'?'over':status==='warning'?'warning':''}" style="width:${Math.min(pct,100)}%"></span></div><div class="budget-inline-meta"><span>${money(spent)} spent</span><span>${money(Math.max(0,limit-spent))} left</span></div></div>`;}).join("");
}
function renderBudgets(){
 const month=$("budget-month-filter").value||monthNow(),list=$("budget-list"),items=budgets.filter(b=>b.month===month);
 $("budget-month-total").textContent=`${money(items.reduce((sum,b)=>sum+Number(b.monthly_limit),0))} allocated`;
 const alerts=items.map(b=>({b,spent:budgetSpent(b),limit:Number(b.monthly_limit)})).map(x=>({...x,...budgetStatus(x.spent,x.limit)})).filter(x=>x.status!=="healthy");
 $("budget-alert-summary").innerHTML=alerts.length?alerts.map(x=>`<div class="budget-alert ${x.status}"><strong>${x.status==="over"?"Budget exceeded":"Budget warning"} · ${escapeHtml(x.b.category)}</strong><span>${Math.round(x.pct)}% used (${money(x.spent)} of ${money(x.limit)})</span></div>`).join(""):"";
 list.classList.toggle("empty-state",!items.length);
 list.innerHTML=items.length?items.map(b=>{const spent=budgetSpent(b),limit=Number(b.monthly_limit),{pct,status}=budgetStatus(spent,limit);return `<article class="budget-card"><div class="budget-top"><strong>${escapeHtml(b.category)}</strong><span class="budget-status ${status}">${Math.round(pct)}% used</span></div><div class="recurring-amount">${money(spent)} <span class="subtle-line">of ${money(limit)}</span></div><div class="budget-progress"><span class="${status==='over'?'over':status==='warning'?'warning':''}" style="width:${Math.min(pct,100)}%"></span></div><p class="subtle-line">${status==="over"?`Over budget by ${money(spent-limit)}`:status==="warning"?`${money(limit-spent)} remaining · Budget warning`: `${money(limit-spent)} remaining`}</p><div class="row-actions" style="margin-top:12px"><button class="mini-btn" data-edit-budget="${b.id}">Edit</button><button class="mini-btn" data-delete-budget="${b.id}">Delete</button></div></article>`;}).join():"No budgets for this month. Set a category limit to get started.";
}

function renderProfile(){
  if(!user)return;
  const name=profile?.display_name||"Add your name";
  $("profile-display-name").textContent=name;$("profile-email").textContent=user.email||"";$("profile-email-input").value=user.email||"";
  $("profile-name").value=profile?.display_name||"";$("profile-phone").value=profile?.phone||"";
  $("profile-income").value=profile?.monthly_income??"";$("profile-budget").value=profile?.monthly_budget??"";$("profile-savings").value=profile?.savings_goal??"";
  $("profile-currency").value="INR";$("profile-theme").value=profile?.theme||"dark";
  $("profile-avatar").textContent=(profile?.display_name||user.email||"P").trim().slice(0,1).toUpperCase();
  $("profile-verification").textContent=user.email_confirmed_at?"Email verified":"Email verification pending";
  $("profile-member-since").textContent=`Joined ${new Date(user.created_at).toLocaleDateString("en-IN",{month:"short",year:"numeric"})}`;
  $("profile-user-id").textContent=user.id;
}
async function saveProfile(event){
  event.preventDefault();
  const payload={id:user.id,display_name:$("profile-name").value.trim()||null,phone:$("profile-phone").value.trim()||null,currency:"INR",
    monthly_income:$("profile-income").value===""?null:Number($("profile-income").value),monthly_budget:$("profile-budget").value===""?null:Number($("profile-budget").value),
    savings_goal:$("profile-savings").value===""?null:Number($("profile-savings").value),theme:$("profile-theme").value,updated_at:new Date().toISOString()};
  if([payload.monthly_income,payload.monthly_budget,payload.savings_goal].some(v=>v!==null&&(!Number.isFinite(v)||v<0))){toast("Financial amounts must be zero or greater.",true);return;}
  $("save-profile").disabled=true;const {data,error}=await supabase.from("profiles").upsert(payload,{onConflict:"id"}).select().single();$("save-profile").disabled=false;
  if(error){toast(error.message,true);return;}profile=data;setTheme(profile.theme||"dark");showApp();renderProfile();toast("Profile saved successfully.");
}
async function sendPasswordReset(){if(!user?.email)return;const {error}=await supabase.auth.resetPasswordForEmail(user.email,{redirectTo:window.location.origin+window.location.pathname});if(error){toast(error.message,true);return;}toast("Password reset email sent. Check your inbox.");}
function goalSaved(goal){return goalContributions.filter(c=>c.goal_id===goal.id).reduce((sum,c)=>sum+Number(c.amount),0);}
function renderGoalStats(){const target=goals.filter(g=>g.status!=='completed').reduce((s,g)=>s+Number(g.target_amount),0),saved=goals.reduce((s,g)=>s+goalSaved(g),0);$('goals-target-total').textContent=money(target);$('goals-saved-total').textContent=money(saved);$('goals-remaining-total').textContent=money(Math.max(0,target-goals.filter(g=>g.status!=='completed').reduce((s,g)=>s+Math.min(goalSaved(g),Number(g.target_amount)),0)));}
function renderGoals(){renderGoalStats();const el=$('goals-list');if(!el)return;el.classList.toggle('empty-state',!goals.length);el.innerHTML=goals.length?goals.map(g=>{const saved=goalSaved(g),target=Number(g.target_amount),pct=target?Math.min(100,saved/target*100):0,complete=saved>=target;return `<article class="goal-card"><div class="goal-card-head"><div><strong>${escapeHtml(g.name)}</strong><p class="subtle-line">${escapeHtml(g.description||'Savings goal')}${g.target_date?' · Target '+new Date(g.target_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):''}</p></div><span class="badge">${complete?'Completed':'In progress'}</span></div><div class="goal-amount">${money(saved)} <span class="subtle-line">of ${money(target)}</span></div><div class="goal-progress"><span style="width:${pct}%"></span></div><div class="goal-meta"><span>${Math.round(pct)}% saved</span><span>${money(Math.max(0,target-saved))} remaining</span></div><div class="row-actions goal-actions"><button class="mini-btn" data-contribute-goal="${g.id}">＋ Contribution</button><button class="mini-btn" data-edit-goal="${g.id}">Edit</button><button class="mini-btn" data-delete-goal="${g.id}">Delete</button></div></article>`;}).join(''):'No savings goals yet. Create your first goal.';}
function dueStatus(b){const days=Math.ceil((new Date(b.due_date+'T00:00:00')-new Date(isoToday()+'T00:00:00'))/86400000);return {days,status:!b.is_active?'inactive':days<0?'overdue':days<=7?'soon':'upcoming'};}
function nextDueDate(date,frequency){const [y,m,day]=date.split('-').map(Number);if(frequency==='weekly'){const d=new Date(y,m-1,day+7);return d.toLocaleDateString('en-CA');}const months=frequency==='monthly'?1:frequency==='quarterly'?3:frequency==='yearly'?12:0;if(!months)return date;const targetMonth=m-1+months,targetYear=y+Math.floor(targetMonth/12),monthIndex=targetMonth%12,lastDay=new Date(targetYear,monthIndex+1,0).getDate(),d=new Date(targetYear,monthIndex,Math.min(day,lastDay));return d.toLocaleDateString('en-CA');}
function renderBills(){const active=bills.filter(b=>b.is_active),pending=active.filter(b=>b.status!=='paid'),dueSoon=pending.filter(b=>{const x=dueStatus(b);return x.days>=0&&x.days<=7}),overdue=pending.filter(b=>dueStatus(b).days<0),upcoming=pending.filter(b=>dueStatus(b).days>=0&&dueStatus(b).days<=30);$('bills-due-soon').textContent=dueSoon.length;$('bills-overdue').textContent=overdue.length;$('bills-upcoming-total').textContent=money(upcoming.reduce((s,b)=>s+Number(b.amount),0));const reminders=$('bill-reminders');if(reminders)reminders.innerHTML=[...overdue,...dueSoon].length?[...overdue,...dueSoon].map(b=>{const x=dueStatus(b);return `<div class="bill-reminder ${x.status}"><div><strong>${escapeHtml(b.name)}</strong><p class="subtle-line">${x.days<0?`${Math.abs(x.days)} day(s) overdue`:x.days===0?'Due today':`Due in ${x.days} day(s)`} · ${new Date(b.due_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</p></div><b>${money(b.amount)}</b></div>`;}).join(''):'<p class="muted tiny">No bills due in the next 7 days.</p>';
 const filter=$('bill-status-filter')?.value||'all';const shown=bills.filter(b=>{const x=dueStatus(b);return filter==='all'||(filter==='paid'&&(!b.is_active||b.status==='paid'))||(filter==='overdue'&&x.status==='overdue')||(filter==='pending'&&b.is_active&&b.status!=='paid'&&x.status!=='overdue');});const list=$('bills-list');if(!list)return;list.classList.toggle('empty-state',!shown.length);list.innerHTML=shown.length?shown.map(b=>{const x=dueStatus(b),status=!b.is_active?'Inactive':b.status==='paid'?'Paid':x.status==='overdue'?'Overdue':x.status==='soon'?'Due soon':'Upcoming';return `<article class="bill-row"><div class="bill-icon">${CATEGORY_META[b.category]?.[0]||'▣'}</div><div class="bill-main"><strong>${escapeHtml(b.name)}</strong><p class="subtle-line">${escapeHtml(b.category)} · ${b.frequency==='once'?'One time':b.frequency[0].toUpperCase()+b.frequency.slice(1)} · Due ${new Date(b.due_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</p>${b.notes?`<p class="subtle-line">${escapeHtml(b.notes)}</p>`:''}</div><div class="bill-value"><strong>${money(b.amount)}</strong><span class="bill-status ${x.status}">${status}</span></div><div class="row-actions">${b.is_active&&b.status!=='paid'?`<button class="mini-btn" data-pay-bill="${b.id}">Mark paid</button>`:''}<button class="mini-btn" data-edit-bill="${b.id}">Edit</button><button class="mini-btn" data-delete-bill="${b.id}">Delete</button></div></article>`;}).join(''):'No bills match this filter.';}
async function saveGoal(e){e.preventDefault();const id=$('goal-id').value,payload={user_id:user.id,name:$('goal-name').value.trim(),target_amount:Number($('goal-target').value),target_date:$('goal-date').value||null,description:$('goal-description').value.trim()||null};const q=id?supabase.from('savings_goals').update(payload).eq('id',id):supabase.from('savings_goals').insert(payload);const {error}=await q;if(error){toast(error.message,true);return;}closeDialogs();await loadAll();renderAll();toast(id?'Savings goal updated':'Savings goal created');}
function editGoal(id){const g=goals.find(x=>x.id===id);if(!g)return;$('goal-id').value=g.id;$('goal-name').value=g.name;$('goal-target').value=g.target_amount;$('goal-date').value=g.target_date||'';$('goal-description').value=g.description||'';$('goal-modal-title').textContent='Edit savings goal';openDialog('goal-dialog');}
async function deleteGoal(id){if(!confirm('Delete this goal and its contribution history?'))return;const {error}=await supabase.from('savings_goals').delete().eq('id',id);if(error){toast(error.message,true);return;}await loadAll();renderAll();toast('Savings goal deleted');}
async function saveContribution(e){e.preventDefault();const goalId=$('contribution-goal-id').value,amount=Number($('contribution-amount').value),g=goals.find(x=>x.id===goalId);if(!g)return;if(amount<=0){toast('Contribution must be greater than zero.',true);return;}const {error}=await supabase.from('savings_goal_contributions').insert({user_id:user.id,goal_id:goalId,amount,contribution_date:$('contribution-date').value,note:$('contribution-note').value.trim()||null});if(error){toast(error.message,true);return;}closeDialogs();await loadAll();renderAll();toast('Contribution added');}
function openContribution(id){const g=goals.find(x=>x.id===id);if(!g)return;$('contribution-goal-id').value=id;$('contribution-goal-name').textContent=g.name;$('contribution-date').value=isoToday();$('contribution-amount').value='';$('contribution-note').value='';openDialog('contribution-dialog');}
async function saveBill(e){e.preventDefault();const id=$('bill-id').value,payload={user_id:user.id,name:$('bill-name').value.trim(),amount:Number($('bill-amount').value),category:$('bill-category').value,due_date:$('bill-due-date').value,frequency:$('bill-frequency').value,reminder_days:Number($('bill-reminder-days').value),notes:$('bill-notes').value.trim()||null,is_active:$('bill-active').checked,status:'pending'};const q=id?supabase.from('bills').update(payload).eq('id',id):supabase.from('bills').insert(payload);const {error}=await q;if(error){toast(error.message,true);return;}closeDialogs();await loadAll();renderAll();toast(id?'Bill updated':'Bill added');}
function editBill(id){const b=bills.find(x=>x.id===id);if(!b)return;$('bill-id').value=b.id;$('bill-name').value=b.name;$('bill-amount').value=b.amount;$('bill-category').value=b.category;$('bill-due-date').value=b.due_date;$('bill-frequency').value=b.frequency;$('bill-reminder-days').value=b.reminder_days??3;$('bill-notes').value=b.notes||'';$('bill-active').checked=b.is_active;$('bill-modal-title').textContent='Edit bill';openDialog('bill-dialog');}
async function markBillPaid(id){const b=bills.find(x=>x.id===id);if(!b)return;const {error:pe}=await supabase.from('bill_payments').insert({user_id:user.id,bill_id:id,amount:b.amount,paid_at:new Date().toISOString(),due_date:b.due_date});if(pe){toast(pe.message,true);return;}let update={status:'paid'};if(b.frequency!=='once'){update={status:'pending',due_date:nextDueDate(b.due_date,b.frequency)};}else{update.is_active=false;}const {error}=await supabase.from('bills').update({...update,last_paid_at:new Date().toISOString()}).eq('id',id);if(error){toast(`Payment recorded but bill update failed: ${error.message}`,true);return;}await loadAll();renderAll();toast('Payment recorded successfully');}
async function deleteBill(id){if(!confirm('Delete this bill and its payment history?'))return;const {error}=await supabase.from('bills').delete().eq('id',id);if(error){toast(error.message,true);return;}await loadAll();renderAll();toast('Bill deleted');}
async function enableBillNotifications(){if(!('Notification' in window)){toast('Browser notifications are not supported here.',true);return;}const permission=await Notification.requestPermission();if(permission!=='granted'){toast('Notification permission was not granted.',true);return;}toast('Browser reminders enabled while Kharchly is open.');notifyDueBills();}
function notifyDueBills(){if(!('Notification' in window)||Notification.permission!=='granted')return;const today=isoToday();bills.filter(b=>b.is_active&&b.status!=='paid').forEach(b=>{const days=dueStatus(b).days;if(days>=0&&days<=Number(b.reminder_days??3)){const key=`kharchly-bill-${b.id}-${b.due_date}`;if(!localStorage.getItem(key)){new Notification(`Bill reminder: ${b.name}`,{body:`${money(b.amount)} · due ${b.due_date}`});localStorage.setItem(key,'1');}}});}

function renderAll(){initYears();renderDashboard();renderTransactionPage();renderRecurring();renderReports();renderBudgets();renderGoals();renderBills();}
function navigate(page){activePage=page;document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===`page-${page}`));document.querySelectorAll(".nav-link[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page));const names={dashboard:"Overview",transactions:"Transactions",recurring:"Recurring expenses",reports:"Reports",budgets:"Budgets",goals:"Savings goals",bills:"Bills & reminders",profile:"My profile"};$("page-heading").textContent=names[page]||"Overview";$("sidebar").classList.remove("open");}
function openDialog(id){$(id).showModal();}
function closeDialogs(){document.querySelectorAll("dialog").forEach(d=>d.close());}
function resetExpenseForm(){ $("expense-form").reset();$("expense-id").value="";$('expense-date').value=isoToday();$('contribution-date').value=isoToday();$('bill-due-date').value=isoToday();$("expense-modal-title").textContent="Add expense";$("save-expense").textContent="Save expense";}
function duplicateExpense(id){const e=expenses.find(x=>x.id===id);if(!e)return;resetExpenseForm();$("expense-amount").value=e.amount;$("expense-category").value=e.category;$('expense-date').value=isoToday();$('contribution-date').value=isoToday();$('bill-due-date').value=isoToday();$("expense-payment").value=e.payment_method||"UPI";$("expense-description").value=e.description||"";$("expense-modal-title").textContent="Duplicate expense";$("save-expense").textContent="Save as new expense";openDialog("expense-dialog");}
function editExpense(id){const e=expenses.find(x=>x.id===id);if(!e)return; $("expense-id").value=e.id;$("save-expense").textContent="Update expense";$("expense-amount").value=e.amount;$("expense-category").value=e.category;$("expense-date").value=e.expense_date;$("expense-payment").value=e.payment_method||"UPI";$("expense-description").value=e.description||"";$("expense-modal-title").textContent="Edit expense";openDialog("expense-dialog");}
async function saveExpense(event){event.preventDefault();const id=$("expense-id").value,payload={user_id:user.id,amount:Number($("expense-amount").value),category:$("expense-category").value,expense_date:$("expense-date").value,payment_method:$("expense-payment").value,description:$("expense-description").value.trim()||null};const q=id?supabase.from("expenses").update(payload).eq("id",id):supabase.from("expenses").insert(payload);const {error}=await q;if(error){toast(error.message,true);return;}closeDialogs();await loadAll();renderAll();toast(id?"Expense updated":"Expense saved to cloud");const budget=budgets.find(b=>b.month===payload.expense_date.slice(0,7)&&b.category===payload.category);if(budget){const {pct,status}=budgetStatus(budgetSpent(budget),Number(budget.monthly_limit));if(status==="over")toast(`${budget.category} budget exceeded (${Math.round(pct)}% used).`,true);else if(status==="warning")toast(`${budget.category} budget warning: ${Math.round(pct)}% used.`);}}
async function deleteExpense(id){if(!confirm("Delete this expense? This cannot be undone."))return;const {error}=await supabase.from("expenses").delete().eq("id",id);if(error){toast(error.message,true);return;}await loadAll();renderAll();toast("Expense deleted");}
function editRecurring(id){const r=recurring.find(x=>x.id===id);if(!r)return;$("recurring-id").value=r.id;$("recurring-name").value=r.name;$("recurring-amount").value=r.amount;$("recurring-frequency").value=r.frequency;$("recurring-category").value=r.category;$("recurring-start").value=r.start_date;$("recurring-active").checked=r.is_active;$("recurring-modal-title").textContent="Edit recurring expense";openDialog("recurring-dialog");}
async function saveRecurring(event){event.preventDefault();const id=$("recurring-id").value,payload={user_id:user.id,name:$("recurring-name").value.trim(),amount:Number($("recurring-amount").value),frequency:$("recurring-frequency").value,category:$("recurring-category").value,start_date:$("recurring-start").value,is_active:$("recurring-active").checked};const q=id?supabase.from("recurring_expenses").update(payload).eq("id",id):supabase.from("recurring_expenses").insert(payload);const {error}=await q;if(error){toast(error.message,true);return;}closeDialogs();await loadAll();renderAll();toast("Recurring expense saved");}
async function toggleRecurring(id){const r=recurring.find(x=>x.id===id);if(!r)return;const {error}=await supabase.from("recurring_expenses").update({is_active:!r.is_active}).eq("id",id);if(error){toast(error.message,true);return;}await loadAll();renderAll();}
async function deleteRecurring(id){if(!confirm("Delete this recurring expense?"))return;const {error}=await supabase.from("recurring_expenses").delete().eq("id",id);if(error){toast(error.message,true);return;}await loadAll();renderAll();toast("Recurring expense deleted");}
async function saveBudget(event){event.preventDefault();const id=$("budget-id").value,payload={user_id:user.id,category:$("budget-category").value,monthly_limit:Number($("budget-limit").value),month:$("budget-month").value};const query=id?supabase.from("budgets").update(payload).eq("id",id):supabase.from("budgets").upsert(payload,{onConflict:"user_id,category,month"});const {error}=await query;if(error){toast(error.message,true);return;}closeDialogs();$("budget-id").value="";$("budget-modal-title").textContent="Set a budget";await loadAll();renderAll();toast(id?"Budget updated":"Budget saved");}
function editBudget(id){const b=budgets.find(x=>x.id===id);if(!b)return;$("budget-id").value=b.id;$("budget-category").value=b.category;$("budget-limit").value=b.monthly_limit;$("budget-month").value=b.month;$("budget-modal-title").textContent="Edit budget";openDialog("budget-dialog");}
async function deleteBudget(id){if(!confirm("Delete this budget?"))return;const {error}=await supabase.from("budgets").delete().eq("id",id);if(error){toast(error.message,true);return;}await loadAll();renderAll();}
function download(filename,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);}
function backupData(){return {app:"Paisa Expense Tracker",version:2,exported_at:new Date().toISOString(),currency:"INR",expenses,recurring_expenses:recurring,budgets,savings_goals:goals,savings_goal_contributions:goalContributions,bills,bill_payments:billPayments};}
function downloadBackup(){download(`paisa-backup-${isoToday()}.json`,JSON.stringify(backupData(),null,2),"application/json");toast("Backup downloaded");}
async function restoreBackup(file){try{const data=JSON.parse(await file.text());if(data.app!=="Paisa Expense Tracker")throw new Error("This file is not a Paisa backup.");const insertRows=async(table,rows)=>{if(!Array.isArray(rows)||!rows.length)return;const clean=rows.map(({id,created_at,updated_at,...rest})=>({...rest,user_id:user.id}));const {error}=await supabase.from(table).insert(clean);if(error)throw error;};await insertRows("expenses",data.expenses);await insertRows("recurring_expenses",data.recurring_expenses);await insertRows("budgets",data.budgets);const upsertRows=async(table,rows)=>{if(!Array.isArray(rows)||!rows.length)return;const clean=rows.map(row=>({...row,user_id:user.id}));const {error}=await supabase.from(table).upsert(clean,{onConflict:"id"});if(error)throw error;};await upsertRows("savings_goals",data.savings_goals);await upsertRows("savings_goal_contributions",data.savings_goal_contributions);await upsertRows("bills",data.bills);await upsertRows("bill_payments",data.bill_payments);await loadAll();renderAll();toast("Backup restored. Existing records were kept.");}catch(e){toast(`Restore failed: ${e.message}`,true);}finally{$("restore-file").value="";}}
function exportCSV(){const year=Number($("report-year").value||yearNow());const filtered=expenses.filter(e=>e.expense_date?.startsWith(String(year)));const rows=[["Date","Amount INR","Category","Payment method","Description"],...filtered.map(e=>[e.expense_date,e.amount,e.category,e.payment_method||"",e.description||""])];const csv=rows.map(row=>row.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");download(`paisa-transactions-${year}.csv`,"\ufeff"+csv,"text/csv;charset=utf-8");toast(filtered.length?`${filtered.length} transactions exported for ${year}`:"No transactions found for the selected year");}
function initYears(){const select=$("report-year");if(!select)return;const previous=select.value||String(yearNow());const years=new Set([yearNow(),...expenses.map(e=>Number(e.expense_date?.slice(0,4))).filter(Number.isFinite),...recurring.map(r=>Number(r.start_date?.slice(0,4))).filter(Number.isFinite)]);select.innerHTML=[...years].sort((a,b)=>b-a).map(y=>`<option value="${y}">${y}</option>`).join("");select.value=years.has(Number(previous))?previous:String(yearNow());}

$('add-goal').addEventListener('click',()=>{$('goal-form').reset();$('goal-id').value='';$('goal-date').value='';$('goal-modal-title').textContent='Create savings goal';openDialog('goal-dialog');});
$('goal-form').addEventListener('submit',saveGoal);$('contribution-form').addEventListener('submit',saveContribution);
$('add-bill').addEventListener('click',()=>{$('bill-form').reset();$('bill-id').value='';$('bill-due-date').value=isoToday();$('bill-reminder-days').value=3;$('bill-active').checked=true;$('bill-modal-title').textContent='Add bill';openDialog('bill-dialog');});
$('bill-form').addEventListener('submit',saveBill);$('bill-status-filter').addEventListener('change',renderBills);$('enable-bill-notifications').addEventListener('click',enableBillNotifications);
$("auth-toggle").addEventListener("click",()=>setAuthMode(authMode==="signin"?"signup":"signin"));
$("auth-form").addEventListener("submit",async e=>{e.preventDefault();if(!supabase){setAuthMessage("Configure Supabase in js/config.js first.");return;}const email=$("auth-email").value.trim(),password=$("auth-password").value;$("auth-submit").disabled=true;setAuthMessage("Please wait…",false);const result=authMode==="signin"?await supabase.auth.signInWithPassword({email,password}):await supabase.auth.signUp({email,password});$("auth-submit").disabled=false;if(result.error){setAuthMessage(result.error.message);return;}if(authMode==="signup"&&!result.data.session){setAuthMessage("Account created. Check your email to confirm, then sign in.",false);}else{setAuthMessage("Signed in successfully.",false);}});
$("signout-btn").addEventListener("click",async()=>{await supabase.auth.signOut();});
$("theme-toggle").addEventListener("click",async()=>{const next=document.documentElement.dataset.theme==="dark"?"light":"dark";setTheme(next);if(user&&profile){profile.theme=next;const {error}=await supabase.from("profiles").upsert({id:user.id,theme:next},{onConflict:"id"});if(error)toast(`Theme saved locally; cloud sync failed: ${error.message}`,true);}});
$("profile-form").addEventListener("submit",saveProfile);$("profile-reset-password").addEventListener("click",sendPasswordReset);$("profile-backup").addEventListener("click",downloadBackup);
$("mobile-menu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
document.querySelectorAll(".nav-link[data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));$("user-avatar").addEventListener("click",()=>navigate("profile"));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.goto)));
$("quick-add").addEventListener("click",()=>{resetExpenseForm();openDialog("expense-dialog");});
$("add-transaction").addEventListener("click",()=>{resetExpenseForm();openDialog("expense-dialog");});
$("add-recurring").addEventListener("click",()=>{$("recurring-form").reset();$("recurring-id").value="";$("recurring-start").value=isoToday();$("recurring-active").checked=true;$("recurring-modal-title").textContent="Add recurring expense";openDialog("recurring-dialog");});
$("add-budget").addEventListener("click",()=>{$("budget-form").reset();$("budget-id").value="";$("budget-month").value=$("budget-month-filter").value||monthNow();$("budget-modal-title").textContent="Set a budget";openDialog("budget-dialog");});
$("expense-form").addEventListener("submit",saveExpense);$("recurring-form").addEventListener("submit",saveRecurring);$("budget-form").addEventListener("submit",saveBudget);
document.querySelectorAll(".close-modal").forEach(b=>b.addEventListener("click",closeDialogs));
$("dashboard-month").addEventListener("change",renderAll);
["transaction-search","transaction-from","transaction-to","transaction-category","transaction-payment","transaction-min","transaction-max"].forEach(id=>$(id).addEventListener(["transaction-search","transaction-min","transaction-max"].includes(id)?"input":"change",renderTransactionPage));
$("clear-transaction-filters").addEventListener("click",()=>{["transaction-search","transaction-from","transaction-to","transaction-category","transaction-payment","transaction-min","transaction-max"].forEach(id=>$(id).value="");renderTransactionPage();});
$("budget-month-filter").addEventListener("change",renderBudgets);
$("report-year").addEventListener("change",renderReports);
$("transaction-category").innerHTML='<option value="">All categories</option>'+CATEGORIES.map(c=>`<option>${escapeHtml(c)}</option>`).join();
["expense-category","recurring-category","budget-category","bill-category"].forEach(id=>fillCategorySelect(id));
$("download-backup").addEventListener("click",downloadBackup);$("restore-file").addEventListener("change",e=>{if(e.target.files[0])restoreBackup(e.target.files[0]);});
$("export-csv").addEventListener("click",exportCSV);
document.addEventListener("click",e=>{
 const t=e.target;
 if(t.dataset.editExpense)editExpense(t.dataset.editExpense);
 if(t.dataset.duplicateExpense)duplicateExpense(t.dataset.duplicateExpense);
 if(t.dataset.deleteExpense)deleteExpense(t.dataset.deleteExpense);
 if(t.dataset.editBudget)editBudget(t.dataset.editBudget);
 if(t.dataset.editRecurring)editRecurring(t.dataset.editRecurring);
 if(t.dataset.toggleRecurring)toggleRecurring(t.dataset.toggleRecurring);
 if(t.dataset.deleteRecurring)deleteRecurring(t.dataset.deleteRecurring);
 if(t.dataset.deleteBudget)deleteBudget(t.dataset.deleteBudget);
 if(t.dataset.contributeGoal)openContribution(t.dataset.contributeGoal);
 if(t.dataset.editGoal)editGoal(t.dataset.editGoal);
 if(t.dataset.deleteGoal)deleteGoal(t.dataset.deleteGoal);
 if(t.dataset.editBill)editBill(t.dataset.editBill);
 if(t.dataset.payBill)markBillPaid(t.dataset.payBill);
 if(t.dataset.deleteBill)deleteBill(t.dataset.deleteBill);
});
$('expense-date').value=isoToday();$('contribution-date').value=isoToday();$('bill-due-date').value=isoToday();$("recurring-start").value=isoToday();$("budget-month").value=monthNow();$("budget-month-filter").value=monthNow();
initTheme();setAuthMode("signin");initSupabase();
