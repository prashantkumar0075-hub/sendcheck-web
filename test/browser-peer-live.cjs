// One real, read-only interoperability test. Never run in a loop.
// No drafts, user input, cookies or model keys are transmitted.
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require('playwright');const root=path.resolve('site');
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const target='https://prashantkumar0075-hub.github.io/sendcheck-web/dear_firstname';
let server,browser;
(async()=>{
 server=await new Promise(ok=>{let s=http.createServer((req,res)=>{let u=new URL(req.url,'http://127.0.0.1');let rel=decodeURIComponent(u.pathname).slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';let f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end('not found')}res.setHeader('Content-Type',mime[path.extname(f)]||'text/plain');res.end(fs.readFileSync(f))});s.listen(0,'127.0.0.1',()=>ok(s))});
 const local='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 const allowed=new Set([local,'https://montbaga.github.io','https://prashantkumar0075-hub.github.io']);
 const seen=[], blocked=[];
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.protocol==='data:'||allowed.has(u.origin)){seen.push({origin:u.origin,path:u.pathname,method:route.request().method()});return route.continue()} blocked.push(u.origin);return route.abort()});
 const p=await context.newPage(), errors=[], responses=[], failures=[];p.on('pageerror',e=>errors.push(e.message)); p.on('response',r=>{let u=new URL(r.url());if(u.origin==='https://montbaga.github.io'||u.origin==='https://prashantkumar0075-hub.github.io')responses.push({origin:u.origin,path:u.pathname,status:r.status()})});p.on('requestfailed',r=>{let u=new URL(r.url());if(allowed.has(u.origin)&&u.origin!==local)failures.push({origin:u.origin,path:u.pathname,error:r.failure()?.errorText})});
 await p.goto(local+'/desk/');const panel=p.locator('#peer-audit');
 await panel.getByRole('button',{name:'Require & inspect'}).waitFor();
 assert.equal(seen.filter(x=>x.origin==='https://montbaga.github.io').length,0,'No remote contact before consent');
 await panel.getByRole('button',{name:'Require & inspect'}).click();
 const status=panel.locator('[role=status]');
 await status.getByText(/Independent result:|Independent inspection unavailable/).waitFor({timeout:35000});
 const result=await status.innerText();
 const bridge=seen.filter(x=>x.origin==='https://montbaga.github.io'&&x.path.endsWith('/bridge/action-bridge.html'));
 const canonical=seen.filter(x=>x.origin==='https://prashantkumar0075-hub.github.io'&&x.path.startsWith('/sendcheck-web/'));
 console.log(JSON.stringify({actualPeerRequest:bridge.length,actualPublicTargetRequests:canonical.length,target,result,blockedOrigins:[...new Set(blocked)],responses,failures,pageErrors:errors}));
 assert.equal(bridge.length,1,'exactly one actual peer iframe');
 assert.match(result,/Independent result: (CLEARED|CONDITIONS|HOLD|DENIED|INVALID)/);
 assert(canonical.length>0,'real inspection of canonical public target');
 assert.equal(errors.length,0);
 await context.close();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
