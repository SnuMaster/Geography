'use strict';
// Actual recorded expenses, grouped by date/category without mixing currencies.
(function(){
 const $=s=>document.querySelector(s),h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const currencies=['JPY','KRW'],unit=c=>c==='JPY'?'엔':'원',number=n=>Number(n||0).toLocaleString('ko-KR');
 let api,dayNumber=1,scope='day',chartCurrency='JPY',editingId=null;
 const days=()=>api.app.state.data.days,day=()=>days().find(d=>d.n===dayNumber)||days()[0];
 function variant(d){return d.variants.find(v=>v.id===JourneyState.chosen(d,api.app.state.selectedVariantByDay))||d.variants[0];}
 function label(d){return MapPlan.label(d,variant(d)).city;}
 function money(values,empty='0엔'){return currencies.filter(c=>values[c]).map(c=>number(values[c])+unit(c)).join(' · ')||empty;}
 function actualFor(items){return TravelAssistantCore.expenses(items,dayNumber,api.personal().budget);}
 function accumulated(p){const {data,routeData}=api.app.state,{items,estimates}=TravelAssistantCore.tripExpenses(data,routeData,p.expenses,d=>variant(d).id);const display=entry=>CurrencyDisplay.expense(entry,data.priceDisplay);return {items:items.map(display),estimates:estimates.map(display)};}
 function remaining(p,items){const left=actualFor(items).remaining;return currencies.filter(c=>p.budget[c]>0).map(c=>number(left[c])+unit(c)).join(' · ')||'예산 미설정';}
 function cards(p,items,allItems){
  return `<div class="expense-cards"><article class="expense-actual-card"><small>실제 쓴 돈</small><strong data-expense-actual>${h(money(actualFor(items).total))}</strong><span>${scope==='all'?days().length+'일 전체':'선택한 날짜'} · 결제액과 입력한 지출 합계</span></article><article><small>지출 기록</small><strong>${items.length}<em>건</em></strong><span>${items.length?'기기 저장 · 로그인 시 계정 동기화':'위에서 쓴 돈을 기록해 보세요'}</span></article>${scope==='all'?`<article><small>전체 예산 잔액</small><strong>${h(remaining(p,allItems))}</strong><span>직접 설정한 예산에서 실제 지출을 뺀 금액</span></article>`:''}</div>`;
 }
 function chart(items){
  const all=scope==='all',c=chartCurrency,u=unit(c),filtered=items.filter(e=>e.currency===c),sum=group=>TravelAssistantCore.expenses(filtered.filter(group),dayNumber).total[c];
  const rows=all?days().map(d=>({day:d.n,name:d.date,city:label(d),value:TravelAssistantCore.expenses(filtered,d.n).daily[c]})):TravelAssistantCore.categories.map((category,index)=>({name:category,index,value:sum(e=>e.category===category)}));
  const largest=Math.max(0,...rows.map(r=>r.value)),percent=value=>largest?Number((value/largest*100).toFixed(4)):0;
  const controls=`<div class="expense-chart-toolbar"><h3 id="expenseChartTitle">${all?'날짜별 지출':'항목별 지출'}</h3><div class="expense-currencies" role="group" aria-label="그래프 통화">${currencies.map(currency=>`<button type="button" data-expense-currency="${currency}" aria-pressed="${currency===c}">${currency==='JPY'?'JP¥':'원'}${currency==='KRW'?' <small>KRW</small>':''}</button>`).join('')}</div></div>`;
  const bars=all?`<div class="expense-chart-scroll" tabindex="0" role="region" aria-label="${days().length}일 날짜별 ${u} 지출 그래프 · 좌우로 스크롤"><div class="expense-day-chart">${rows.map(r=>`<button type="button" data-expense-day="${r.day}" data-chart-value="${r.value}" aria-label="${h(r.name+' · '+r.city+' · '+(r.value?number(r.value)+u:'지출 기록 없음')+' · 날짜 열기')}" title="${h(r.name+' · '+r.city)}"><span class="expense-column-amount">${r.value?h(number(r.value)):'—'}</span><span class="expense-column-track" aria-hidden="true"><span style="height:${percent(r.value)}%"></span></span><span class="expense-column-date">${h(r.name.slice(3))}</span></button>`).join('')}</div></div>`:`<ul class="expense-bars">${rows.map(r=>`<li data-chart-category="${h(r.name)}" data-chart-value="${r.value}"><div class="expense-bar-label"><span><i class="expense-color expense-color-${r.index}" aria-hidden="true"></i>${h(r.name)}</span><strong>${h(number(r.value)+u)}</strong></div><div class="expense-bar-track" aria-hidden="true"><span class="expense-color-${r.index}" style="width:${percent(r.value)}%"></span></div></li>`).join('')}</ul>`;
  return `<section class="expense-section expense-chart" aria-labelledby="expenseChartTitle">${controls}<div class="expense-chart-meta"><span>${h(c==='JPY'?'JP¥':'KRW')} 기준</span><span>${largest?'최대 '+h(number(largest)+u):'아직 기록된 지출이 없어요'}</span></div>${bars}<p class="expense-footnote">${all?'막대를 누르면 해당 날짜의 지출을 볼 수 있어요. 좌우로 넘겨 모든 날짜를 확인하세요.':'기록한 실제 지출만 표시해요.'} 엔화·원화는 각 통화 버튼으로 따로 확인하세요.</p></section>`;
 }
 function entries(items){return `<section class="expense-section"><h3>${scope==='all'?'전체 지출 내역':'이 날짜의 지출 내역'} <span>${items.length}건</span></h3>${items.length?'<ul class="expense-entry-list">'+items.slice().reverse().map(e=>`<li><span><strong>${h(e.category)}</strong>${typeof e.memo==='string'&&e.memo.trim()?`<small class="expense-entry-memo">${h(e.memo.slice(0,200))}</small>`:''}<small>${e.allocation?h(TripData.date(e.allocation.startDay)+' → '+TripData.date(e.allocation.endDay)+' · '+(e.allocation.endDay-e.allocation.startDay)+'박 · 총 '+number(e.paymentAmount??e.amount)+unit(e.currency)+(scope==='all'?'':' 중 오늘 배분액')):h(TripData.date(e.day))}</small></span><b>${h((e.approximate?'약 ':'')+number(e.amount)+unit(e.currency))}</b>${e.tripPayment?'<small>사전 결제</small>':`<button type="button" data-edit-expense="${h(e.id)}" aria-label="${h((e.memo||e.category)+' 지출 수정')}">수정</button>`}</li>`).join('')+'</ul>':'<div class="expense-empty">아직 기록한 지출이 없어요.<br>위에서 이 날짜에 쓴 돈을 추가해 보세요.</div>'}</section>`;}
 function estimates(rows){
  return rows.length?`<section class="expense-section"><h3>발권 전 참고 경비</h3><ul class="expense-entry-list">${rows.map(row=>`<li><span><strong>${h(row.memo)}</strong><small>${h(TripData.date(row.day))} · 예매 시 최종 운임 확인</small></span><b>${h((row.approximate?'약 ':'')+number(row.amount)+unit(row.currency))}</b></li>`).join('')}</ul></section>`:'';
 }
 function stayFields(reset=false){
  const entry=editingId&&api.personal().expenses.find(item=>item.id===editingId);
  const linked=entry?.itinerary&&!entry.allocation;
  const enabled=$('#expenseCategory').value==='숙박비'&&!linked;
  $('#expenseAmount').min=linked?'0':'1';$('#expenseStayRange').hidden=!enabled;
  for(const id of ['expenseStayStart','expenseStayEnd'])$('#'+id).disabled=!enabled;
  if(reset){$('#expenseStayStart').value=String(dayNumber);$('#expenseStayEnd').value=String(dayNumber+1);}
  $('#expenseEntryDayField').hidden=enabled||!!linked;
  const nights=Number($('#expenseStayEnd').value)-Number($('#expenseStayStart').value);
  $('#expenseStayHint').textContent=nights>0?nights+'박 · 결제는 한 건으로 기록하고 여행 날짜별로 나눠 표시해요.':'체크인 다음 날짜부터 체크아웃을 선택하세요.';
 }
 function resetEditor(){editingId=null;$('#expenseAmount').value='';$('#expenseMemo').value='';$('#expenseEditorTitle').textContent='지출 추가';$('#kisekiRecordExpense').textContent='이 날짜에 기록';$('#expenseEditCancel').hidden=true;stayFields(true);}
 function editEntry(id){const e=api.personal().expenses.find(x=>x.id===id);if(!e)return;editingId=id;dayNumber=e.day;$('#expenseAmount').value=String(e.amount);$('#expenseCurrency').value=e.currency;$('#expenseCategory').value=e.category;$('#expenseMemo').value=e.memo||'';$('#expenseEditorTitle').textContent='지출 수정';$('#kisekiRecordExpense').textContent='수정 저장';$('#expenseEditCancel').hidden=false;render();$('#expenseStayStart').value=String(e.allocation?.startDay||e.day);$('#expenseStayEnd').value=String(e.allocation?.endDay||e.day+1);stayFields();$('#expenseStatus').textContent='';$('#expenseAmount').focus();}
 function render(){
  if(!api)return;const d=day(),p=api.personal(),all=scope==='all',{items:allItems,estimates:reference}=accumulated(p),items=all?allItems:TravelAssistantCore.dayExpenses(allItems,d.n);
  const dateOptions=days().map(date=>`<option value="${date.n}">${h(date.date+' · '+label(date))}</option>`).join('');
  $('#expenseDate').innerHTML=dateOptions;$('#expenseEntryDay').innerHTML=dateOptions;$('#expenseDate').value=String(d.n);$('#expensePrev').disabled=d.n===days()[0].n;$('#expenseNext').disabled=d.n===days().at(-1).n;$('#expenseDateNav').hidden=all;
  for(const tab of document.querySelectorAll('[data-expense-scope]')){const on=tab.dataset.expenseScope===scope;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;}
  $('#expenseViewTitle').textContent=all?days().length+'일 전체 경비':`${d.date} · ${label(d)} 경비`;$('#expenseVariant').textContent=all?'여행 중 기록한 실제 지출을 한눈에':variant(d).label||variant(d).title||'선택한 일정';
  $('#expenseDailyBody').hidden=all;$('#expenseOverviewBody').hidden=!all;
  // Clear the inactive panel too: chart controls/labels keep unique IDs when switching tabs.
  $('#expenseDailyBody').replaceChildren();$('#expenseOverviewBody').replaceChildren();
  const exchange=api.app.state.data.priceDisplay;
  const basis=exchange?`<p class="expense-footnote">엔화 환산 기준 ${h(exchange.date)} ECB · 100엔 = ${h((exchange.krwPerJpy*100).toFixed(2))}원</p>`:'';
  $(all?'#expenseOverviewBody':'#expenseDailyBody').innerHTML=cards(p,items,allItems)+chart(items)+entries(items)+estimates(reference.filter(row=>all||row.day===d.n))+basis;$('#expenseEntryDate').textContent=d.date+' · '+label(d);$('#expenseEntryDay').value=String(d.n);$('#expenseBudgetBox').hidden=!all;stayFields();
 }
 function open(){dayNumber=api.context().day.n;scope='day';resetEditor();const items=TravelAssistantCore.dayExpenses(accumulated(api.personal()).items,dayNumber);chartCurrency=items.some(e=>e.currency==='JPY')||!items.some(e=>e.currency==='KRW')?'JPY':'KRW';$('#expenseStatus').textContent='';$('#expenseBudgetJPY').value=api.personal().budget.JPY||0;$('#expenseBudgetKRW').value=api.personal().budget.KRW||0;render();RouteUI.showDialog($('#kisekiCostsDialog'));}
 function init(value){if(api)return;api=value;
  document.body.insertAdjacentHTML('beforeend',`<dialog id="kisekiCostsDialog" class="cc-dialog expense-dialog" aria-labelledby="kisekiCostsTitle"><header><div><small>KISEKI · TRAVEL EXPENSES</small><h2 id="kisekiCostsTitle">날짜별 여행 경비</h2></div><button type="button" id="expenseClose" data-kiseki-close="kisekiCostsDialog" aria-label="경비 창 닫기">×</button></header><div class="cc-dialog-body"><div class="expense-toolbar"><div class="expense-tabs" role="tablist" aria-label="경비 보기"><button type="button" id="expenseDayTab" role="tab" aria-controls="expenseDailyBody" data-expense-scope="day">날짜별 경비</button><button type="button" id="expenseAllTab" role="tab" aria-controls="expenseOverviewBody" data-expense-scope="all">전체 경비</button></div><div id="expenseDateNav" class="expense-date-nav"><button type="button" id="expensePrev" aria-label="이전 날짜 경비">‹</button><label><span class="cc-sr">경비 날짜</span><select id="expenseDate" aria-label="경비 날짜">${days().map(d=>`<option value="${d.n}">${h(d.date+' · '+label(d))}</option>`).join('')}</select></label><button type="button" id="expenseNext" aria-label="다음 날짜 경비">›</button></div></div><div class="expense-heading"><h3 id="expenseViewTitle"></h3><p id="expenseVariant"></p></div><section id="expenseEditor" class="expense-section expense-editor"><h3><span id="expenseEditorTitle">지출 추가</span> <small id="expenseEntryDate"></small></h3><p class="expense-entry-help">항공료·숙박비·선박료도 분류를 골라 기록하세요. 미리 결제한 비용은 이용할 여행 날짜에 연결해요.</p><form id="expenseAddForm"><label id="expenseEntryDayField" class="expense-entry-day" hidden>연결할 여행 날짜<select id="expenseEntryDay">${days().map(d=>`<option value="${d.n}">${h(d.date+' · '+label(d))}</option>`).join('')}</select></label><label class="expense-amount-field">금액<input id="expenseAmount" type="number" min="1" max="100000000" step="1" inputmode="numeric" placeholder="예: 1200" required></label><label>통화<select id="expenseCurrency"><option value="JPY">엔 (JPY)</option><option value="KRW">원 (KRW)</option></select></label><label>분류<select id="expenseCategory">${TravelAssistantCore.categories.map(c=>`<option>${h(c)}</option>`).join('')}</select></label><div id="expenseStayRange" class="expense-stay-range" hidden><label>체크인<select id="expenseStayStart">${days().map(d=>`<option value="${d.n}">${h(d.date)}</option>`).join('')}</select></label><label>체크아웃<select id="expenseStayEnd">${Array.from({length:days().length-1},(_,i)=>i+2).map(n=>`<option value="${n}">${h(TripData.date(n).slice(5).replace('-','/'))}</option>`).join('')}</select></label><p id="expenseStayHint"></p></div><label class="expense-memo-field">메모 (선택 · 200자)<input id="expenseMemo" type="text" maxlength="200" placeholder="예: 항공권 · 호텔 잔금" autocomplete="off"></label><button type="submit" id="kisekiRecordExpense">이 날짜에 기록</button><button type="button" id="expenseEditCancel" hidden>수정 취소</button></form><p id="expenseStatus" role="status" aria-live="polite"></p></section><div id="kisekiCostSummary"><div id="expenseDailyBody" role="tabpanel" aria-labelledby="expenseDayTab"></div><div id="expenseOverviewBody" role="tabpanel" aria-labelledby="expenseAllTab" hidden></div></div><section id="expenseBudgetBox" class="expense-section expense-editor" hidden><h3>여행 전체 예산</h3><form id="expenseBudgetForm"><label>엔화 예산<input id="expenseBudgetJPY" type="number" min="0" max="100000000" step="1" inputmode="numeric" required></label><label>원화 예산<input id="expenseBudgetKRW" type="number" min="0" max="100000000" step="1" inputmode="numeric" required></label><button type="submit">예산 저장</button></form></section><p class="expense-footnote">결제액과 직접 입력한 지출을 함께 표시해요. 직접 입력한 항목은 로그인 시 계정에 동기화해요. 엔화·원화는 합산하거나 자동 환산하지 않아요.</p></div></dialog>`);
  $('#expenseClose').onclick=()=>{$('#kisekiCostsDialog').close();RouteUI.release($('#kisekiCostsDialog'));};
  $('#expenseCategory').onchange=()=>stayFields(true);$('#expenseStayStart').onchange=()=>{if(Number($('#expenseStayEnd').value)<=Number($('#expenseStayStart').value))$('#expenseStayEnd').value=String(Number($('#expenseStayStart').value)+1);stayFields();};$('#expenseStayEnd').onchange=()=>stayFields();$('#expenseEditCancel').onclick=()=>{resetEditor();$('#expenseStatus').textContent='';};
  $('#expenseEntryDay').onchange=e=>{dayNumber=Number(e.target.value);resetEditor();$('#expenseStatus').textContent='';render();};
  $('#expenseDate').onchange=e=>{dayNumber=Number(e.target.value);resetEditor();$('#expenseStatus').textContent='';render();};for(const[id,delta]of [['expensePrev',-1],['expenseNext',1]])$('#'+id).onclick=()=>{dayNumber+=delta;resetEditor();$('#expenseStatus').textContent='';render();};
  $('#kisekiCostsDialog').addEventListener('click',e=>{const edit=e.target.closest('[data-edit-expense]');if(edit){editEntry(edit.dataset.editExpense);return;}const tab=e.target.closest('[data-expense-scope]'),date=e.target.closest('[data-expense-day]'),currency=e.target.closest('[data-expense-currency]');if(tab){scope=tab.dataset.expenseScope;render();}if(date){dayNumber=Number(date.dataset.expenseDay);scope='day';resetEditor();render();$('#expenseDate').focus();}if(currency){chartCurrency=currency.dataset.expenseCurrency;render();$(`[data-expense-currency="${chartCurrency}"]`).focus({preventScroll:true});}});
  $('#kisekiCostsDialog').addEventListener('focusin',e=>{if(e.target.matches('[data-expense-day]'))e.target.scrollIntoView({block:'nearest',inline:'nearest'});});
  for(const tab of document.querySelectorAll('[data-expense-scope]'))tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();scope=e.key==='Home'?'day':e.key==='End'?'all':scope==='day'?'all':'day';render();$(scope==='day'?'#expenseDayTab':'#expenseAllTab').focus();};
  $('#expenseAddForm').onsubmit=e=>{
   e.preventDefault();
   try{
    const currency=$('#expenseCurrency').value,amount=$('#expenseAmount').value;
    const category=$('#expenseCategory').value,memo=$('#expenseMemo').value;
    let entry;
    const saved=TravelAssistant.updatePersonal(p=>{
     const index=editingId?p.expenses.findIndex(item=>item.id===editingId):-1,old=p.expenses[index];
     if(editingId&&!old)throw Error('이 지출은 다른 곳에서 삭제됐어요. 새로 열어 확인하세요.');
     if(old?.itinerary&&!old.allocation){
      p.expenses=TravelAssistantCore.itineraryExpense(p.expenses,{day:old.day,...old.itinerary},currency,amount,category,memo);
      entry=p.expenses.at(-1);
      return;
     }
     entry=category==='숙박비'
      ?TravelAssistantCore.lodgingExpense(Number($('#expenseStayStart').value),Number($('#expenseStayEnd').value),currency,amount,memo)
      :TravelAssistantCore.expense(dayNumber,currency,amount,category,memo);
     if(old){entry.id=old.id;if(old.itinerary)entry.itinerary=old.itinerary;p.expenses[index]=entry;}
     else p.expenses.push(entry);
    });
    const displayed=accumulated(api.personal()).items.find(item=>item.id===entry.id)||entry;
    chartCurrency=displayed.currency;dayNumber=entry.day;
    if(saved!==false)resetEditor();
    else{editingId=entry.id;$('#expenseEditorTitle').textContent='지출 수정';$('#kisekiRecordExpense').textContent='수정 저장';$('#expenseEditCancel').hidden=false;}
    render();
    const range=entry.allocation,label=range?TripData.date(range.startDay)+' → '+TripData.date(range.endDay)+' 숙박 총액':day().date+'에';
    $('#expenseStatus').textContent=saved===false?'기기 저장에 실패했어요. 현재 화면에만 반영됐으니 새로고침 전에 저장 공간을 확인하세요.':label+' '+(displayed.approximate?'약 ':'')+number(displayed.amount)+unit(displayed.currency)+' 기록했어요.';
   }catch(error){$('#expenseStatus').textContent=error.message;}
  };
  $('#expenseBudgetForm').onsubmit=e=>{e.preventDefault();const values=[$('#expenseBudgetJPY').value,$('#expenseBudgetKRW').value].map(Number);if(!values.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000))return;const saved=TravelAssistant.updatePersonal(p=>p.budget={JPY:values[0],KRW:values[1]});render();$('#expenseStatus').textContent=saved===false?'기기 저장 실패 · 새로고침 전에 저장 공간을 확인하세요.':'전체 여행 예산을 저장했어요.';};
  window.addEventListener('routebook:personal-change',()=>{if($('#kisekiCostsDialog').open)render();});
 }
 window.ExpenseUI={init,open,clearDrafts:()=>{if(!api)return;resetEditor();$('#expenseBudgetJPY').value='';$('#expenseBudgetKRW').value='';$('#expenseStatus').textContent='';if($('#kisekiCostsDialog').open){$('#kisekiCostsDialog').close();RouteUI.release($('#kisekiCostsDialog'));}}};
})();
