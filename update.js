const fs=require('node:fs');
const {check}=require('./server');
async function update(){
  const old=fs.existsSync('draws.json')?JSON.parse(fs.readFileSync('draws.json','utf8')):null;
  const data=await check(old);
  if(old && data.draws[0].date<old.draws[0].date) throw Error('数据源返回了较早的期号');
  for(const draw of data.draws){
    const prev=old?.draws.find(d=>d.id===draw.id && String(d.nums)===String(draw.nums));
    draw.rows.forEach((r,i)=>{
      if(r.level && !r.amount && prev?.rows[i]?.level===r.level) r.amount=prev.rows[i].amount;
    });
  }
  console.log('最新期号',data.draws[0].id,'共',data.draws.length,'期');
  if(process.env.GITHUB_ACTIONS) fs.writeFileSync('synced.json',JSON.stringify(data));
  if(JSON.stringify(old?.draws)!==JSON.stringify(data.draws)){
    fs.writeFileSync('draws.json',JSON.stringify(data,null,2)+'\n');
  }
}
update().catch(e=>{console.error(e);process.exitCode=1});
