'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),out=path.join(root,'cloudflare-dist');
const auth=fs.readFileSync(path.join(root,'netlify/functions/auth.cjs'),'utf8');
// Núcleo sem dependências Node. O empacotamento copia o código estático; não usa eval em runtime.
if(/\brequire\s*\(/.test(auth))throw Error('O núcleo Auth ganhou uma dependência que precisa ser adaptada para Cloudflare.');
new vm.Script(auth);
const adapter=fs.readFileSync(path.join(root,'cloudflare/worker.mjs'),'utf8');
const cookies=fs.readFileSync(path.join(root,'cloudflare/cookies.html'),'utf8');
const news=fs.readFileSync(path.join(root,'cloudflare/novidade.html'),'utf8');
function page(name){
 const html=fs.readFileSync(path.join(root,'public',name),'utf8');
 if(!html.includes('</body>'))throw Error('Fim de página ausente em '+name);
 return html.replace('</body>',()=>news+cookies+'</body>');
}
fs.mkdirSync(out,{recursive:true});
// Limpa apenas a pasta gerada fixa do projeto, antes de copiar os arquivos públicos.
for(const name of fs.readdirSync(out))fs.rmSync(path.join(out,name),{recursive:true,force:true});
fs.cpSync(path.join(root,'public'),out,{recursive:true});
const projects=require('../catalogo/gerar.cjs').gerar(out);
const paidHtml=page('index.html').replace('const careerProjects={};',()=> 'const careerProjects='+JSON.stringify(projects)+';').replaceAll('/.netlify/functions/auth','/api/auth');
const worker=adapter+'\nconst authModule=(()=>{const exports={};\n'+auth+'\nreturn exports;})();\nconst protectedHtml='+JSON.stringify(paidHtml)+';\nexport default createRumoWorker(authModule.createAuthHandler,protectedHtml);\n';
const html=page('storefront.html');
fs.writeFileSync(path.join(out,'index.html'),html.replaceAll('/.netlify/functions/auth','/api/auth'));
fs.writeFileSync(path.join(out,'_worker.js'),worker);
fs.writeFileSync(path.join(out,'_routes.json'),JSON.stringify({version:1,include:['/app','/app/','/api/*','/.netlify/functions/*'],exclude:[]},null,2)+'\n');
fs.copyFileSync(path.join(root,'cloudflare/_headers'),path.join(out,'_headers'));
console.log('Cloudflare: vitrine pública preparada; aplicativo completo protegido no Worker.');
