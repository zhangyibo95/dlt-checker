const $=id=>document.getElementById(id);
const key='dlt-four-v3';
const ticketKey='dlt-my-tickets-v1';
let chosen=tickets;
let page=0,selected=0;
const local=location.hostname==='127.0.0.1' || location.hostname==='localhost';
const liveUrl=document.querySelector('meta[name="draw-endpoint"]').content;
const hasWorker=/^https:\/\/dlt-live-zhangyibo95\.[a-z0-9-]+\.workers\.dev\/draws$/.test(liveUrl);
let cooldown=0;
let data,loading=false,offline=false;
const pad=n=>String(n).padStart(2,'0');
const cash=n=>'¥'+n.toLocaleString('zh-CN');
function parseGroup(value,count,max){
  const parts=value.trim().split(/[\s,，、]+/);
  if(parts.length!==count||parts.some(s=>!/^\d{1,2}$/.test(s)||+s<1||+s>max))
    throw Error('请输入 '+count+' 个 01–'+max+' 的号码');
  const group=parts.map(Number);
  if(new Set(group).size!==count)throw Error('同一区内不能有重复号码');
  return group.sort((a,b)=>a-b);
}
try{
  const saved=JSON.parse(localStorage.getItem(ticketKey));
  if(Array.isArray(saved)&&saved.length===4)chosen=saved.map(t=>[
    ...parseGroup(t.slice(0,5).join(' '),5,35),...parseGroup(t.slice(5).join(' '),2,12)
  ]);
}catch{}
function fill(list){
  $('fields').innerHTML=list.map((t,i)=>
    '<fieldset><legend>第 '+(i+1)+' 注</legend>'+
    '<label>前区<input autocomplete="off" value="'+t.slice(0,5).map(pad).join(' ')+'"></label>'+
    '<label>后区<input autocomplete="off" value="'+t.slice(5).map(pad).join(' ')+'"></label></fieldset>').join('');
  $('error').textContent='';
}
$('edit').onclick=()=>{
  fill(chosen);
  $('editor').showModal();
  $('fields').querySelector('input').select();
};
$('cancel').onclick=()=>$('editor').close();
$('defaults').onclick=()=>{
  fill(tickets);
  $('error').textContent='已填入默认号码，保存后生效。';
};
$('ticketForm').onsubmit=e=>{
  e.preventDefault();
  const fields=[...$('fields').querySelectorAll('input')];
  const next=[];
  for(const [i,input] of fields.entries()){
    const back=i%2===1, row=Math.floor(i/2);
    if(!back)next.push([]);
    try{next[row].push(...parseGroup(input.value,back?2:5,back?12:35))}
    catch(err){
      $('error').textContent='第 '+(row+1)+' 注'+(back?'后区':'前区')+'，'+err.message;
      input.focus();
      return;
    }
  }
  try{localStorage.setItem(ticketKey,JSON.stringify(next))}
  catch{$('error').textContent='当前浏览器无法保存，请允许本地存储后重试。';return}
  chosen=next;
  $('editor').close();
  $('feedback').textContent='';
  render(selected);
  $('notice').textContent='已保存，近 50 期已重新计算。';
};
function total(d){
  const wins=d.rows.filter(r=>r.level);
  return wins.some(r=>!Number.isFinite(r.amount))?null:wins.reduce((s,r)=>s+r.amount,0);
}
function balls(nums,hits){
  return nums.map((n,i)=>(i===5?'<span class="plus">+</span>':'')+
    '<span class="ball '+(i<5?'red':'blue')+(hits&&!hits[i]?' miss':'')+'">'+pad(n)+'</span>').join('');
}
function show(index){
  selected=index;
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
  historyList();
  for(const bar of $('bars').children)bar.setAttribute('aria-pressed',String(bar.dataset.id===d.id));
  $('readout').textContent=describe(d);
}
function historyList(){
  const list=data.draws.map((d,i)=>i).filter(i=>!$('wins').checked||total(data.draws[i])!==0);
  const pages=Math.max(1,Math.ceil(list.length/10));
  page=Math.max(0,Math.min(page,pages-1));
  $('historyTitle').textContent='近 '+data.draws.length+' 期开奖';
  $('prev').disabled=!page;
  $('next').disabled=page>=pages-1;
  $('counter').textContent=(page+1)+' / '+pages+' 页 · '+list.length+' 期';
  $('list').replaceChildren(...list.slice(page*10,page*10+10).map(i=>{
    const item=data.draws[i];
    const button=document.createElement('button'),value=total(item);
    button.setAttribute('aria-pressed',String(i===selected));
    button.innerHTML='<b>'+item.id+' 期</b><small>'+item.date.slice(5)+'</small><span class="'+(value!==0?'hit':'')+'">'+(value===null?'待核实':value?cash(value):'未中奖')+'</span><i>›</i>';
    button.onclick=()=>{show(i);window.scrollTo(0,0)};
    return button;
  }));
  if(!list.length)$('list').textContent='所列期次均未中奖';
}
$('wins').onchange=()=>{page=0;historyList()};
$('prev').onclick=()=>{page--;historyList()};
$('next').onclick=()=>{page++;historyList()};
function describe(d){
  return d.id+' 期 · '+(total(d)===null?'待核实':cash(total(d)));
}
function stats(){
  const ds=data.draws, n=ds.length, values=ds.map(total);
  const sum=values.reduce((a,b)=>a+(b||0),0), wins=values.filter(v=>v!==0).length;
  const max=Math.max(...values), net=sum-n*12, unknown=values.includes(null);
  $('range').textContent='近 '+n+' 期模拟统计';
  const cells=[['累计投入',cash(n*12)],['累计奖金',unknown?'待核实':cash(sum)],
    ['累计盈亏',unknown?'待核实':(net<0?'−':net>0?'+':'')+cash(Math.abs(net))],
    ['中奖率',Number((wins*100/n).toFixed(1))+'%'],['最高单期奖金',unknown?'待核实':cash(max)],
    ['当前连续未中',(wins?values.findIndex(v=>v!==0):n+'+')+' 期']];
  $('stats').innerHTML=cells.map(([label,value])=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>').join('');
  $('start').textContent=ds.at(-1).id+' 期';
  $('end').textContent=ds[0].id+' 期';
  $('bars').replaceChildren(...ds.map((d,i)=>{
    const bar=document.createElement('button'), v=values[i];
    bar.title=describe(d);
    bar.setAttribute('aria-label',bar.title);
    bar.dataset.id=d.id;
    bar.className=v===null?'pending':v?'positive':'';
    const fill=document.createElement('span');
    fill.style.height=v?Math.max(6,v*100/max)+'%':'5px';
    bar.append(fill);
    bar.onmouseenter=()=>{$('readout').textContent=bar.title};
    bar.onmouseleave=()=>{$('readout').textContent=describe(ds[selected])};
    bar.onclick=()=>{$('wins').checked=false;page=Math.floor(i/10);show(i);window.scrollTo(0,0)};
    return bar;
  }).reverse());
}
function render(index=0){
  for(const d of data.draws)d.rows=compare(d.nums,chosen,d.prizes);
  const time=new Date(data.checked).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  $('updated').textContent=(offline?'缓存于 ':'同步于 ')+time;
  $('sync').textContent='数据同步于 '+time+'（北京时间）';
  const warnings=[];
  if(offline) warnings.push('更新失败，以下为上次缓存（'+time+'），可能不是最新一期。');
  const now=new Date(Date.now()+8*3600000);
  if(now.getUTCHours()*60+now.getUTCMinutes()<1285) now.setUTCDate(now.getUTCDate()-1);
  while(![1,3,6].includes(now.getUTCDay())) now.setUTCDate(now.getUTCDate()-1);
  if(data.draws[0].date<now.toISOString().slice(0,10)) warnings.push('最近一个常规开奖日的结果尚未同步，可能有延迟或休市。请核对期号。');
  if(data.draws.some(d=>total(d)===null)) warnings.push('部分奖金待核实，请查看对应的官方公告。');
  $('state').textContent=warnings.join(' ');
  page=Math.floor(index/10);
  $('wins').checked=false;
  stats();
  show(index);
}
async function getDraws(url,timeout){
  const res=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(timeout)});
  if(!res.ok)throw Error('查询失败');
  const next=await res.json();
  if(next.draws?.length!==50 || !Number.isFinite(next.checked) ||
    next.draws.some(d=>!/^\d{5}$/.test(d.id)||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||
    !/^https:\/\/api\.js-lottery\.com\/cms\/post-\d+\.html$/.test(d.link)||
    d.nums?.length!==7||!d.nums.every(Number.isInteger)||d.rows?.length!==4||
    d.rows.some(r=>!Number.isInteger(r.f)||!Number.isInteger(r.b)||!Number.isInteger(r.level)||
      r.ticket?.length!==7||!r.ticket.every(Number.isInteger)||r.hits?.length!==7||
      (r.amount!=null&&!Number.isFinite(r.amount)))))throw Error('数据异常');
  if(data&&next.draws[0].date<data.draws[0].date)throw Error('较旧的期号');
  return next;
}
async function refresh(manual=false){
  if(loading)return;
  const live=manual&&!local&&hasWorker;
  if(live && Date.now()<cooldown){
    $('feedback').textContent='刚刚已查询，请在 '+Math.ceil((cooldown-Date.now())/1000)+' 秒后重试。';
    return;
  }
  loading=true;
  $('refresh').disabled=true;
  const previous=data?.draws[0].id;
  $('feedback').textContent=live||local?'正在查询体彩官网…':'正在读取开奖数据…';
  $('state').textContent='';
  let fallback=false;
  try{
    let next;
    if(live){
      try{
        next=await getDraws(liveUrl,18000);
        cooldown=Date.now()+30000;
      }catch{fallback=true}
    }
    next??=await getDraws(local?'/api/draws':'./draws.json',local?22000:8000);
    if(!data||next.draws[0].date>data.draws[0].date||next.checked>=data.checked)data=next;
    offline=false;
    try{localStorage.setItem(key,JSON.stringify(data))}catch{}
  }catch{offline=true}
  finally{loading=false;$('refresh').disabled=false}
  $('feedback').textContent=manual&&!offline?(fallback?'实时查询失败，备用数据至第 ':previous===data.draws[0].id?'暂无新一期 · 当前第 ':'已更新至第 ')+data.draws[0].id+' 期':'';
  if(data) render();
  else $('state').textContent='暂时无法获取开奖数据，请检查网络后点击刷新，或通过下方官方公告核对。';
}
try{data=JSON.parse(localStorage.getItem(key));if(data){offline=true;render()}}catch{data=null}
$('refresh').lastChild.textContent=local||hasWorker?'刷新开奖':'刷新数据';
$('mode').textContent=local||hasWorker?'手动刷新查询体彩官网，30 秒内复用结果':'网页刷新读取已发布数据';
$('refresh').addEventListener('click',()=>refresh(true));
if(!local && $('snapshot')){
  const initial=JSON.parse($('snapshot').textContent);
  if(!data||initial.checked>=data.checked)data=initial;
  offline=false;
  render();
}else refresh();
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!data||Date.now()-data.checked>60000))refresh()});
