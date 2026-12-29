const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const url = 'http://127.0.0.1:32719';
const {level,check,parseMoney,parseList}=require('./lottery.cjs');
const types={'/index.html':'text/html','/style.css':'text/css','/app.js':'text/javascript','/rules.js':'text/javascript'};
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
