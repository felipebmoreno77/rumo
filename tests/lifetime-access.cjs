const {test}=require('node:test'),assert=require('node:assert/strict');
const {createAuthHandler}=require('../netlify/functions/auth.cjs');
const env={APP_ORIGIN:'https://rumo.example',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test-public'};
const handler=createAuthHandler(env),user={id:'buyer',email:'buyer@example.com',email_confirmed_at:'today'};
const call=body=>handler({httpMethod:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/json',cookie:'__Host-rumo-access=test-access'},body:JSON.stringify(body)});
test('não inicia novo Pix manual e mantém aprovação restrita à administração',async()=>{
 let rpc=0;global.fetch=async url=>{if(url.includes('/rest/'))rpc++;return Response.json(user)};
 for(const operation of ['create','report'])assert.equal((await call({action:'license',operation,data:{}})).statusCode,400);
 assert.equal((await call({action:'license',operation:'approve',data:{}})).statusCode,403);
 assert.equal(rpc,0);
});
test('consulta não entrega código Pix legado ao cliente',async()=>{
 global.fetch=async(url,opts)=>url.includes('/rest/')?Response.json({state:'trial',allowed:true,pix:{payload:'legacy-pix-code'}}):Response.json(user);
 const r=await call({action:'license',operation:'status',data:{}});
 assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).pix,undefined);
});
test('vínculo exige código do e-mail da compra e não libera por digitar endereço',async()=>{
 const requests=[];
 global.fetch=async(url,opts)=>{
  requests.push({url,body:opts?.body&&JSON.parse(opts.body)});
  if(url.endsWith('/auth/v1/user'))return Response.json(user);
  if(url.endsWith('/auth/v1/otp'))return Response.json({});
  if(url.endsWith('/auth/v1/verify'))return Response.json({user:{...user,email:'purchase@example.com'},access_token:'verified-otp'});
  if(url.includes('/rest/v1/rpc/rumo_link_purchase')){assert.equal(opts.headers.Authorization,'Bearer verified-otp');return Response.json(true)}
  return Response.json({});
 };
 const send=await call({action:'purchaseCode',email:'purchase@example.com'});
 assert.equal(send.statusCode,200);
 assert.equal(requests.find(r=>r.url.endsWith('/auth/v1/otp')).body.create_user,false);
 assert(!requests.some(r=>r.url.includes('rumo_link_purchase')));
 const invalid=await call({action:'purchaseLink',email:'purchase@example.com',code:'123'});
 assert.equal(invalid.statusCode,400);
 const link=await call({action:'purchaseLink',email:'purchase@example.com',code:'123456'});
 assert.equal(link.statusCode,200);
 assert(requests.some(r=>r.url.includes('rumo_link_purchase')));
});
