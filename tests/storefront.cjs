const {JSDOM}=require('../../auth-test-deps/node_modules/jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/../public/storefront.html','utf8');
const bankPayload='00020101021126580014br.gov.bcb.pix01360fa5908f-a977-4422-8ef4-f832ed3394ba520400005303986540519.905802BR5915FELIPE B MORENO6007ATIBAIA62070503***6304009A';
const pause=()=>new Promise(r=>setTimeout(r,120));
async function boot(signed,state='ready',clipboardMode='missing',config={}){
 let current=state,order=null;const calls=[],copied=[],intervals=[];
 const source=html.replace("location.assign(nextUrl)","window.nextApp=nextUrl");
 const dom=new JSDOM(source,{url:config.url||'https://rumo.example/?comprar=1',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.scrollTo=()=>{};if(config.captureInterval)w.setInterval=(fn,ms)=>{intervals.push({fn,ms});return intervals.length;};if(config.fastTimeout){const schedule=w.setTimeout.bind(w);w.setTimeout=(fn,ms,...args)=>schedule(fn,ms===20000?25:ms,...args);}if(clipboardMode!=='missing')Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async value=>{if(clipboardMode.startsWith('denied'))throw new Error('Permissão negada');copied.push(value);}}});w.document.execCommand=command=>{if(command==='copy'&&clipboardMode==='denied-exec'){copied.push(w.document.activeElement.value);return true;}return false;};w.crypto.randomUUID=()=>config.randomUUID?config.randomUUID():'12345678-aaaa-1234-1234-123456789000';w.fetch=async(url,opts)=>{
  const b=JSON.parse(opts.body);calls.push(b);if(b.action==='session')return {ok:signed,status:signed?200:401,json:async()=>signed?{user:{id:'buyer',email:'buyer@example.com'}}:{error:'Entre'}};
  if(b.operation==='status'&&config.rejectStatus)return {ok:false,status:503,json:async()=>({error:'Falha de conexão'})};
  if(b.operation==='create'&&config.create){const custom=await config.create(w,opts,b);if(custom)return custom;}
  if(b.operation==='start')current='trial';
  if(b.operation==='create')order={id:'12345678-aaaa-1234-1234-123456789000',amountCents:1990,status:'pending'};
  if(b.operation==='status'&&config.overrideState){current=config.overrideState;if(current==='lifetime'&&order)order.status='approved';}
  return {ok:true,json:async()=>({allowed:['trial','lifetime','admin'].includes(current),admin:current==='admin',state:current,serverNow:new Date().toISOString(),trialExpiresAt:new Date(Date.now()+86400000).toISOString(),amountCents:1990,recipient:'Felipe Barbanera Moreno',order,pix:order?{payload:bankPayload,key:'0fa5908f-a977-4422-8ef4-f832ed3394ba',recipient:'Felipe Barbanera Moreno',reference:'RUMO12345678'}:null})};
 };}});await pause();return {dom,d:dom.window.document,calls,copied,intervals};
}
(async()=>{
 // Minha conta mostra a sessão sem iniciar teste ou redirecionar ao app.
 for(const state of ['ready','trial','expired','lifetime','admin']){
  const a=await boot(true,state,'missing',{url:'https://rumo.example/'});
  assert.equal(a.d.querySelector('.vitrine-account').textContent,'buyer@example.com');
  a.d.querySelector('.vitrine-account').click();await pause();
  assert.equal(a.d.querySelector('[data-account-email]').textContent,'buyer@example.com');
  assert.equal(a.d.activeElement.id,'account-title');
  assert.equal(a.dom.window.nextApp,undefined);assert(!a.calls.some(c=>c.operation==='start'));
  a.d.querySelector('.ra-card [data-act=checkout]').click();await pause();assert(a.d.querySelector('.lp-page'));
  a.d.querySelector('.vitrine-account').click();a.d.querySelector('.ra-card [data-act=logout]').click();await pause();
  assert.equal(a.d.querySelector('.vitrine-account').textContent,'Minha conta');
  a.d.querySelector('.vitrine-account').click();assert(a.d.querySelector('#ra-form'));assert(!a.d.querySelector('[data-account-email]'));
  a.dom.window.close();
 }

 let {dom,d,calls}=await boot(false);assert(d.querySelector('#ra-form'));d.querySelector('[data-auth-mode=signup]').click();assert(d.querySelector('[name=passwordConfirm]'));assert.equal(d.querySelector('[name=password]').minLength,10);dom.window.close();
 ({dom,d,calls}=await boot(true));assert(!calls.some(x=>x.operation==='start'));assert.match(d.querySelector('.lp-page').textContent,/19,90/);
 d.querySelector('[data-license-action=enter]').click();await pause();assert(calls.some(x=>x.operation==='start'));assert.equal(dom.window.nextApp,'/app');dom.window.close();
 ({dom,d,calls}=await boot(true,'expired'));assert(!d.querySelector('[data-license-action=enter]'));d.querySelector('[data-license-action=create]').click();await pause();assert(d.querySelector('#lp-copy'));assert(!d.querySelector('[data-license-action=report]'));assert(!d.querySelector('.lp-page').textContent.includes('Já fiz o Pix'));assert.match(d.querySelector('.lp-page').textContent,/Seu pedido já aparece para a administração/);
 const beforeCheck=calls.length;d.querySelector('[data-license-action=refresh]').click();await pause();assert(calls.slice(beforeCheck).every(c=>c.action==='license'&&c.operation==='status'));assert.match(d.querySelector('#lp-status').textContent,/liberação ainda está pendente/);assert(!d.querySelector('[data-license-action=enter]'));assert(!calls.some(x=>['report','approve'].includes(x.operation)));dom.window.close();
 // A consulta automática atende pedidos recém-gerados sem depender de autodeclaração.
 const pollingConfig={captureInterval:true},polling=await boot(true,'expired','missing',pollingConfig);
 polling.d.querySelector('[data-license-action=create]').click();await pause();const releaseTimer=polling.intervals.find(t=>t.ms===30000);assert(releaseTimer);
 const checks=polling.calls.filter(c=>c.operation==='status').length;await releaseTimer.fn();await pause();assert.equal(polling.calls.filter(c=>c.operation==='status').length,checks+1);assert(!polling.d.querySelector('[data-license-action=enter]'));
 pollingConfig.overrideState='lifetime';await releaseTimer.fn();await pause();assert(polling.d.querySelector('[data-license-action=enter]'));assert.match(polling.d.querySelector('.lp-page').textContent,/Seu acesso está liberado/);assert(!polling.calls.some(c=>['report','approve'].includes(c.operation)));polling.dom.window.close();
 // Entrar pela página inicial após o teste não pode deixar a compra travada.
 ({dom,d,calls}=await boot(true,'expired','missing',{url:'https://rumo.example/'}));
 d.querySelector('.home-hero [data-act=start]').click();await pause();
 assert(d.querySelector('.lp-page'));assert.equal(d.querySelector('[data-license-action=create]').disabled,false,'compra deve ficar disponível após verificar o acesso');
 assert.match(d.querySelector('[data-license-action=create]').textContent,/Pagar/);assert(!d.querySelector('.lp-page').textContent.includes('Preparando pedido'));
 d.querySelector('[data-license-action=create]').click();await pause();assert.equal(d.querySelector('#lp-copy').value,bankPayload);dom.window.close();
 ({dom,d,calls}=await boot(true,'lifetime'));assert(d.querySelector('[data-license-action=enter]'));assert(!d.querySelector('[data-license-action=create]'));dom.window.close();
 ({dom,d,calls}=await boot(true,'admin'));assert.match(d.querySelector('.lp-page').textContent,/isenta de pagamento/);assert.match(d.querySelector('.lp-page').textContent,/não precisa fazer o Pix/);assert(d.querySelector('[data-license-action=enter]'));assert(!d.querySelector('[data-license-action=create]'));assert(!d.querySelector('[data-license-action=report]'));assert(!calls.some(x=>['start','create','report'].includes(x.operation)));d.querySelector('[data-act=menu]').click();assert(d.querySelector('[data-act=checkout]'));dom.window.close();
 // Falha na consulta de acesso também devolve o controle da compra.
 const unavailable={url:'https://rumo.example/'};({dom,d,calls}=await boot(true,'expired','missing',unavailable));unavailable.rejectStatus=true;
 d.querySelector('.home-hero [data-act=start]').click();await pause();assert.equal(d.querySelector('[data-license-action=create]').disabled,false);assert.match(d.querySelector('.lp-error').textContent,/Falha de conexão/);dom.window.close();
 // O tempo limite recupera o botão e reutiliza a mesma identificação para não duplicar o pedido.
 let attempt=0,uuid=0;
 const timeoutCase=await boot(true,'expired','missing',{fastTimeout:true,randomUUID:()=> '12345678-aaaa-1234-1234-'+String(++uuid).padStart(12,'0'),create:async(w,opts)=>++attempt===1?new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new w.DOMException('Tempo esgotado','AbortError')),{once:true})):null});
 timeoutCase.d.querySelector('[data-license-action=create]').click();assert.match(timeoutCase.d.querySelector('[data-license-action=create]').textContent,/19,90/);assert.equal(timeoutCase.d.querySelector('[data-license-action=create]').disabled,true);await pause();
 assert.match(timeoutCase.d.querySelector('.lp-error').textContent,/conexão demorou/);assert.equal(timeoutCase.d.querySelector('[data-license-action=create]').disabled,false);
 timeoutCase.d.querySelector('[data-license-action=create]').click();await pause();assert.equal(timeoutCase.d.querySelector('#lp-copy').value,bankPayload);
 const createRequests=timeoutCase.calls.filter(c=>c.operation==='create');assert.equal(createRequests.length,2);assert.equal(createRequests[0].data.requestId,createRequests[1].data.requestId);assert.equal(uuid,1);timeoutCase.dom.window.close();
 // Resposta sem Pix ou com preço divergente não pode exibir uma cobrança incompleta.
 for(const malformed of [{state:'expired',amountCents:1990,order:null,pix:null},{state:'expired',amountCents:1,order:{amountCents:1,status:'pending'},pix:{payload:bankPayload}}]){
  const bad=await boot(true,'expired','missing',{create:async()=>({ok:true,json:async()=>malformed})});bad.d.querySelector('[data-license-action=create]').click();await pause();assert(!bad.d.querySelector('#lp-copy'));assert.match(bad.d.querySelector('.lp-error').textContent,/Pix de R\$ 19,90/);assert.equal(bad.d.querySelector('[data-license-action=create]').disabled,false);bad.dom.window.close();
 }
 for(const mode of ['ok','denied-exec','denied','missing']){
  const preview=await boot(true,'expired',mode),doc=preview.d;doc.querySelector('[data-license-action=create]').click();await pause();
  const key='0fa5908f-a977-4422-8ef4-f832ed3394ba';
  assert.equal(doc.querySelector('#lp-copy').value,bankPayload);
  assert(bankPayload.includes(key));assert(bankPayload.includes('540519.90'));
  assert.equal(doc.querySelectorAll('[data-license-action=copy]').length,1);
  assert(!doc.querySelector('[data-license-action=copy-key]'));
  assert.match(doc.querySelector('.lp-pix').textContent,/Pix Copia e Cola/);
  assert(!doc.querySelector('.lp-pix').textContent.includes('informe'));
  assert.match(doc.querySelector('.lp-pix').textContent,/já está preenchido/);
  assert.match(doc.querySelector('.lp-pix').textContent,/O Pix não leva o número do pedido/);
  doc.querySelector('[data-license-action=copy]').click();await pause();
  const toast=doc.querySelector('#lp-copy-toast');assert(toast);assert.equal(toast.getAttribute('role'),'status');
  if(mode==='ok'||mode==='denied-exec'){
   assert.equal(preview.copied.at(-1),bankPayload);assert.equal(toast.dataset.kind,'success');assert.match(toast.textContent,/Código Pix copiado com sucesso/);
  }else{
   assert.equal(preview.copied.length,0);assert.equal(doc.activeElement.id,'lp-copy');assert.equal(doc.activeElement.selectionEnd,bankPayload.length);assert.equal(toast.dataset.kind,'manual');assert(!toast.textContent.includes('sucesso'));
  }
  assert.match(doc.querySelector('#lp-status').textContent,/19,90/);
  assert(!preview.calls.some(x=>['report','approve'].includes(x.operation)));
  toast.querySelector('button').click();assert(!doc.querySelector('#lp-copy-toast'));preview.dom.window.close();
 }
 console.log('Compra: login, teste explícito, preço, bloqueio após expiração, consulta de liberação sem autodeclaração e acesso vitalício OK.');
})();
