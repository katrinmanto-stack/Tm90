// Maintain one date window across all pages. A changed order set requires a fresh report.
export async function ledger(fetchPage,days,progress){
  const first=await fetchPage({days,batch:1,large:1});
  if(!first.batch)return first;
  const report={...first,daily:{...first.daily},returns:[...first.returns]};
  const changed=()=>{throw Error('سفارش‌ها هنگام دریافت گزارش تغییر کردند. گزارش را دوباره بگیرید.');};
  if(first.batch!==1||first.pages!==Math.max(1,Math.ceil(first.total/(first.size||50))))changed();
  for(let batch=2;batch<=first.pages;batch++){
    progress(batch,first.pages);
    const page=await fetchPage({days,batch,large:1,until:first.end});
    if(page.batch!==batch||['size','cur','days','pages','total','end'].some(k=>page[k]!==first[k]))changed();
    if(first.receipts!=null)report.receipts+=page.receipts;
    for(const k of ['count','lines','known','skipped','sales','cost','covered','refunds'])report[k]+=page[k];
    for(const [date,value] of Object.entries(page.daily))report.daily[date]=(report.daily[date]||0)+value;
    report.returns.push(...page.returns);
  }
  if(report.count+report.skipped!==first.total)changed();
  report.daily=Object.fromEntries(Object.entries(report.daily).sort());
  report.truncated=false;
  report.gross=report.known?report.covered-report.cost:null;
  report.net=!report.skipped&&report.known===report.lines?report.sales-report.cost-report.spent:null;
  return report;
}
