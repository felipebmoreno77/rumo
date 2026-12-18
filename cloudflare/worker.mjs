// Adaptador Web Fetch para o mesmo núcleo de autenticação usado na Netlify.
const securityHeaders={
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'strict-origin-when-cross-origin',
 'X-Frame-Options':'DENY',
 'Permissions-Policy':'camera=(), geolocation=()',
 'Strict-Transport-Security':'max-age=31536000'
};
function json(status,error){return new Response(JSON.stringify({error}),{status,headers:{...securityHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}})}
function staticContentType(path){
 if(path==='/'||path.endsWith('.html')||!path.split('/').pop().includes('.'))return 'text/html; charset=utf-8';
 if(path.endsWith('.css'))return 'text/css; charset=utf-8';
 if(path.endsWith('.js'))return 'text/javascript; charset=utf-8';
 if(path.endsWith('.svg'))return 'image/svg+xml';
 if(path.endsWith('.png'))return 'image/png';
 if(path.endsWith('.jpg')||path.endsWith('.jpeg'))return 'image/jpeg';
 if(path.endsWith('.webp'))return 'image/webp';
 if(path.endsWith('.ico'))return 'image/x-icon';
 return null;
}
async function readSmallBody(request,limit=4096){
 const length=Number(request.headers.get('content-length'));
 if(Number.isFinite(length)&&length>limit)throw new RangeError();
 if(!request.body)return '';
 const reader=request.body.getReader(),parts=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new RangeError()}parts.push(value)}
 }finally{reader.releaseLock()}
 const body=new Uint8Array(size);let offset=0;for(const p of parts){body.set(p,offset);offset+=p.byteLength}
 return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(body);
}
// O HMAC é verificado no Supabase com o token do Vault. O corpo não pode ser reserializado.
async function kiwifyWebhook(request,env){
 const url=new URL(request.url);
 const audited=(status,outcome,message)=>{
  // Nunca registrar URL, assinatura, corpo, e-mail ou identificadores do comprador.
  console.info('rumo.kiwify.webhook',JSON.stringify({outcome,httpStatus:status}));
  return message===undefined?Response.json({status:outcome},{headers:{...securityHeaders,'Cache-Control':'no-store'}}):json(status,message);
 };
 if(request.method!=='POST')return audited(405,'method_rejected','Use POST.');
 if(![env.APP_ORIGIN,env.APP_ADDITIONAL_ORIGIN].includes(url.origin))return audited(403,'origin_rejected','Domínio inválido.');
 const signatures=url.searchParams.getAll('signature');
 if(signatures.length!==1||!/^[0-9a-f]{40}$/.test(signatures[0]))return audited(401,'signature_rejected','Assinatura inválida.');
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return audited(415,'content_type_rejected','Envie JSON.');
 let raw;
 try{raw=await readSmallBody(request,65536);}catch(e){return audited(e instanceof RangeError?413:400,'body_rejected','Corpo inválido.');}
 try{
  const res=await fetch(new URL('/rest/v1/rpc/rumo_kiwify',env.SUPABASE_URL),{
   method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({p_raw:raw,p_signature:signatures[0]}),signal:AbortSignal.timeout(12000)
  });
  if(res.ok){
   const status=await res.json();
   if(status==='unauthorized')return audited(401,status,'Assinatura inválida.');
   if(status==='invalid')return audited(422,status,'Confira os dados do pedido.');
   if(['ignored','recorded','duplicate','restricted'].includes(status))
    return audited(200,status);
   if(status==='unconfigured')return audited(503,status,'Integração de pagamento indisponível.');
  }
 }catch{return audited(503,'upstream_error','Tente novamente.');}
 return audited(503,'upstream_error','Tente novamente.');
}
export function createRumoWorker(makeAuthHandler,protectedHtml=''){return {
 async fetch(request,env){
  const path=new URL(request.url).pathname.replace(/\/$/,'')||'/';
  if(path==='/api/kiwify/webhook')return kiwifyWebhook(request,env);
  if(path==='/app'){
   if(!['GET','HEAD'].includes(request.method))return json(405,'Método não permitido.');
   const origin=new URL(request.url).origin;
   if(![env.APP_ORIGIN,env.APP_ADDITIONAL_ORIGIN].filter(Boolean).includes(origin))return json(403,'Solicitação não autorizada.');
   try{
    const result=await makeAuthHandler({APP_ORIGIN:origin,SUPABASE_URL:env.SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_PUBLISHABLE_KEY})({httpMethod:'POST',headers:{origin,'content-type':'application/json',cookie:request.headers.get('cookie')||''},body:JSON.stringify({action:'license',operation:'status',data:{}})});
    const state=JSON.parse(result.body),headers=new Headers({...securityHeaders,'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'});
    for(const cookie of result.multiValueHeaders?.['Set-Cookie']||[])headers.append('Set-Cookie',cookie);
    if(result.statusCode===401||result.statusCode===403){headers.set('Location','/?entrar=1');return new Response(null,{status:302,headers});}
    if(result.statusCode!==200)return json(503,'Não foi possível verificar seu acesso. Recarregue a página em instantes.');
    if(state.allowed!==true){headers.set('Location','/?comprar=1');return new Response(null,{status:302,headers});}
    if(!protectedHtml)return json(503,'Aplicativo aguardando publicação.');
    headers.set('Content-Type','text/html; charset=utf-8');
    return new Response(request.method==='HEAD'?null:protectedHtml,{status:200,headers});
   }catch{return json(503,'Não foi possível verificar seu acesso. Tente novamente.');}
  }
  const api=path.startsWith('/api/')||path.startsWith('/.netlify/functions/');
  if(['/api/mentor','/.netlify/functions/mentor','/api/credits','/.netlify/functions/credits'].includes(path))return json(410,'O Mentor é gratuito e responde no aplicativo. Não há compra de créditos.');
  if(!['/api/auth','/.netlify/functions/auth'].includes(path)){
   if(api)return json(404,'Recurso não encontrado.');
   if(!env.ASSETS?.fetch)return json(503,'O aplicativo está aguardando a publicação dos arquivos.');
   const asset=await env.ASSETS.fetch(request);
   const type=asset.ok?staticContentType(path):null;
   if(!type)return asset;
   const headers=new Headers(asset.headers);
   headers.set('Content-Type',type);
   return new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,statusText:asset.statusText,headers});
  }
  if(request.method!=='POST')return json(405,'Método não permitido.');
  if(!env.APP_ORIGIN)return json(503,'O login ainda não foi conectado. Tente novamente depois.');
  const origin=request.headers.get('origin');
  const allowed=[env.APP_ORIGIN,env.APP_ADDITIONAL_ORIGIN].filter(Boolean);
  // Cada domínio só aceita formulários da própria origem. Nenhum curinga ou confiança no Host recebido.
  if(!allowed.includes(origin)||origin!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return json(403,'Solicitação não autorizada.');
  let body;try{body=await readSmallBody(request)}catch(e){return json(e instanceof RangeError?413:400,e instanceof RangeError?'Solicitação muito grande.':'Solicitação inválida.')}
  try{
   const result=await makeAuthHandler({APP_ORIGIN:origin,SUPABASE_URL:env.SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_PUBLISHABLE_KEY})({httpMethod:request.method,headers:Object.fromEntries(request.headers),body,isBase64Encoded:false});
   const headers=new Headers({...securityHeaders,...result.headers});
   for(const cookie of result.multiValueHeaders?.['Set-Cookie']||[])headers.append('Set-Cookie',cookie);
   return new Response(result.body,{status:result.statusCode,headers});
  }catch{return json(503,'Não foi possível validar sua conta. Tente novamente.')}
 }
}}
