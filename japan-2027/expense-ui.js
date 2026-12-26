'use strict';
// Actual recorded expenses, grouped by date/category without mixing currencies.
(function(){
 const $=s=>document.querySelector(s),h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const currencies=['JPY','KRW'],unit=c=>c==='JPY'?'엔':'원',number=n=>Number(n||0).toLocaleString('ko-KR');
 const chartModes=['both',...currencies];
 const expenseDate=day=>day===0?'출국 전':TripData.date(day);
 const readCurrency=(key,choices=currencies)=>{try{const saved=localStorage.getItem(key);return choices.includes(saved)?saved:undefined;}catch(_){return undefined;}};
 const rememberCurrency=(key,currency)=>{try{localStorage.setItem(key,currency);}catch(_){}};
 const chartCurrencyKey='kiseki-expense-chart-currency',entryCurrencyKey='kiseki-expense-entry-currency';
 let api,dayNumber=1,scope='day',chosenChartCurrency=readCurrency(chartCurrencyKey,chartModes),chartCurrency=chosenChartCurrency||'JPY',chosenEntryCurrency=readCurrency(entryCurrencyKey),editingEntry=null,entryDayNumber=null;
 let pendingDeleteId=null;
 const days=()=>api.app.state.data.days,day=()=>days().find(d=>d.n===dayNumber)||days()[0];
 const preparing=()=>editingEntry?editingEntry.day===0:scope==='prep';
 function variant(d){return d.variants.find(v=>v.id===JourneyState.chosen(d,api.app.state.selectedVariantByDay))||d.variants[0];}
 function label(d){return MapPlan.label(d,variant(d)).city;}
 function actualFor(items){return TravelAssistantCore.expenses(items,dayNumber,api.personal().budget);}
 function tripCosts(p){const {data,routeData}=api.app.state;return TravelAssistantCore.tripExpenses(data,routeData,p.expenses,d=>variant(d).id,p.removedPayments);}
 function accumulated(p){return CurrencyDisplay.travelExpenses(tripCosts(p),p.expenses,api.app.state.data.priceDisplay).items;}
 function remaining(p,items){const left=actualFor(items).remaining;return currencies.filter(c=>p.budget[c]>0).map(c=>number(left[c])+unit(c)).join(' · ')||'예산 미설정';}
 function cards(p,items,allItems){
  const period=scope==='all'?days().length+'일 여행'+(items.some(e=>e.day===0)?' · 출국 전 지출 포함':''):scope==='prep'?'출국 전 준비용품':'선택한 날짜';
  return `<div class="expense-cards"><article class="expense-actual-card"><small>실제 쓴 돈</small><strong data-expense-actual>${h(CurrencyDisplay.total(actualFor(items).total))}</strong><span>${h(period)}</span></article><article><small>지출 기록</small><strong>${items.length}<em>건</em></strong></article>${scope==='all'?`<article><small>전체 예산 잔액</small><strong>${h(remaining(p,allItems))}</strong></article>`:''}</div>`;
 }
 function dateChart(rows,shown,percent){
  const combined=shown.length===2;
  const columns=rows.map(row=>{
   const amounts=shown.map(currency=>number(row.values[currency])+unit(currency)).join(' + ');
   const label=row.name+' · '+row.city+' · '+amounts;
   const tracks=shown.map(currency=>{
    const value=row.values[currency];
    const amount=combined?`${h(number(value))}<small>${h(unit(currency))}</small>`:value?h(number(value)):'—';
    const track=`<span class="expense-column-amount">${amount}</span><span class="expense-column-track" aria-hidden="true"><span style="height:${percent(value,currency)}%"></span></span>`;
    return combined?`<span class="expense-currency-column" data-currency="${currency}">${track}</span>`:track;
   }).join('');
   return `<button type="button" data-expense-day="${row.day}" ${chartValues(row,shown)} aria-label="${h(label+' · 지출 열기')}" title="${h(label)}">
    ${combined?`<span class="expense-column-pair">${tracks}</span>`:tracks}
    <span class="expense-column-date">${h(row.day===0?row.name:row.name.slice(3))}</span>
   </button>`;
  }).join('');
  return `<div class="expense-chart-scroll" tabindex="0" role="region" aria-label="날짜별 지출 그래프 · 좌우로 스크롤"><div class="expense-day-chart${combined?' expense-day-chart-combined':''}">${columns}</div></div>`;
 }
 function chartValues(row,shown){
  return shown.length===2?`data-chart-jpy="${row.values.JPY}" data-chart-krw="${row.values.KRW}"`:`data-chart-value="${row.values[shown[0]]}"`;
 }
 function categoryChart(rows,shown,percent){
  const combined=shown.length===2;
  return `<ul class="expense-bars">${rows.map(row=>{
   const payment=currency=>{
    const value=row.values[currency];
    return {
     track:`<div class="expense-bar-track" aria-hidden="true"><span class="expense-color-${row.index}" style="width:${percent(value,currency)}%"></span></div>`,
     amount:`<strong>${h(number(value)+unit(currency))}</strong>`
    };
   };
   const name=h(row.name);
   const attributes=`data-chart-category="${name}" ${chartValues(row,shown)}`;
   if(combined){
    const pair=shown.map(currency=>{
     const {amount,track}=payment(currency);
     return `<div class="expense-category-currency" data-currency="${currency}">${amount}${track}</div>`;
    }).join('');
    return `<li ${attributes}><div class="expense-combined-category"><span>${name}</span><div class="expense-category-pair">${pair}</div></div></li>`;
   }
   const {amount,track}=payment(shown[0]);
   return `<li ${attributes}><div class="expense-bar-label"><span><i class="expense-color expense-color-${row.index}" aria-hidden="true"></i>${name}</span>${amount}</div>${track}</li>`;
  }).join('')}</ul>`;
 }
 function chart(items){
  const all=scope==='all',combined=chartCurrency==='both';
  const shown=combined?currencies:[chartCurrency];
  const totals=entries=>TravelAssistantCore.expenses(entries,dayNumber).total;
  const rows=all?days().map(d=>({day:d.n,name:d.date,city:label(d),values:TravelAssistantCore.expenses(items,d.n).daily})):
   TravelAssistantCore.categories.map((name,index)=>({name,index,values:totals(items.filter(e=>e.category===name))}));
  if(all&&items.some(e=>e.day===0))rows.unshift({day:0,name:'출국 전',city:'준비용품',values:totals(items.filter(e=>e.day===0))});
  const largest=Object.fromEntries(shown.map(currency=>[currency,Math.max(0,...rows.map(row=>row.values[currency]))]));
  const percent=(value,currency)=>largest[currency]?Number((value/largest[currency]*100).toFixed(4)):0;
  const labels={both:'JP¥ + 원',JPY:'JP¥',KRW:'원 <small>KRW</small>'};
  const buttons=chartModes.map(mode=>`<button type="button" data-expense-currency="${mode}" aria-pressed="${mode===chartCurrency}">${labels[mode]}</button>`).join('');
  const controls=`<div class="expense-chart-toolbar"><h3 id="expenseChartTitle">${all?'날짜별 지출':'항목별 지출'}</h3><div class="expense-currencies" role="group" aria-label="그래프 통화">${buttons}</div></div>`;
  const legend=combined?shown.map(currency=>`<span class="expense-chart-key" data-currency="${currency}">최대 ${h(number(largest[currency])+unit(currency))}</span>`).join(''):
   `<span>${chartCurrency==='JPY'?'JP¥':'KRW'} 기준</span><span>${largest[chartCurrency]?'최대 '+h(number(largest[chartCurrency])+unit(chartCurrency)):'아직 기록된 지출이 없어요'}</span>`;
  const bars=all?dateChart(rows,shown,percent):categoryChart(rows,shown,percent);
  const footnote=[combined&&'막대는 통화별 최댓값을 기준으로 표시해요.',all&&'날짜를 누르면 해당 지출을 볼 수 있어요.'].filter(Boolean).join(' ');
  return `<section class="expense-section expense-chart" aria-labelledby="expenseChartTitle">${controls}<div class="expense-chart-meta">${legend}</div>${bars}${footnote?`<p class="expense-footnote">${footnote}</p>`:''}</section>`;
 }
 function entries(items){
  const title=scope==='all'?'전체 지출 내역':scope==='prep'?'준비용품 지출 내역':'이 날짜의 지출 내역';
  return `<section class="expense-section"><h3>${title} <span>${items.length}건</span></h3>${items.length?'<ul class="expense-entry-list">'+items.slice().reverse().map(e=>{
   const date=e.allocation?TripData.date(e.allocation.startDay)+' → '+TripData.date(e.allocation.endDay)+' · '+(e.allocation.endDay-e.allocation.startDay)+'박 · 총 '+number(e.paymentAmount??e.amount)+unit(e.currency)+(scope==='all'?'':' 중 오늘 배분액'):expenseDate(e.day);
   const name=h(e.memo||e.category),id=h(e.id),confirming=pendingDeleteId===e.id;
   const confirmation=confirming?`<div class="expense-delete-confirmation"><p>${e.allocation?'숙박비 전체 결제를 삭제할까요?':'이 지출을 삭제할까요?'}</p><button type="button" data-cancel-expense-delete>취소</button><button type="button" data-confirm-expense-delete="${id}" aria-label="${name} 지출 삭제 확인">삭제</button></div>`:'';
   return `<li${confirming?' class="is-confirming"':''}><span><strong>${h(e.category)}</strong>${typeof e.memo==='string'&&e.memo.trim()?`<small class="expense-entry-memo">${h(e.memo.slice(0,200))}</small>`:''}<small>${h(date)}${e.tripPayment?' · 사전 결제':''}</small></span><b>${h((e.approximate?'약 ':'')+number(e.amount)+unit(e.currency))}</b><div class="expense-entry-actions"><button type="button" data-edit-expense="${id}" aria-label="${name} 지출 수정">수정</button><button type="button" data-delete-expense="${id}" aria-label="${name} 지출 삭제" aria-expanded="${confirming}">삭제</button></div>${confirmation}</li>`;
  }).join('')+'</ul>':'<div class="expense-empty">아직 기록한 지출이 없어요.</div>'}</section>`;
 }
 function stayFields(reset=false){
  const linked=editingEntry?.itinerary&&!editingEntry.allocation;
  const prep=preparing(),enabled=!prep&&$('#expenseCategory').value==='숙박비'&&!linked;
  $('#expenseAmount').min=!enabled&&(linked||editingEntry?.prepaidSourceId)?'0':'1';$('#expenseStayRange').hidden=!enabled;
  for(const id of ['expenseStayStart','expenseStayEnd'])$('#'+id).disabled=!enabled;
  if(reset){const n=entryDayNumber??dayNumber;$('#expenseStayStart').value=String(n);$('#expenseStayEnd').value=String(n+1);}
  $('#expenseEntryDayField').hidden=prep||enabled||!!linked;
  $('#expenseCategoryField').hidden=prep;
  const nights=Number($('#expenseStayEnd').value)-Number($('#expenseStayStart').value);
  $('#expenseStayHint').textContent=nights>0?nights+'박 · 결제는 한 건으로 기록하고 여행 날짜별로 나눠 표시해요.':'체크인 다음 날짜부터 체크아웃을 선택하세요.';
 }
 function resetEditor(){editingEntry=null;entryDayNumber=null;$('#expenseAmount').value='';$('#expenseMemo').value='';$('#expenseCurrency').value=chosenEntryCurrency||(scope==='prep'?'KRW':'JPY');stayFields(true);}
 function deleteStatus(message=''){
  const status=$('#expenseDeleteStatus');
  status.textContent=message;
  status.hidden=!message;
 }
 function resetDeletion(){pendingDeleteId=null;deleteStatus();}
 function focusDeleteButton(id){
  const button=id&&$(`[data-delete-expense="${CSS.escape(id)}"]`);
  (button||$('[data-expense-scope][aria-selected="true"]'))?.focus({preventScroll:true});
 }
 function confirmDeletion(button){
  const id=button.dataset.confirmExpenseDelete;
  if(pendingDeleteId!==id)return;
  const entry=tripCosts(api.personal()).items.find(item=>item.id===id);
  if(!entry){
   pendingDeleteId=null;
   render();
   deleteStatus('이 지출은 이미 삭제되었어요.');
   focusDeleteButton();
   return;
  }
  const row=button.closest('li');
  const nextId=(row.nextElementSibling||row.previousElementSibling)?.querySelector('[data-delete-expense]')?.dataset.deleteExpense;
  const saved=TravelAssistant.updatePersonal(p=>TravelAssistantCore.deleteExpense(p,entry),{rollbackOnFailure:true});
  if(!saved){deleteStatus('삭제를 저장하지 못했어요. 다시 시도해 주세요.');return;}
  pendingDeleteId=null;
  if(editingEntry?.id===id){resetEditor();$('#expenseStatus').textContent='';}
  render();
  deleteStatus((entry.memo||entry.category)+' 지출을 삭제했어요.');
  focusDeleteButton(nextId);
 }
 function changeScope(next){
  const previous=scope;
  scope=next;
  resetDeletion();
  if(previous!==next&&(editingEntry||(previous==='prep')!==(next==='prep'))){
   resetEditor();
   $('#expenseStatus').textContent='';
  }
  render();
  $('#kisekiCostsDialog .cc-dialog-body').scrollTop=0;
 }
 function editEntry(id){
  const e=tripCosts(api.personal()).items.find(x=>x.id===id);
  if(!e)return;
  resetDeletion();
  editingEntry=e;
  entryDayNumber=e.day||null;
  $('#expenseAmount').value=String(e.amount);$('#expenseCurrency').value=e.currency;
  if(e.day!==0)$('#expenseCategory').value=e.category;
  $('#expenseMemo').value=e.memo||'';
  if(e.day!==0){$('#expenseStayStart').value=String(e.allocation?.startDay||e.day);$('#expenseStayEnd').value=String(e.allocation?.endDay||e.day+1);}
  render();$('#expenseStatus').textContent='';$('#expenseAmount').focus();
 }
 function render(){
  if(!api)return;
  const d=day(),p=api.personal(),all=scope==='all',prep=scope==='prep';
  const allItems=accumulated(p),items=all?allItems:TravelAssistantCore.dayExpenses(allItems,prep?0:d.n);
  const dateOptions=days().map(date=>`<option value="${date.n}">${h(date.date+' · '+label(date))}</option>`).join('');
  $('#expenseDate').innerHTML=dateOptions;$('#expenseEntryDay').innerHTML=dateOptions;$('#expenseDate').value=String(d.n);$('#expensePrev').disabled=d.n===days()[0].n;$('#expenseNext').disabled=d.n===days().at(-1).n;$('#expenseDateNav').hidden=scope!=='day';
  for(const tab of document.querySelectorAll('[data-expense-scope]')){const on=tab.dataset.expenseScope===scope;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;}
  $('#expenseViewTitle').textContent=all?'전체 경비':prep?'출국 전 준비용품':`${d.date} · ${label(d)} 경비`;
  $('#expenseVariant').textContent=scope==='day'?variant(d).label||variant(d).title||'선택한 일정':'';
  $('#expenseEditorShortcut').hidden=!all;
  const prepEditor=preparing(),entryDay=days().find(date=>date.n===entryDayNumber)||d;
  $('#expenseEditorTitle').textContent=editingEntry?'지출 수정':'지출 추가';
  $('#kisekiRecordExpense').textContent=editingEntry?'수정 저장':prepEditor?'준비용품 지출 기록':'이 날짜에 기록';
  $('#expenseEditCancel').hidden=!editingEntry;
  $('#expenseEntryHelp').textContent=prepEditor?'여행 전에 산 준비용품을 결제한 통화로 기록해요.':'항공료·숙박비·선박료는 실제 이용하는 여행 날짜에 기록해요.';
  $('#expenseMemo').placeholder=prepEditor?'예: eSIM, 멀티 어댑터':'예: 항공권, 호텔 잔금';
  const editor=$('#expenseEditor'),summary=$('#kisekiCostSummary');
  if(all&&editor.nextElementSibling===summary)summary.after(editor);
  if(!all&&summary.nextElementSibling===editor)summary.before(editor);
  // Clear the inactive panel too: chart controls/labels keep unique IDs when switching tabs.
  const panels={day:$('#expenseDailyBody'),all:$('#expenseOverviewBody'),prep:$('#expensePrepBody')};
  for(const [key,panel] of Object.entries(panels)){panel.hidden=key!==scope;panel.replaceChildren();}
  const exchange=api.app.state.data.priceDisplay;
  const basis=exchange&&items.some(entry=>entry.approximate)?`<p class="expense-footnote">사전 결제 환산 기준 ${h(exchange.date)} ECB · 100엔 = ${h((exchange.krwPerJpy*100).toFixed(2))}원</p>`:'';
  panels[scope].innerHTML=cards(p,items,allItems)+(prep?'':chart(items))+entries(items)+basis;
  $('#expenseEntryDate').textContent=prepEditor?'출국 전':entryDay.date+' · '+label(entryDay);$('#expenseEntryDay').value=String(entryDay.n);$('#expenseBudgetBox').hidden=!all;stayFields();
 }
 function open(){dayNumber=api.context().day.n;scope='day';resetEditor();resetDeletion();const items=TravelAssistantCore.dayExpenses(accumulated(api.personal()),dayNumber);chartCurrency=chosenChartCurrency||(items.some(e=>e.currency==='KRW')&&!items.some(e=>e.currency==='JPY')?'KRW':'JPY');$('#expenseStatus').textContent='';$('#expenseBudgetJPY').value=api.personal().budget.JPY||0;$('#expenseBudgetKRW').value=api.personal().budget.KRW||0;render();RouteUI.showDialog($('#kisekiCostsDialog'));$('#kisekiCostsDialog .cc-dialog-body').scrollTop=0;}
 function init(value){if(api)return;api=value;
  document.body.insertAdjacentHTML('beforeend',`
   <dialog id="kisekiCostsDialog" class="cc-dialog expense-dialog" aria-labelledby="kisekiCostsTitle">
    <header><h2 id="kisekiCostsTitle">여행 경비</h2><button type="button" id="expenseClose" data-kiseki-close="kisekiCostsDialog" aria-label="경비 창 닫기">×</button></header>
    <div class="expense-toolbar">
     <div class="expense-tabs" role="tablist" aria-label="경비 보기">
      <button type="button" id="expenseDayTab" role="tab" aria-controls="expenseDailyBody" data-expense-scope="day">날짜별 경비</button>
      <button type="button" id="expenseAllTab" role="tab" aria-controls="expenseOverviewBody" data-expense-scope="all">전체 경비</button>
      <button type="button" id="expensePrepTab" role="tab" aria-controls="expensePrepBody" data-expense-scope="prep">준비용품</button>
     </div>
     <div id="expenseDateNav" class="expense-date-nav">
      <button type="button" id="expensePrev" aria-label="이전 날짜 경비">‹</button>
      <label><span class="cc-sr">경비 날짜</span><select id="expenseDate" aria-label="경비 날짜"></select></label>
      <button type="button" id="expenseNext" aria-label="다음 날짜 경비">›</button>
     </div>
    </div>
    <p id="expenseDeleteStatus" role="status" hidden></p>
    <div class="cc-dialog-body">
     <div class="expense-heading"><div><h3 id="expenseViewTitle"></h3><p id="expenseVariant"></p></div><button type="button" id="expenseEditorShortcut" hidden>지출 추가</button></div>
     <section id="expenseEditor" class="expense-section expense-editor">
      <h3><span id="expenseEditorTitle">지출 추가</span> <small id="expenseEntryDate"></small></h3>
      <p id="expenseEntryHelp" class="expense-entry-help"></p>
      <form id="expenseAddForm">
       <label id="expenseEntryDayField" class="expense-entry-day" hidden>연결할 여행 날짜<select id="expenseEntryDay"></select></label>
       <label class="expense-amount-field">금액<input id="expenseAmount" type="number" min="1" max="100000000" step="1" inputmode="numeric" placeholder="예: 1200" required></label>
       <label>통화<select id="expenseCurrency"><option value="JPY">엔 (JPY)</option><option value="KRW">원 (KRW)</option></select></label>
       <label id="expenseCategoryField">분류<select id="expenseCategory">${TravelAssistantCore.categories.map(c=>`<option>${h(c)}</option>`).join('')}</select></label>
       <div id="expenseStayRange" class="expense-stay-range" hidden>
        <label>체크인<select id="expenseStayStart">${days().map(d=>`<option value="${d.n}">${h(d.date)}</option>`).join('')}</select></label>
        <label>체크아웃<select id="expenseStayEnd">${Array.from({length:days().length-1},(_,i)=>i+2).map(n=>`<option value="${n}">${h(TripData.date(n).slice(5).replace('-','/'))}</option>`).join('')}</select></label>
        <p id="expenseStayHint"></p>
       </div>
       <label class="expense-memo-field">메모 (선택 · 200자)<input id="expenseMemo" type="text" maxlength="200" autocomplete="off"></label>
       <button type="submit" id="kisekiRecordExpense">이 날짜에 기록</button>
       <button type="button" id="expenseEditCancel" hidden>수정 취소</button>
      </form>
      <p id="expenseStatus" role="status" aria-live="polite"></p>
     </section>
     <div id="kisekiCostSummary">
      <div id="expenseDailyBody" role="tabpanel" aria-labelledby="expenseDayTab"></div>
      <div id="expenseOverviewBody" role="tabpanel" aria-labelledby="expenseAllTab" hidden></div>
      <div id="expensePrepBody" role="tabpanel" aria-labelledby="expensePrepTab" hidden></div>
     </div>
     <section id="expenseBudgetBox" class="expense-section expense-editor" hidden>
      <h3>여행 전체 예산</h3>
      <form id="expenseBudgetForm">
       <label>엔화 예산<input id="expenseBudgetJPY" type="number" min="0" max="100000000" step="1" inputmode="numeric" required></label>
       <label>원화 예산<input id="expenseBudgetKRW" type="number" min="0" max="100000000" step="1" inputmode="numeric" required></label>
       <button type="submit">예산 저장</button>
      </form>
     </section>
     <p class="expense-footnote">직접 입력한 지출은 로그인 시 계정에 동기화해요.</p>
    </div>
   </dialog>`);
  $('#expenseClose').onclick=()=>{$('#kisekiCostsDialog').close();RouteUI.release($('#kisekiCostsDialog'));};
  $('#expenseEditorShortcut').onclick=()=>{if(editingEntry){resetEditor();$('#expenseStatus').textContent='';render();}$('#expenseEditor').scrollIntoView({block:'start'});$('#expenseAmount').focus({preventScroll:true});};
  $('#expenseCategory').onchange=()=>stayFields(true);$('#expenseStayStart').onchange=()=>{if(Number($('#expenseStayEnd').value)<=Number($('#expenseStayStart').value))$('#expenseStayEnd').value=String(Number($('#expenseStayStart').value)+1);stayFields();};$('#expenseStayEnd').onchange=()=>stayFields();$('#expenseEditCancel').onclick=()=>{resetEditor();$('#expenseStatus').textContent='';render();};
  $('#expenseEntryDay').onchange=e=>{entryDayNumber=Number(e.target.value);$('#expenseStatus').textContent='';render();};
  $('#expenseCurrency').onchange=e=>{chosenEntryCurrency=e.target.value;rememberCurrency(entryCurrencyKey,chosenEntryCurrency);};
  $('#expenseDate').onchange=e=>{dayNumber=Number(e.target.value);resetEditor();resetDeletion();$('#expenseStatus').textContent='';render();};for(const[id,delta]of [['expensePrev',-1],['expenseNext',1]])$('#'+id).onclick=()=>{dayNumber+=delta;resetEditor();resetDeletion();$('#expenseStatus').textContent='';render();};
  $('#kisekiCostsDialog').addEventListener('click',e=>{
   const edit=e.target.closest('[data-edit-expense]');if(edit){editEntry(edit.dataset.editExpense);return;}
   const confirm=e.target.closest('[data-confirm-expense-delete]');if(confirm){confirmDeletion(confirm);return;}
   const remove=e.target.closest('[data-delete-expense]'),cancel=e.target.closest('[data-cancel-expense-delete]');
   if(remove||cancel){
    const id=remove?.dataset.deleteExpense||pendingDeleteId;
    pendingDeleteId=id===pendingDeleteId?null:id;
    deleteStatus();
    render();
    if(pendingDeleteId)$('[data-cancel-expense-delete]')?.focus({preventScroll:true});
    else focusDeleteButton(id);
    return;
   }
   const tab=e.target.closest('[data-expense-scope]'),date=e.target.closest('[data-expense-day]'),currency=e.target.closest('[data-expense-currency]');
   if(tab&&scope!==tab.dataset.expenseScope)changeScope(tab.dataset.expenseScope);
   if(date){
    const selected=Number(date.dataset.expenseDay);
    if(selected===0){changeScope('prep');$('#expensePrepTab').focus({preventScroll:true});}
    else{dayNumber=selected;resetEditor();changeScope('day');$('#expenseDate').focus({preventScroll:true});}
   }
   if(currency){
    chosenChartCurrency=chartCurrency=currency.dataset.expenseCurrency;
    rememberCurrency(chartCurrencyKey,chartCurrency);
    render();
    $(`[data-expense-currency="${chartCurrency}"]`).focus({preventScroll:true});
   }
  });
  $('#kisekiCostsDialog').addEventListener('focusin',e=>{if(e.target.matches('[data-expense-day]'))e.target.scrollIntoView({block:'nearest',inline:'nearest'});});
  const tabs=[...document.querySelectorAll('[data-expense-scope]')];
  for(const [index,tab] of tabs.entries())tab.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
   changeScope(tabs[next].dataset.expenseScope);
   tabs[next].focus({preventScroll:true});
  };
  $('#expenseAddForm').onsubmit=e=>{
   e.preventDefault();
   try{
    const currency=$('#expenseCurrency').value,amount=$('#expenseAmount').value;
    const prep=preparing();
    const category=prep?TravelAssistantCore.preparationCategory:$('#expenseCategory').value,memo=$('#expenseMemo').value;
    let entry;
    const saved=TravelAssistant.updatePersonal(p=>{
     const old=editingEntry&&tripCosts(p).items.find(item=>item.id===editingEntry.id);
     if(editingEntry&&!old)throw Error('이 지출은 다른 곳에서 변경됐어요. 다시 열어 확인하세요.');
     if(old?.itinerary&&!old.allocation&&!old.prepaidSourceId){
      p.expenses=TravelAssistantCore.itineraryExpense(p.expenses,{day:old.day,...old.itinerary},currency,amount,category,memo);
      entry=p.expenses.at(-1);
      return;
     }
     const index=old?p.expenses.findIndex(item=>item.id===old.id):-1;
     entry=category==='숙박비'&&(!old?.itinerary||old.allocation)
      ?TravelAssistantCore.lodgingExpense(Number($('#expenseStayStart').value),Number($('#expenseStayEnd').value),currency,amount,memo)
      :TravelAssistantCore.expense(prep?0:(entryDayNumber??dayNumber),currency,amount,category,memo,!!old?.prepaidSourceId);
     if(old){entry.id=old.prepaidSourceId||old.id;if(old.itinerary)entry.itinerary=old.itinerary;}
     if(index>=0)p.expenses[index]=entry;
     else p.expenses.push(entry);
    });
    if(!chosenChartCurrency&&!prep)chartCurrency=entry.currency;
    if(scope==='day'&&!prep&&!TravelAssistantCore.dayExpenses([entry],dayNumber).length)dayNumber=entry.day;
    if(saved!==false)resetEditor();
    else editingEntry=entry;
    render();
    const range=entry.allocation,label=range?TripData.date(range.startDay)+' → '+TripData.date(range.endDay)+' 숙박 총액':prep?'출국 전 준비용품':expenseDate(entry.day)+'에';
    $('#expenseStatus').textContent=saved===false?'기기 저장에 실패했어요. 현재 화면에만 반영됐으니 새로고침 전에 저장 공간을 확인하세요.':label+' '+number(entry.amount)+unit(entry.currency)+' 기록했어요.';
   }catch(error){$('#expenseStatus').textContent=error.message;}
  };
  $('#expenseBudgetForm').onsubmit=e=>{e.preventDefault();const values=[$('#expenseBudgetJPY').value,$('#expenseBudgetKRW').value].map(Number);if(!values.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000))return;const saved=TravelAssistant.updatePersonal(p=>p.budget={JPY:values[0],KRW:values[1]});render();$('#expenseStatus').textContent=saved===false?'기기 저장 실패 · 새로고침 전에 저장 공간을 확인하세요.':'전체 여행 예산을 저장했어요.';};
  window.addEventListener('routebook:personal-change',()=>{if($('#kisekiCostsDialog').open)render();});
 }
 window.ExpenseUI={init,open,clearDrafts:()=>{if(!api)return;resetEditor();resetDeletion();$('#expenseBudgetJPY').value='';$('#expenseBudgetKRW').value='';$('#expenseStatus').textContent='';if($('#kisekiCostsDialog').open){$('#kisekiCostsDialog').close();RouteUI.release($('#kisekiCostsDialog'));}}};
})();
