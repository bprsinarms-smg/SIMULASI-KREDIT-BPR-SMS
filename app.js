const $=id=>document.getElementById(id);
const fmt=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Math.round(n||0));
const moneyIds=new Set(['principal','adminFee','insurance','prepayAmount','penalty','balloonPayment']);
const parseMoney=value=>Number(String(value??'').replace(/[^0-9-]/g,'')||0);
const num=id=>id==='finalBalloonValue'&&$('finalBalloonEnabled').value==='percent'?Number($(id).value||0):(moneyIds.has(id)||id==='finalBalloonValue'?parseMoney($(id).value):Number($(id).value||0));
const formatMoneyInput=el=>{const raw=String(el.value??'').replace(/[^0-9-]/g,'');if(raw===''||raw==='-'){el.value=raw;return;}el.value=new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(Number(raw));};
moneyIds.forEach(id=>{const el=$(id);if(!el)return;el.addEventListener('focus',()=>{el.value=String(el.value).replace(/[^0-9-]/g,'');});el.addEventListener('blur',()=>formatMoneyInput(el));formatMoneyInput(el);});
let current=null, deferredPrompt=null;
const today=new Date(); const iso=d=>{const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
$('disbursement').value=iso(today); let due=new Date(today);due.setMonth(due.getMonth()+1);$('firstDue').value=iso(due);
function dateAddMonths(date,months){let d=new Date(date+'T12:00:00'),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+months);let last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));return d}
function daysBetween(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000)}
function annualRate(){let r=num('rate')/100;return $('rateUnit').value==='monthly'?r*12:r}
function periodRate(prev,due){
 let r=num('rate')/100;
 if($('dayBasis').value==='monthly')return $('rateUnit').value==='monthly'?r:r/12;
 let annual=$('rateUnit').value==='monthly'?r*12:r;let basis=Number($('dayBasis').value);
 return annual*daysBetween(prev,due)/basis;
}
function round(n){return Math.round(n)}

function pmtVariable(P,rates,balloon=0){
 let factor=0,prod=1;for(const r of rates){prod*=1+r;factor+=1/prod}
 return factor>0?(P-balloon/prod)/factor:0;
}
function structureSettings(P,tenor){
 const gp=$('gpEnabled').value==='yes'?num('gpMonths'):0;
 const balloonMonths=$('balloonEnabled').value==='yes'?num('balloonMonths'):0;
 const balloonPayment=$('balloonEnabled').value==='yes'?num('balloonPayment'):0;
 const finalMode=$('finalBalloonEnabled').value;
 const finalBalloon=finalMode==='amount'?num('finalBalloonValue'):finalMode==='percent'?P*num('finalBalloonValue')/100:0;
 if(gp<0||!Number.isInteger(gp)||($('gpEnabled').value==='yes'&&gp<1))throw Error('Lama GP harus minimal 1 bulan dan berupa bilangan bulat.');
 if(balloonMonths<0||!Number.isInteger(balloonMonths)||($('balloonEnabled').value==='yes'&&balloonMonths<1))throw Error('Lama Balloon harus minimal 1 bulan dan berupa bilangan bulat.');
 if(gp>600||balloonMonths>600||gp+balloonMonths+tenor>1200)throw Error('Total periode kredit terlalu panjang (maksimal 1.200 bulan).');
 if(balloonMonths>0&&balloonPayment<0)throw Error('Pembayaran Balloon tidak valid.');
 if(finalBalloon<0||!Number.isFinite(finalBalloon)||finalBalloon>P)throw Error('Sisa pokok akhir tidak valid atau melebihi plafon.');
 return {gp,balloonMonths,balloonPayment,finalBalloon,finalMode};
}
function buildSchedule(method,P,tenor,firstDate,startDate,opts={}){
  // Siapkan struktur dan seluruh variabel jadwal sebelum menghitung fase pembayaran.
  const cfg=structureSettings(P,tenor);
  const gp=cfg.gp;
  const bp=cfg.balloonMonths;
  let bal=P;
  let totalInterest=0;
  let deferredInterest=0;
  const rows=[];
  const dates=Array.from({length:gp+bp+tenor},(_,i)=>iso(dateAddMonths(firstDate,i)));
  const rates=[];
  let previous=startDate;
  for(const dueDate of dates){
    rates.push(periodRate(previous,dueDate));
    previous=dueDate;
  }

  // Grace Period: pokok ditunda, bunga dibayar setiap bulan.
  for(let i=0;i<gp;i++){
    const opening=bal;
    const interest=opening*rates[i];
    totalInterest+=interest;
    rows.push({
      n:i+1,date:dates[i],opening,principal:0,interest,payment:interest,
      extra:0,balloon:0,closing:bal,phase:'Grace Period',
      capitalized:0,deferredBalance:0,deferredCharge:0
    });
  }

  // Balloon period: pembayaran parsial bunga; kekurangan menjadi bunga tertunda.
  for(let j=0;j<bp;j++){
    const i=gp+j,opening=bal,interest=opening*rates[i];
    totalInterest+=interest;
    const payment=Math.max(0,cfg.balloonPayment);
    const interestPaid=Math.min(payment,interest);
    const principalPaid=Math.max(0,payment-interest);
    const deferredAdded=Math.max(0,interest-interestPaid);
    deferredInterest+=deferredAdded;
    bal=Math.max(0,bal-principalPaid);
    rows.push({
      n:i+1,date:dates[i],opening,principal:principalPaid,interest,payment,
      extra:0,balloon:0,closing:bal,phase:'Balloon Payment',
      capitalized:0,deferredAdded,deferredBalance:deferredInterest,deferredCharge:0
    });
  }

  if(cfg.finalBalloon>bal+0.005)
    throw Error('Sisa pokok akhir tidak boleh melebihi saldo pokok setelah GP dan periode Balloon.');
  const activeRates=rates.slice(gp+bp);
  const isFlat=method==='flat',isEff=method==='effective';
  const targetBalloon=cfg.finalBalloon,flatBase=bal;
  let fixedPay=0;
  if(isFlat){
    const interestTotal=activeRates.reduce((sum,r)=>sum+flatBase*r,0);
    fixedPay=(Math.max(0,flatBase-targetBalloon)+interestTotal)/tenor;
  }else if(!isEff){
    fixedPay=pmtVariable(bal,activeRates,targetBalloon);
  }
  const principalPerPeriod=Math.max(0,(bal-targetBalloon)/tenor);
  let dynamicPay=fixedPay;
  const extraAt=opts.extraAt||0,extraAmt=opts.extraAmt||0;
  const extraMode=opts.extraMode||'installment';

  for(let j=0;j<tenor&&bal>0.004;j++){
    const i=gp+bp+j,period=i+1,opening=bal,periodInterest=opening*rates[i];
    const deferredCharge=j===0?deferredInterest:0;
    let regularPrincipal=0,payment=0;
    if(isFlat||isEff){
      regularPrincipal=Math.min(Math.max(0,bal-targetBalloon),principalPerPeriod);
      payment=regularPrincipal+periodInterest+deferredCharge;
    }else{
      payment=dynamicPay+deferredCharge;
      regularPrincipal=Math.min(Math.max(0,bal-targetBalloon),Math.max(0,dynamicPay-periodInterest));
    }
    if(j===tenor-1){
      regularPrincipal=Math.max(0,bal-targetBalloon);
      payment=regularPrincipal+periodInterest+deferredCharge;
    }
    let balloonPrincipal=0;
    if(j===tenor-1)balloonPrincipal=Math.min(targetBalloon,Math.max(0,bal-regularPrincipal));
    bal=Math.max(0,bal-regularPrincipal-balloonPrincipal);
    let extra=0;
    if(period===extraAt&&extraAmt>0&&bal>0){
      extra=Math.min(bal,extraAmt);
      bal-=extra;
      if(extraMode==='installment'&&bal>0&&j<tenor-1){
        const remRates=activeRates.slice(j+1);
        if(isFlat){
          const remInt=remRates.reduce((sum,r)=>sum+bal*r,0);
          dynamicPay=(Math.max(0,bal-targetBalloon)+remInt)/(tenor-j-1);
        }else if(!isEff){
          dynamicPay=pmtVariable(bal,remRates,targetBalloon);
        }
      }
    }
    totalInterest+=periodInterest;
    rows.push({
      n:period,date:dates[i],opening,principal:regularPrincipal,interest:periodInterest,
      deferredCharge,payment,extra,balloon:balloonPrincipal,closing:bal,
      phase:'Angsuran Reguler',capitalized:0,deferredBalance:0
    });
  }
  const totalPaid=rows.reduce((sum,r)=>sum+r.payment+r.extra+r.balloon,0);
  const firstRegular=rows.find(r=>r.phase==='Angsuran Reguler');
  return {
    rows,totalInterest,totalPaid,installment:firstRegular?.payment||rows[0]?.payment||0,
    principal:P,method,tenor:rows.length,amortizationMonths:tenor,structure:cfg
  };
}
function calculate(method,opts={}){
 let P=num('principal'),tenor=num('tenor');if(!(P>0&&tenor>=1&&tenor<=600))throw Error('Plafon harus lebih dari nol dan tenor harus 1–600 bulan.');
 let first=$('firstDue').value,start=$('disbursement').value;if(!first||!start)throw Error('Tanggal pencairan dan angsuran pertama wajib diisi.');
 if(new Date(first)<new Date(start))throw Error('Tanggal angsuran pertama tidak boleh sebelum pencairan.');
 return buildSchedule(method,P,tenor,first,start,opts);
}
function totals(s){
 const interest=s.rows.reduce((a,r)=>a+r.interest,0),principal=s.rows.reduce((a,r)=>a+r.principal+r.balloon,0);
 const paid=s.rows.reduce((a,r)=>a+r.payment+r.extra+r.balloon,0);return {interest,principal,paid};
}
function render(s,save=true){
 current=s;let t=totals(s),admin=num('adminFee'),prov=num('principal')*num('provision')/100,insurance=num('insurance');
 $('mInstallment').textContent=fmt(s.installment);$('mMethod').textContent=$('method').selectedOptions[0].text+' • '+s.rows.length+' periode';
 $('mInterest').textContent=fmt(t.interest);$('mTotal').textContent=fmt(t.paid);$('mNet').textContent=fmt(num('principal')-admin-prov-insurance);
 const gpCount=s.structure?.gp||0,balloonMonths=s.structure?.balloonMonths||0,balloonPayment=s.structure?.balloonPayment||0,finalBalloon=s.structure?.finalBalloon||0;
 $('scheduleCaption').textContent=`${s.rows.length} periode • Tenor anuitas ${s.amortizationMonths} bulan • ${$('method').selectedOptions[0].text} • ${gpCount?`GP ${gpCount} bulan • `:''}${balloonMonths?`Balloon ${balloonMonths} bulan × ${fmt(balloonPayment)} • `:''}${finalBalloon?`Sisa pokok akhir ${fmt(finalBalloon)} • `:''}${$('dayBasis').selectedOptions[0].text}`;
 $('scheduleBody').innerHTML=s.rows.map(r=>`<tr class="${r.phase==='Grace Period'?'gp-row':r.phase==='Balloon Payment'?'balloon-row':''}"><td>${r.n}</td><td>${new Date(r.date+'T12:00:00').toLocaleDateString('id-ID')}</td><td>${r.phase}</td><td>${fmt(r.opening)}</td><td>${fmt(r.principal)}</td><td>${fmt(r.interest)}</td><td>${fmt(r.deferredCharge||r.deferredBalance||0)}</td><td>${fmt(r.payment+r.extra+r.balloon)}</td><td>${fmt(r.balloon)}</td><td>${fmt(r.closing)}</td></tr>`).join('');
 $('tableFoot').textContent=`Total bunga: ${fmt(t.interest)} • Total pembayaran tunai: ${fmt(t.paid)} • Balloon akhir: ${fmt(s.rows.reduce((a,r)=>a+r.balloon,0))}`;
 $('csvBtn').disabled=false;$('printBtn').disabled=false;
 if(save){let hist=JSON.parse(localStorage.getItem('ccp-history')||'[]');hist.unshift({date:new Date().toISOString(),method:s.method,principal:s.principal,tenor:s.amortizationMonths,rate:num('rate'),rateUnit:$('rateUnit').value,interest:t.interest,installment:s.installment,gp:s.structure.gp,balloonMonths:s.structure.balloonMonths,balloonPayment:s.structure.balloonPayment,finalBalloon:s.structure.finalBalloon});localStorage.setItem('ccp-history',JSON.stringify(hist.slice(0,40)));renderHistory()}
}
$('gpEnabled').onchange=()=> $('gpFields').classList.toggle('hidden',$('gpEnabled').value!=='yes');
$('balloonEnabled').onchange=()=> $('balloonFields').classList.toggle('hidden',$('balloonEnabled').value!=='yes');
$('finalBalloonEnabled').onchange=()=>{const mode=$('finalBalloonEnabled').value;$('finalBalloonFields').classList.toggle('hidden',mode==='no');$('finalBalloonLabel').textContent=mode==='percent'?'Persentase sisa pokok dari plafon awal (%)':'Nominal sisa pokok akhir (Rp)';$('finalBalloonValue').value='0';$('finalBalloonValue').inputMode=mode==='percent'?'decimal':'numeric';if(mode!=='percent')formatMoneyInput($('finalBalloonValue'));};
$('finalBalloonValue').addEventListener('focus',()=>{if($('finalBalloonEnabled').value!=='percent')$('finalBalloonValue').value=String($('finalBalloonValue').value).replace(/[^0-9-]/g,'');});
$('finalBalloonValue').addEventListener('blur',()=>{if($('finalBalloonEnabled').value!=='percent')formatMoneyInput($('finalBalloonValue'));});
$('calculateBtn').onclick=()=>{try{$('error').textContent='';let s=calculate($('method').value);render(s)}catch(e){$('error').textContent=e.message}};
$('resetBtn').onclick=()=>{['principal','rate','tenor','adminFee','provision','insurance'].forEach((id,i)=>$(id).value=[100000000,12,12,0,0,0][i]);moneyIds.forEach(id=>formatMoneyInput($(id)));$('gpEnabled').value='no';$('gpMonths').value=3;$('balloonEnabled').value='no';$('balloonMonths').value=24;$('balloonPayment').value='3000000';formatMoneyInput($('balloonPayment'));$('finalBalloonEnabled').value='no';$('finalBalloonValue').value='0';formatMoneyInput($('finalBalloonValue'));$('gpFields').classList.add('hidden');$('balloonFields').classList.add('hidden');$('finalBalloonFields').classList.add('hidden');$('rateUnit').value='annual';$('method').value='annuity';$('dayBasis').value='monthly';$('error').textContent='';$('scheduleBody').innerHTML='<tr><td colspan="10" class="empty">Masukkan parameter lalu tekan Hitung Simulasi.</td></tr>';current=null;['mInstallment','mInterest','mTotal','mNet'].forEach(id=>$(id).textContent='—');$('csvBtn').disabled=true;$('printBtn').disabled=true};
function csvExport(){if(!current)return;let rows=[['No','Tanggal Jatuh Tempo','Fase','Saldo Awal','Pokok','Bunga Periode','Bunga Tertunda','Angsuran Tunai','Pembayaran Tambahan','Balloon Payment','Saldo Akhir'],...current.rows.map(r=>[r.n,r.date,r.phase,round(r.opening),round(r.principal),round(r.interest),round(r.deferredCharge||r.deferredBalance||0),round(r.payment),round(r.extra),round(r.balloon),round(r.closing)])];let csv='\ufeff'+rows.map(r=>r.join(';')).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='SIMULASI-KREDIT-PRO-jadwal.csv';a.click();URL.revokeObjectURL(a.href)}
$('csvBtn').onclick=csvExport;$('printBtn').onclick=()=>window.print();
function switchView(name){document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));$('view-'+name).classList.remove('hidden');document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.view===name));if(name==='history')renderHistory()}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>switchView(b.dataset.view));
$('compareBtn').onclick=()=>{try{let methods=['flat','annuity','effective'],labels={flat:'Flat',annuity:'Anuitas',effective:'Efektif'};let res=methods.map(m=>{let s=calculate(m),t=totals(s);return {m,s,t}});$('compareResults').innerHTML=res.map(x=>`<div class="compare-card"><h3>${labels[x.m]}</h3><strong>${fmt(x.s.installment)}</strong><p>Angsuran pertama</p><div class="total">Total bunga <b>${fmt(x.t.interest)}</b><br><br>Total pembayaran <b>${fmt(x.t.paid)}</b></div></div>`).join('');let max=Math.max(...res.map(x=>x.s.installment||0));$('compareChart').innerHTML=res.map(x=>`<div class="barcol"><div class="bar" style="height:${Math.max(4,((x.s.installment||0)/max)*105)}px"></div>${labels[x.m]}<br><b>${fmt(x.s.installment)}</b></div>`).join('');}catch(e){$('compareResults').innerHTML=`<div class="error">${e.message}</div>`} };
$('prepayBtn').onclick=()=>{try{
 if(!current)throw Error('Hitung simulasi kredit terlebih dahulu.');
 let period=num('prepayPeriod'),penalty=num('penalty'),kind=$('settlementType').value;
 if(period<1||period>current.rows.length)throw Error('Nomor angsuran tidak sesuai jadwal.');
 if(kind==='full'){
  let row=current.rows[period-1],balance=row.closing,priorDate=row.date,settle=$('settlementDate').value;
  if(!settle){let d=new Date(priorDate+'T12:00:00');d.setDate(d.getDate()+1);settle=iso(d)}
  let days=daysBetween(priorDate,settle);if(days<0)throw Error('Tanggal pelunasan tidak boleh sebelum tanggal angsuran terpilih.');
  let r;if($('dayBasis').value==='monthly'){let monthly=$('rateUnit').value==='monthly'?num('rate')/100:num('rate')/1200;r=monthly*days/30}else{let annual=annualRate(),basis=Number($('dayBasis').value);r=annual*days/basis}
  let accrued=balance*r,payoff=balance+accrued+penalty;
  $('prepayResult').innerHTML=`<h2>Estimasi Pelunasan Seluruhnya</h2><p style="color:#8492a0;font-size:11px">Posisi setelah angsuran ke-${period} • ${new Date(settle+'T12:00:00').toLocaleDateString('id-ID')}</p><div class="prepay-summary"><div class="prepay-box"><span>Sisa pokok</span><strong>${fmt(balance)}</strong></div><div class="prepay-box"><span>Bunga berjalan (${days} hari)</span><strong>${fmt(accrued)}</strong></div><div class="prepay-box"><span>Biaya / penalti</span><strong>${fmt(penalty)}</strong></div><div class="prepay-box"><span>Estimasi pelunasan</span><strong>${fmt(payoff)}</strong></div></div><p style="font-size:10px;color:#8794a1;margin-top:15px">Bunga berjalan menggunakan basis ${$('dayBasis').selectedOptions[0].text}. Perhitungan resmi dapat berbeda karena cut-off, biaya administrasi, penalti, dan ketentuan kontrak lembaga kredit.</p>`;
 }else{
  let amount=num('prepayAmount');let firstAmortization=(current.structure?.gp||0)+(current.structure?.balloonMonths||0)+1;if(period<firstAmortization||period>=current.rows.length||amount<=0)throw Error('Periode pelunasan sebagian harus berada pada masa angsuran reguler sebelum jatuh tempo terakhir, dan nominal harus lebih dari nol.');
  let mode=$('prepayMode').value,s=calculate($('method').value,{extraAt:period,extraAmt:amount,extraMode:mode}),t=totals(s),base=totals(calculate($('method').value)),saving=base.interest-t.interest;
  $('prepayResult').innerHTML=`<h2>Hasil Pelunasan Sebagian</h2><p style="color:#8492a0;font-size:11px">Pembayaran tambahan setelah angsuran ke-${period}</p><div class="prepay-summary"><div class="prepay-box"><span>Pokok tambahan</span><strong>${fmt(Math.min(amount,current.rows[period-1]?.closing||amount))}</strong></div><div class="prepay-box"><span>Estimasi penghematan bunga</span><strong>${fmt(saving)}</strong></div><div class="prepay-box"><span>Total bunga setelah pelunasan</span><strong>${fmt(t.interest)}</strong></div><div class="prepay-box"><span>Biaya / penalti</span><strong>${fmt(penalty)}</strong></div><div class="prepay-box"><span>Sisa periode</span><strong>${s.rows.length} bulan</strong></div><div class="prepay-box"><span>Total pembayaran + biaya</span><strong>${fmt(t.paid+penalty)}</strong></div></div><p style="font-size:10px;color:#8794a1;margin-top:15px">Estimasi pembayaran tambahan langsung mengurangi pokok setelah angsuran terpilih. Biaya dan ketentuan aktual mengikuti perjanjian kredit.</p>`;
 }
 $('prepayError').textContent='';
 }catch(e){$('prepayError').textContent=e.message}};
function renderHistory(){let h=JSON.parse(localStorage.getItem('ccp-history')||'[]');$('historyList').innerHTML=h.length?h.map(x=>`<div class="history-item"><div><b>${x.method.toUpperCase()} • ${fmt(x.principal)}</b><small>${new Date(x.date).toLocaleString('id-ID')} • ${x.tenor} bulan • ${x.rate}% ${x.rateUnit==='annual'?'p.a.':'per bulan'}${x.gp?' • GP '+x.gp+' bln':''}${x.balloonMonths?' • Balloon '+x.balloonMonths+' bln':''}</small></div><div><strong>${fmt(x.installment)}</strong><small>Angsuran pertama</small></div></div>`).join(''):'<div class="empty">Belum ada riwayat simulasi.</div>'}
$('clearHistory').onclick=()=>{if(confirm('Hapus seluruh riwayat simulasi di perangkat ini?')){localStorage.removeItem('ccp-history');renderHistory()}};
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('installBtn').hidden=false});
$('installBtn').onclick=async()=>{if(deferredPrompt){deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;$('installBtn').hidden=true}};
renderHistory();
