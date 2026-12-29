import lottery from './lottery.cjs';
import baseline from './draws.json' with {type:'json'};

const site='https://zhangyibo95.github.io';
const headers={
  'Access-Control-Allow-Origin':site,
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff'
};
const ttl=30;
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(request.method!=='GET'||url.pathname!=='/draws'||url.search){
      return new Response(null,{status:404});
    }
    if(request.headers.get('Origin')!==site)return new Response(null,{status:403});
    const cache=caches.default;
    const key=new Request(url.href);
    const recent=await cache.match(key);
    if(recent)return new Response(recent.body,{headers:{...headers,'Content-Type':'application/json'}});
    try{
      // Reuse published historical amounts, but always check the official list and newest prize.
      const seed=await fetch(site+'/dlt-checker/draws.json',{signal:AbortSignal.timeout(3500)})
        .then(r=>r.ok?r.json():null).catch(()=>null);
      const previous=seed?.draws?.length===50 && seed.draws[0].prizes?seed:baseline;
      const result=await lottery.check(previous,true);
      if(previous && result.draws[0].date<previous.draws[0].date)throw Error('stale');
      const json=JSON.stringify(result);
      ctx.waitUntil(cache.put(key,new Response(json,{headers:{
        'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl
      }})));
      return new Response(json,{headers:{...headers,'Content-Type':'application/json'}});
    }catch{
      return Response.json({error:'开奖数据暂不可用'},{status:502,headers});
    }
  }
};
