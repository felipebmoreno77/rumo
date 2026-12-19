const {JSDOM}=require('../../auth-test-deps/node_modules/jsdom');
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/../public/storefront.html','utf8');
const pause=()=>new Promise(resolve=>setTimeout(resolve,100));
async function boot(state='expired',url='https://rumo.example/?comprar=1',checkoutOpen=true,checkoutAmountCents=4990){
 const calls=[];
 const dom=new JSDOM(html.replace('location.assign(nextUrl)','window.nextApp=nextUrl'),{
  url,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
   w.scrollTo=()=>{};
   w.fetch=async(_url,options)=>{
    const body=JSON.parse(options.body);calls.push(body);
    if(body.action==='session')return {ok:true,json:async()=>({user:{id:'buyer',email:'buyer@example.com'}})};
    if(body.action==='license')return {ok:true,json:async()=>({state,allowed:['trial','ready','admin','lifetime'].includes(state),amountCents:1990,checkoutOpen,checkoutPilot:false,checkoutAmountCents,checkoutUrl:checkoutOpen?'https://pay.kiwify.com.br/lbGVFFh':null})};
    if(body.action==='purchaseCode'||body.action==='purchaseLink')return {ok:true,json:async()=>({message:'Confira seu e-mail.'})};
    throw Error('Unexpected request: '+body.action);
   };
  }
 });
 await pause();return {dom,document:dom.window.document,calls};
}
(async()=>{
 for(const state of ['expired','ready','trial']){
  const {dom,document,calls}=await boot(state);
  const pay=document.querySelector('#kiwify-pay');assert(pay);
  assert.equal(pay.textContent.trim(),'Pagar →');
  assert.equal(pay.href,'https://pay.kiwify.com.br/lbGVFFh');
  assert.doesNotMatch(document.querySelector('.lp-page').textContent,/R\$ 5,90/);
  assert.match(document.querySelector('.lp-page').textContent,/recarregue a página, saia da conta e faça login novamente/);
  assert.match(document.querySelector('.lp-page').textContent,/cartão em até 2 parcelas/);
  assert.match(document.querySelector('.lp-page').textContent,/sem esperar a segunda fatura/);
  assert.match(document.querySelector('.lp-price').textContent,/49,90/);
  assert(!document.querySelector('#lp-copy'));
  assert(!document.querySelector('[data-license-action=create]'));
  assert(!document.querySelector('[data-license-action=copy]'));
  assert(!calls.some(call=>call.operation==='create'));
  document.querySelector('[data-license-action=refresh]').click();await pause();
  assert(calls.some(call=>call.operation==='status'));
  dom.window.close();
 }
 const paid=await boot('lifetime');assert(!paid.document.querySelector('#kiwify-pay'));assert(paid.document.querySelector('[data-license-action=enter]'));paid.dom.window.close();
 const pilot=await boot('expired','https://rumo.example/?comprar=1',true,590);
 assert.match(pilot.document.querySelector('.lp-page').textContent,/Kiwify cobrará R\$ 5,90/);
 pilot.dom.window.close();
 const admin=await boot('admin');assert(!admin.document.querySelector('#kiwify-pay'));admin.dom.window.close();
 const visitor=await boot('expired','https://rumo.example/?comprar=1',false);
 assert(!visitor.document.querySelector('#kiwify-pay'));
 assert(visitor.document.querySelector('button[disabled]').textContent.includes('Pagar'));
 visitor.dom.window.close();
 const link=await boot();const form=link.document.querySelector('#purchase-link');
 form.elements.namedItem('purchaseEmail').value='buyer2@example.com';
 form.querySelector('[value=send]').click();await pause();
 assert(link.calls.some(call=>call.action==='purchaseCode'&&call.email==='buyer2@example.com'));
 form.elements.namedItem('purchaseCode').value='123456';
 form.querySelector('[value=confirm]').click();await pause();
 assert(link.calls.some(call=>call.action==='purchaseLink'&&call.code==='123456'));
 link.dom.window.close();
 console.log('Checkout Kiwify: botão, preço, ausência do Pix direto, atualização de acesso e vínculo por código OK.');
})();
