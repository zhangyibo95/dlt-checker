const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = 'https://api.js-lottery.com';
const url = 'http://127.0.0.1:32719';
const tickets = [
  [1,29,32,33,35,2,7], [2,11,22,25,30,5,12],
  [3,5,6,17,26,4,10], [7,10,12,20,28,8,9]
];
function level(f,b) {
  if(f===5) return 3-b;
  if(f===4) return 5-b;
  if(f===3) return 7-b;
  if(f===2 && b>0) return 8-b;
  return b===2 ? 7 : 0;
}
function compare(nums) {
  return tickets.map(ticket=>{
    const hits=ticket.map((n,i)=> (i<5?nums.slice(0,5):nums.slice(5)).includes(n));
    const f=hits.slice(0,5).filter(Boolean).length, b=hits.slice(5).filter(Boolean).length;
    return {ticket,hits,f,b,level:level(f,b)};
  });
}
async function page(link) {
  const res=await fetch(link,{signal:AbortSignal.timeout(9500),headers:{'Cache-Control':'no-cache'}});
  if(!res.ok) throw Error('HTTP '+res.status);
  return res.text();
}
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim();
function parseList(html) {
  const draws=[];
  for(const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
    const s=plain(row);
    if(!/^\d{4}-\d\d-\d\d/.test(s)) continue;
    const match=s.match(/^(\d{4}-\d\d-\d\d) (\d{5}) ((?:\d\d ){6}\d\d)(?: |$)/);
    const href=row.match(/href=["'](?:https:\/\/api\.js-lottery\.com)?(\/cms\/post-\d+\.html)["']/)?.[1];
    if(!match||!href) throw Error('列表格式变化');
    const [,date,id,balls]=match, nums=balls.split(' ').map(Number);
    if(nums.some((x,i)=>x<1||x>(i<5?35:12)) || new Set(nums.slice(0,5)).size!==5 || nums[5]===nums[6]) throw Error('号码异常');
    draws.push({date,id,nums,link:origin+href,rows:compare(nums)});
  }
  if(!draws.length) throw Error('无开奖数据');
  return draws.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
}
function parseMoney(html,draw) {
  const text=plain(html);
  const nums=text.match(/本期开奖号码[：:]\s*((?:\d\d ){6}\d\d)/)?.[1];
  if(!text.includes('第'+draw.id+'期')||!nums||nums.split(' ').map(Number).join()!=draw.nums.join()) throw Error('公告不匹配');
  const money={};
  let current=0;
  for(const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
    const s=plain(row), title=s.match(/^([一二三四五六七])等奖/);
    if(title) current=' 一二三四五六七'.indexOf(title[1]);
    const amount=s.match(/[\d,]+注\s*([\d,]+)元/);
    if(!current||!amount) continue;
    const val=Number(amount[1].replaceAll(',',''));
    if(title) money[current]=val;
    else if(s.startsWith('追加')&&current<=2&&money[current]) money[current]+=val;
  }
  // No published add-on payout means no confirmed total for a floating prize.
  for(const k of [1,2]){
    const block=text.split('一二'[k-1]+'等奖').at(-1).split('一二三'[k]+'等奖')[0];
    if(!/追加\s*[\d,]+注\s*[\d,]+元/.test(block)) delete money[k];
  }
  return money;
}
async function check(previous){
  const pages=await Promise.all([1,2,3,4,5].map(async i=>parseList(await page(origin+
    (i===1?'/wfzq/dlt/data':'/Lottery/_ListData?itemType=lo&pageIndex='+i)))));
  const draws=pages.flat();
  if(draws.length!==50 || draws.some((d,i)=>{
    if(!i)return false;
    const newer=draws[i-1];
    return newer.date<=d.date || (newer.date.slice(0,4)===d.date.slice(0,4)
      ? Number(newer.id)!==Number(d.id)+1 : !newer.id.endsWith('001'));
  }))throw Error('近50期开奖数据不连续');
  const queue=draws.filter(d=>d.rows.some(r=>r.level));
  async function fetchPrize(d){
    const cached=previous?.draws.find(p=>p.id===d.id && String(p.nums)===String(d.nums));
    if(cached && d!==draws[0] && d.rows.every((r,i)=>!r.level ||
      (r.level===cached.rows[i]?.level && cached.rows[i].amount>0 && String(r.ticket)===String(cached.rows[i].ticket)))){
      d.rows=cached.rows;
      return;
    }
    try{
      const money=parseMoney(await page(d.link),d);
      for(const r of d.rows) if(r.level) r.amount=money[r.level];
    }catch(e){console.warn(d.id,e.message)}
  }
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length) await fetchPrize(queue.shift());
  }));
  return {draws,checked:Date.now()};
}
const types={'/index.html':'text/html','/style.css':'text/css','/app.js':'text/javascript'};
let pending;
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'");
  if(req.headers.host!==new URL(url).host || req.method!=='GET'){res.writeHead(403).end();return}
  const route=req.url==='/'?'/index.html':req.url.split('?')[0];
  try{
    if(route==='/api/draws'){
      pending??=check(require('./draws.json')).finally(()=>{pending=null});
      const body=await pending;
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(body));
    }else if(Object.hasOwn(types,route)){
      const body=await fs.readFile(path.join(__dirname,route.slice(1)));
      res.writeHead(200,{'Content-Type':types[route]+'; charset=utf-8'}).end(body);
    }else res.writeHead(404).end();
  }catch(e){console.warn(e.message);res.writeHead(502).end()}
});
if(require.main===module){
  const open=()=>require('node:child_process').spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true}).unref();
  server.on('error',async e=>{
    if(e.code==='EADDRINUSE'&&process.argv.includes('--open')){
      try{if((await (await fetch(url)).text()).includes('id="dlt-board"'))return open()}catch{}
    }
    console.error(e.message);process.exitCode=1;
  });
  server.listen(32719,'127.0.0.1',()=>{
    console.log('大乐透查奖  '+url+'  关闭此窗口可停止服务');
    if(process.argv.includes('--open'))open();
  });
}
module.exports={level,check,parseMoney,parseList};
