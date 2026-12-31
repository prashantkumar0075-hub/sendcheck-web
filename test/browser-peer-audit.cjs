const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve('site');
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
let partner,servers=[],browser;
const at=s=>'http://127.0.0.1:'+s.address().port;
async function serve(){return new Promise(ok=>{const s=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');let rel=decodeURIComponent(u.pathname).slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end('not found');}let b=fs.readFileSync(f);if(['desk/partner.mjs','desk/send_desk.network.json','desk/send_desk.hocon','desk/agent-manifest.json'].includes(rel)) b=Buffer.from(b.toString().replaceAll('https://prashantkumar0075-hub.github.io/sendcheck-web/',partner+'/').replaceAll('https://prashantkumar0075-hub.github.io',partner));res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Content-Type',mime[path.extname(f)]||'text/plain');res.end(b)});s.listen(0,'127.0.0.1',()=>ok(s))})}
(async()=>{
  servers.push(await serve(),await serve()); const desk=at(servers[0]);partner=at(servers[1]);
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  let bridgeCalls=0,mode='CLEARED';
  await context.route('**/*',r=>{
    const url=r.request().url();
    if(url==='https://montbaga.github.io/agent-customs/bridge/action-bridge.html'){
      bridgeCalls++;
      const response={ok:true,report:{network:partner+'/dear_firstname',host:new URL(partner).host,protocol:'open-agentic-web',deepCheck:false,verdict:mode,fingerprint:'1234abcdef01',counts:{critical:0,high:mode==='HOLD'?1:0,medium:0,low:0},conformance:'12/12 checks passed'}};
      // Synthetic local test fixture, no request reaches the real peer.
      return r.fulfill({contentType:'text/html',body:`<script>
const protocol="nsdeploy-actions-v1", payload=${JSON.stringify(response)}, expected=${JSON.stringify(partner+'/dear_firstname')};
const timer=setInterval(()=>parent.postMessage({protocol,type:'ready'},'*'),100);
onmessage=e=>{if(e.source!==parent||e.data.protocol!==protocol||e.data.type!=='connect')return;clearInterval(timer);const port=e.ports[0];port.onmessage=({data})=>{let value;if(data.type==='catalog')value=[{name:'inspect_agent_network',effect:'read',availability:'bridge'}];else if(data.type==='execute'&&data.name==='inspect_agent_network'&&JSON.stringify(data.args)===JSON.stringify({url:expected,deep:false})&&JSON.stringify(data.slyData)==='{}')value=payload;else return port.postMessage({id:data.id,ok:false,error:'unexpected payload'});port.postMessage({id:data.id,ok:true,value})};port.start();};
</script>`});
    }
    return url.startsWith(desk+'/')||url.startsWith(partner+'/')||url.startsWith('data:')?r.continue():r.abort();
  });
  const p=await context.newPage(), errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(desk+'/desk/'); await p.getByText('The calendar works without one.',{exact:false}).waitFor({timeout:15000});
  const audit=p.locator('#peer-audit'), row=p.locator('article.send').filter({has:p.getByRole('heading',{name:'Trial, day 3',exact:true})});
  assert.equal(bridgeCalls,0);
  await row.getByRole('button',{name:'Ask Dear FirstName'}).click(); await p.getByRole('button',{name:'Yes, ask'}).click();
  await row.getByText('Checks passed',{exact:true}).waitFor(); await row.getByRole('button',{name:'Lock the send'}).click();await row.getByRole('button',{name:'Locked. Unlock'}).waitFor();
  await audit.getByRole('button').click();
  await audit.getByText('Independent result: CLEARED',{exact:false}).waitFor();
  assert.equal(bridgeCalls,1);assert.equal(await row.getByRole('button',{name:'Locked. Unlock'}).count(),0);
  assert.equal(await row.getByRole('button',{name:'Lock the send'}).count(),0);
  await row.getByRole('button',{name:'Ask Dear FirstName'}).click();await row.getByText('Checks passed',{exact:true}).waitFor();
  await row.getByRole('button',{name:'Lock the send'}).click();await row.getByRole('button',{name:'Locked. Unlock'}).waitFor();
  mode='HOLD';await audit.getByRole('button').click();await audit.getByText('Independent result: HOLD',{exact:false}).waitFor();
  assert.equal(bridgeCalls,2);assert.equal(await row.getByRole('button',{name:'Lock the send'}).count(),0);assert.equal(await row.getByRole('button',{name:'Ask Dear FirstName'}).isDisabled(),true);
  await p.screenshot({path:'peer-audit-desktop.jpg',type:'jpeg',quality:85,fullPage:true});
  await p.setViewportSize({width:390,height:844});const box=await audit.boundingBox();assert(box.x>=0&&box.x+box.width<=390);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.screenshot({path:'peer-audit-mobile.jpg',type:'jpeg',quality:85,fullPage:true});
  assert.equal(errors.length,0);console.log(JSON.stringify({syntheticPeer:true,scope:'real browser cross-origin message channel against intercepted local fixture; no external peer contacted',bridgeCalls,workflow:'no automatic inspection; existing local lock; elective audit revokes lock; CLEARED demands a fresh draft pass before lock; HOLD revokes and disables checks',mobileWidth:box.width,errors}));
  await context.close();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();for(const s of servers)s.close()});
