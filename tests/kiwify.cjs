const {test}=require('node:test'),assert=require('node:assert/strict');
const url='https://rumolearn.com.br/api/kiwify/webhook';
const env={APP_ORIGIN:'https://rumolearn.com.br',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public'};
const raw='{"order_id":"9b1c2d3e-0000-4000-8000-000000000001","order_status":"paid","webhook_event_type":"order_approved"}';
const signature='bf18f352a4f981b91dfa3f6d8742a81080ab8c86';
test('Kiwify preserva corpo assinado, limita tamanho e exige confirmação do banco',async t=>{
 const {createRumoWorker}=await import('../cloudflare/worker.mjs');
 const worker=createRumoWorker(()=>{throw Error()});
 const send=(body=raw,query='?signature='+signature)=>worker.fetch(new Request(url+query,{method:'POST',headers:{'content-type':'application/json'},body}),env);
 assert.equal((await send(raw,'')).status,401);
 assert.equal((await send(raw,'?signature='+signature+'&signature='+signature)).status,401);
 assert.equal((await send('x'.repeat(65537))).status,413);
 let result='unauthorized',seen;
 t.mock.method(global,'fetch',async (route,opts)=>{
   assert.equal(String(route),env.SUPABASE_URL+'/rest/v1/rpc/rumo_kiwify');
   seen=JSON.parse(opts.body);
   if(!result)throw Error();
   return Response.json(result);
 });
 const body='  {"nome":"João"}\n';
 assert.equal((await send(body)).status,401);
 assert.deepEqual(seen,{p_raw:body,p_signature:signature});
 for(const [value,status] of [['recorded',200],['duplicate',200],['restricted',200],['ignored',200],['invalid',422],['unconfigured',503],[null,503]]){
  result=value;assert.equal((await send()).status,status);
 }
});
