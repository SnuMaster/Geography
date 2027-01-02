'use strict';
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./currency-display'):root.CurrencyDisplay);if(typeof module==='object'&&module.exports)module.exports=api;else root.FareCore=api;})(globalThis,function(Currency){
 const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const PASS_PRICE=2000;
 function passWindow(pass={}){const startAt=Number.isFinite(pass.startAt)&&Math.abs(pass.startAt)<8.64e15-72*3600000?pass.startAt:null;return {startAt,expiresAt:startAt===null?null:startAt+72*3600000,price:PASS_PRICE,simulation:!!pass.enabled&&startAt===null};}
 function quote(fare,leg={},options={}){
  const f=fare||{},currency=f.currency||null,baseAmount=finite(f.min)?f.min:null,variable=f.status==='variable';
  const subway=(leg.parts||[]).some(p=>/^(TokyoMetro\.|Toei\.)/.test(p.lineId||''));
  const excluded=(leg.parts||[]).some(p=>['flight','ferry','taxi'].includes(p.mode));
  const eligible=currency==='JPY'&&!variable&&!excluded&&subway&&(f.passEligible===true||(finite(f.passExtraMin)&&baseAmount!==null&&f.passExtraMin<baseAmount));
  const pass=options.pass||{enabled:!!options.passEnabled},window=passWindow(pass),day=options.day??leg.dayNumber;
  const simulation=!!pass.enabled&&window.startAt===null;
  // A known ticket-gate time settles whether the 72 hours cover this ride.
  const gateAt=Number.isFinite(leg.gateAt)?leg.gateAt:null,entryAt=gateAt??leg.departureAt;
  const boundaryUncertain=gateAt===null&&window.startAt!==null&&Number.isFinite(leg.arrivalAt)&&Number.isFinite(leg.departureAt)&&((leg.departureAt<window.startAt&&leg.arrivalAt>window.startAt)||(leg.departureAt<window.expiresAt&&leg.arrivalAt>window.expiresAt));
  const inWindow=!boundaryUncertain&&window.startAt!==null&&Number.isFinite(entryAt)&&entryAt>=window.startAt&&entryAt<window.expiresAt;
  const applied=!!pass.enabled&&eligible&&(simulation?(day>=1&&day<=22):inWindow);
  const amount=baseAmount===null?null:applied?(f.passEligible===true?0:f.passExtraMin):baseAmount;
  const prepaid=f.paymentStatus==='prepaid'||f.prepaid===true;
  const status=amount===null?'unknown':prepaid?'prepaid':variable?'range':baseAmount===0?'free':applied&&amount===0?'pass-zero':applied?'pass-partial':'priced';
  return {currency,baseAmount,amount,maxAmount:finite(f.max)?f.max:amount,variable,simulation:applied&&simulation,passEligible:eligible,passUncertain:eligible&&!!pass.enabled&&boundaryUncertain,passApplied:applied,paymentStatus:prepaid?'prepaid':'unconfirmed',status};
 }
 function format(fare,leg,options={}){
  const ticket=fare?.purchase||fare?.purchaseQuote;
  if(ticket)return `${farePartLabel(fare)} · ${Currency.money(ticket.amount,ticket.currency,options.priceDisplay,ticket.keepWon)}`;
  if(fare?.coveredByRoundTrip)return '왕복 결제에 포함';
  if(fare?.displayBlank===true)return '';
  const q=quote(fare,leg,options),unit=q.currency==='KRW'?'원':q.currency==='JPY'?'엔':q.currency?` ${q.currency}`:'';
  if(q.status==='unknown')return '요금 미확인';
  const converted=q.currency==='KRW'&&!!options.priceDisplay;
  const amount=converted?Currency.money(q.amount,q.currency,options.priceDisplay):q.amount.toLocaleString('ko-KR')+unit,prefix=q.simulation?'가상 비교 · ':'';
  if(q.status==='free')return '무료';
  if(q.status==='prepaid')return `선결제 · ${q.baseAmount.toLocaleString('ko-KR')}${unit}`;
  if(q.status==='range')return `${q.amount.toLocaleString('ko-KR')}~${q.maxAmount.toLocaleString('ko-KR')}${unit} 예상`;
  if(q.status==='pass-zero')return prefix+'패스 적용으로 추가부담 0엔';
  if(q.status==='pass-partial')return prefix+`패스 외 ${amount}`;
  if(fare?.status==='publishedTariff')return '공개 운임 · '+amount;
  return (q.passUncertain?'패스 경계 · 승차 시각 확인 필요 · ':'')+(converted?amount:fare?.label||amount);
 }
 function farePartLabel(fare){
  const purchase=fare.purchase;
  if(!purchase)return fare.purchaseQuote?.scope==='express'?'특급권 기록 금액':'승차권 기록 금액';
  return purchase.scope==='express'?'특급권 결제':purchase.roundTrip?'왕복 결제액':'결제액';
 }
 function summarize(legs,options={}){
  const sum={ic:0,paper:0,krw:0,unknown:0,extras:[],prepaid:{JPY:0,KRW:0},variableJPY:{min:0,max:0},variableKRW:{min:0,max:0},passCost:0};
  for(const l of legs){if(!l)continue;const f=l.fare,parts=l.parts||[];
   // The sidebar's Japanese rail subtotal counts each railway OD fare once, including its walking transfers.
   if(options.scope==='japan-rail'&&!japanRail(l))continue;
   const purchase=f?.purchase,estimate=f?.purchaseQuote,ticket=purchase||estimate;
   if(purchase)sum.prepaid[purchase.currency]+=purchase.amount;
   else if(estimate?.currency==='KRW')sum.krw+=estimate.amount;
   else if(estimate?.currency==='JPY'){sum.ic+=estimate.amount;sum.paper+=estimate.amount;}
   if(ticket?.scope==='full'||f?.coveredByRoundTrip)continue;
   // A separately priced express ticket leaves the base operator fare and local rail payable.
   const remaining=ticket?.scope==='express'?f.breakdown.reduce((total,row)=>total+(row.baseIcYen??row.icYen),0):null;
   const difference=remaining===null?0:f.min-remaining;
   const payable=remaining===null?f:{...f,min:remaining,max:remaining,icYen:remaining,
    paperTicketYen:Math.max(0,(f.paperTicketYen??f.min)-difference),
    passExtraMin:finite(f.passExtraMin)?Math.max(0,f.passExtraMin-difference):null};
   const q=quote(payable,l,options);
   if(options.scope!=='japan-rail'&&(l.travel||['selectedQuote','publishedTariff'].includes(f?.status))){sum.extras.push(l);continue;}
   if(q.status==='unknown'||!['JPY','KRW'].includes(q.currency)){sum.unknown++;continue;}
   if(q.status==='prepaid'){sum.prepaid[q.currency]+=q.baseAmount;continue;}
   if(q.variable){const r=sum['variable'+q.currency];r.min+=q.amount;r.max+=q.maxAmount;continue;}
   if(q.currency==='KRW')sum.krw+=q.amount;else{sum.ic+=q.amount;sum.paper+=q.passApplied?q.amount:(payable.paperTicketYen??q.baseAmount);}
  }
  if(options.includePass&&options.pass?.purchased)sum.passCost=PASS_PRICE;
  return sum;
 }
 function totalLabel(summary){
  const won=summary.krw+summary.prepaid.KRW,yen=summary.ic+summary.prepaid.JPY;
  const minimums={KRW:won+summary.variableKRW.min,JPY:yen+summary.variableJPY.min};
  const maximums={KRW:won+summary.variableKRW.max,JPY:yen+summary.variableJPY.max};
  const unknown=summary.unknown?' · 미확인 '+summary.unknown+'구간':'';
  return Currency.total(minimums,maximums)+unknown;
 }
 function japanRail(leg){return leg?.fare?.currency==='JPY'&&leg.parts?.some(p=>['rail','metro'].includes(p.mode))&&leg.parts.every(p=>['rail','metro','walk','transfer'].includes(p.mode)&&(!p.country||p.country==='JP')&&!/^KORAIL[.]/i.test(p.lineId||''));}
 // Keep operator OD fares together: changing trains does not always mean paying a second fare.
 function fareLinesMatch(ids,parts){
  if(!ids)return true;
  // A through ride can use a different line at its endpoint within a single mapped part.
  return parts.every(p=>ids.includes(p.lineId))&&ids.every(id=>parts.some(p=>
   id===p.lineId||id===p.fromStationLineId||id===p.toStationLineId));
 }
 function groupParts(g,parts){const from=g.from||g.from_,candidates=[];for(let a=0;a<parts.length;a++)if(parts[a].from===from)for(let b=a;b<parts.length;b++)if(parts[b].to===g.to){const range=parts.slice(a,b+1);if(fareLinesMatch(g.lineIds,range))candidates.push(range);}return candidates.length===1?candidates[0]:null;}
 function railItems(legs){return legs.flatMap((leg,index)=>{
  if(!japanRail(leg))return [];
  const parts=leg.parts.filter(p=>['rail','metro'].includes(p.mode)),fare=leg.fare,groups=Array.isArray(fare.breakdown)?fare.breakdown:[];
  const split=groups.length>0&&finite(fare.icYen)&&groups.every(g=>finite(g.icYen)&&(!g.currency||g.currency==='JPY')&&groupParts(g,parts))&&groups.reduce((sum,g)=>sum+g.icYen,0)===fare.icYen&&parts.every(p=>groups.filter(g=>groupParts(g,parts).includes(p)).length===1);
  return (split?groups:[{from:parts[0].from,to:parts.at(-1).to,icYen:finite(fare.icYen)?fare.icYen:null,checkedAt:fare.checkedAt}]).map(g=>{
   const services=split?groupParts(g,parts):parts,base=finite(g.baseTicketYen)?'baseTicketYen':'baseIcYen',components=finite(g[base])&&finite(g.reservedSurchargeYen)&&g[base]+g.reservedSurchargeYen===g.icYen?{[base]:g[base],reservedSurchargeYen:g.reservedSurchargeYen}:{};
   return {legIndex:index+1,from:g.from||g.from_,to:g.to,fromJa:g.fromJa,toJa:g.toJa,lines:[...new Set(services.map(p=>p.line).filter(Boolean))],lineIds:[...new Set(services.map(p=>p.lineId).filter(Boolean))],displayBlank:fare.displayBlank===true,icYen:g.icYen,combined:services.length>1,checkedAt:g.checkedAt||fare.checkedAt||null,ticketRequired:g.ticketRequired===true,ticketLabel:g.ticketLabel||'',fareBasis:g.basis||'',sources:(g.sources||fare.sources||[]).map(s=>typeof s==='string'?s:s?.url).filter(s=>{try{return new URL(s).protocol==='https:';}catch{return false;}}),...components};
  });
 });}
 // Match the station board to actual itinerary parts; reverse boards do not inherit a forward fare.
 function boardingFare(leg,profile){const parts=(leg?.parts||[]).filter(p=>['rail','metro'].includes(p.mode)),matches=profile.throughParts||profile.matches||[profile.match||profile],selected=parts.filter(p=>matches.some(m=>m.lineId===p.lineId&&m.from===p.from&&m.to===p.to));if(!selected.length)return null;const rows=railItems([leg]),groups=rows.map(r=>({row:r,parts:groupParts(r,parts)})).filter(g=>g.parts?.some(p=>selected.includes(p)));if(!groups.length||!selected.every(p=>groups.some(g=>g.parts.includes(p)))||groups.some(g=>!finite(g.row.icYen)))return null;const joined=groups.some(g=>g.parts.some(p=>!selected.includes(p)));return {amount:groups.reduce((sum,g)=>sum+g.row.icYen,0),joined,rows:groups.map(g=>g.row),distanceM:selected.every(p=>finite(p.distanceM))?selected.reduce((sum,p)=>sum+p.distanceM,0):null};}
 return Object.freeze({quote,format,farePartLabel,summarize,totalLabel,passWindow,PASS_PRICE,railItems,boardingFare});
});
