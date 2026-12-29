const origin = 'https://api.js-lottery.com';

const {level,compare}=require('./rules.js');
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
  const added=new Set();
  for(const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
    const s=plain(row), title=s.match(/^([一二三四五六七])等奖/);
    if(title) current=' 一二三四五六七'.indexOf(title[1]);
    const amount=s.match(/[\d,]+注\s*([\d,]+)元/);
    if(!current||!amount) continue;
    const val=Number(amount[1].replaceAll(',',''));
    if(title) money[current]=val;
    else if(s.startsWith('追加')&&current<=2&&money[current]&&!added.has(current)){
      money[current]+=val;
      added.add(current);
    }
  }
  // No published add-on payout means no confirmed total for a floating prize.
  for(const k of [1,2]){
    if(!added.has(k)) delete money[k];
  }
  return money;
}
async function check(previous,live=false){
  const latest=async()=>parseList(await page(origin+'/wfzq/dlt/data'));
  const first=await latest().catch(e=>{if(!live)throw e;return latest()});
  const offset=previous?.draws.findIndex(d=>d.id===first.at(-1).id);
  const reuse=live && first.length===10 && offset>=0 && previous.draws.length-offset>40;
  const history=reuse?previous.draws.slice(offset+1,offset+41):
    (await Promise.all([2,3,4,5].map(async i=>parseList(await page(origin+
    '/Lottery/_ListData?itemType=lo&pageIndex='+i))))).flat();
  const draws=first.concat(history);
  if(draws.length!==50 || draws.some((d,i)=>{
    if(!i)return false;
    const newer=draws[i-1];
    return newer.date<=d.date || (newer.date.slice(0,4)===d.date.slice(0,4)
      ? Number(newer.id)!==Number(d.id)+1 : !newer.id.endsWith('001'));
  }))throw Error('近50期开奖数据不连续');
  const queue=draws.slice();
  async function fetchPrize(d){
    const cached=previous?.draws.find(p=>p.id===d.id && String(p.nums)===String(d.nums));
    d.prizes=cached?.prizes||{};
    if(!(live||d!==draws[0]) || ![3,4,5,6,7].every(k=>d.prizes[k]>0)){
      try{
        const prizes=parseMoney(await page(d.link),d);
        d.prizes={...d.prizes,...prizes};
      }catch(e){console.warn(d.id,e.message)}
    }
    d.rows=compare(d.nums,undefined,d.prizes);
  }
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length) await fetchPrize(queue.shift());
  }));
  return {draws,checked:Date.now()};
}
module.exports={level,check,parseMoney,parseList};
