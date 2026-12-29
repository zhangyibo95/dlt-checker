const $=id=>document.getElementById(id);
const key='dlt-four-v1';
const local=location.hostname==='127.0.0.1' || location.hostname==='localhost';
let data,loading=false,offline=false;
const pad=n=>String(n).padStart(2,'0');
const cash=n=>'¥'+n.toLocaleString('zh-CN');
function total(d){
  const wins=d.rows.filter(r=>r.level);
  return wins.some(r=>!Number.isFinite(r.amount))?null:wins.reduce((s,r)=>s+r.amount,0);
}
function balls(nums,hits){
  return nums.map((n,i)=>(i===5?'<span class="plus">+</span>':'')+
    '<span class="ball '+(i<5?'red':'blue')+(hits&&!hits[i]?' miss':'')+'">'+pad(n)+'</span>').join('');
}
function show(index){
  const d=data.draws[index], amount=total(d);
  $('view').hidden=false;
  $('badge').textContent=index?'往期核对':offline?'缓存记录':'最近已开奖';
  $('date').textContent=d.date+' · 周'+'日一二三四五六'[new Date(d.date+'T12:00:00+08:00').getUTCDay()];
  $('issue').textContent='第 '+d.id+' 期';
  $('balls').innerHTML=balls(d.nums);
  $('source').href=d.link;
  const count=d.rows.filter(r=>r.level).length;
  $('won').textContent=count?'中奖 '+count+' 注':'未中奖';
  $('award').textContent=amount===null?'待核实':cash(amount);
  $('net').textContent=amount===null?'盈亏待核实':amount===12?'收支持平':(amount>12?'净赚 ':'净亏 ')+cash(Math.abs(amount-12));
  $('tickets').innerHTML=d.rows.map((r,i)=>
    '<div class="ticket"><span class="idx">'+pad(i+1)+'</span><div class="balls">'+balls(r.ticket,r.hits)+'</div>'+
    '<div class="result '+(r.level?'win':'')+'"><b>'+(r.level?' 一二三四五六七'[r.level]+'等奖 · '+(r.amount?cash(r.amount):'待核实'):'未中奖')+
    '</b><small>命中 '+r.f+' + '+r.b+'</small></div></div>').join('');
  $('list').replaceChildren(...data.draws.map((item,i)=>{
    const button=document.createElement('button'),value=total(item);
    button.setAttribute('aria-pressed',String(i===index));
    button.innerHTML='<b>'+item.id+' 期</b><small>'+item.date.slice(5)+'</small><span class="'+(value!==0?'hit':'')+'">'+(value===null?'待核实':value?cash(value):'未中奖')+'</span><i>›</i>';
    button.onclick=()=>{show(i);window.scrollTo(0,0)};
    return button;
  }));
}
function render(){
  const time=new Date(data.checked).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  $('updated').textContent=(offline?'缓存于 ':'数据更新于 ')+time;
  $('sync').textContent='数据同步于 '+time+'（北京时间）'+(local?'':' · 定时更新，开奖后可能延迟');
  const warnings=[];
  if(offline) warnings.push('更新失败，以下为上次缓存（'+time+'），可能不是最新一期。');
  const now=new Date(Date.now()+8*3600000);
  if(now.getUTCHours()*60+now.getUTCMinutes()<1285) now.setUTCDate(now.getUTCDate()-1);
  while(![1,3,6].includes(now.getUTCDay())) now.setUTCDate(now.getUTCDate()-1);
  if(data.draws[0].date<now.toISOString().slice(0,10)) warnings.push('最近一个常规开奖日的结果尚未同步，可能有延迟或休市。请核对期号。');
  if(data.draws.some(d=>total(d)===null)) warnings.push('部分奖金待核实，请查看对应的官方公告。');
  $('state').textContent=warnings.join(' ');
  show(0);
}
async function refresh(){
  if(loading)return;
  loading=true;
  $('refresh').disabled=true;
  $('state').textContent='正在读取开奖数据…';
  try{
    const res=await fetch(local?'/api/draws':'./draws.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(22000)});
    if(!res.ok)throw Error();
    const next=await res.json();
    if(!next.draws?.length||data&&next.draws[0].date<data.draws[0].date)throw Error();
    data=next;offline=false;
    try{localStorage.setItem(key,JSON.stringify(data))}catch{}
  }catch{offline=true}
  finally{loading=false;$('refresh').disabled=false}
  if(data) render();
  else $('state').textContent='暂时无法获取开奖数据，请检查网络后点击刷新，或通过下方官方公告核对。';
}
try{data=JSON.parse(localStorage.getItem(key));if(data){offline=true;render()}}catch{data=null}
$('refresh').addEventListener('click',refresh);
refresh();
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!data||Date.now()-data.checked>60000))refresh()});
