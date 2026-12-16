const fs=require('node:fs');
const path=require('node:path');
const {areas,dados}=require('./profissoes.cjs');
const etapas=(entrega)=>[
 ['Defina a entrega',entrega+'. Escreva para quem isso seria útil.'],
 ['Busque referências','Compare dois exemplos públicos. Anote uma ideia de cada um.'],
 ['Faça um rascunho','Desenhe a primeira versão em papel. Marque a parte que precisa testar.'],
 ['Construa uma versão',entrega+'. Use seu rascunho como guia.'],
 ['Teste com um exemplo','Experimente a versão como se fosse a primeira vez. Anote uma dificuldade concreta.'],
 ['Revise','Corrija a dificuldade que encontrou. Compare o antes e o depois.'],
 ['Apresente','Mostre sua entrega e explique uma escolha. Registre no Passaporte o que gostaria de repetir.']
];
const nota='Faixa de mercado no Brasil. Não é promessa de salário: varia com cidade, experiência e tipo de contrato.';
function layout(title,body){return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Rumo</title><link rel="stylesheet" href="/profissoes/catalogo.css"><main><nav><a href="/">rumo.</a><a href="/profissoes/">Profissões</a></nav>${body}</main></html>`;}
function gerar(out){
 const dir=path.join(out,'profissoes');fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'catalogo.css'),`*{box-sizing:border-box}body{margin:0;background:#101210;color:#f4f6ef;font:17px/1.6 system-ui,sans-serif}main{max-width:800px;margin:auto;padding:24px clamp(16px,5vw,48px) 72px}nav{display:flex;justify-content:space-between;margin-bottom:3rem}a{color:#c7ff62;text-underline-offset:.22em}h1{font-size:clamp(2rem,7vw,4rem);line-height:1.05;letter-spacing:-.045em;overflow-wrap:anywhere}h2{line-height:1.2}section{border-top:1px solid #394037;padding:1em 0}small{color:#c2caba}li{margin:.6em 0}.btn{display:inline-block;background:#c7ff62;color:#101210;padding:.65rem 1rem;border-radius:.6rem;text-decoration:none;font-weight:700}a:focus-visible,button:focus-visible{outline:3px solid white;outline-offset:3px}button{font:inherit;cursor:pointer}textarea{width:100%}`);
 const catalog=Object.entries(areas).map(([k,title])=>{
 const rows=dados.filter(row=>row[2]===k);
 return `<section id="${k}"><h2>${title}</h2>${rows.length?'<ul>'+rows.map(([slug,name])=>`<li><a href="/profissoes/${slug}/">${name}</a></li>`).join('')+'</ul>':'<p>Ainda sem profissão com dados confirmados nesta área.</p>'}</section>`;
 });
 fs.writeFileSync(path.join(dir,'index.html'),layout('Profissões','<h1>Profissões por área</h1>'+catalog.join('')));
 const projects={};
 for(const [slug,name,k,topic,daily,goal,subjects,clt,rh] of dados){
 const days=etapas(goal);projects[slug]={name,k,days};
 const url='/profissoes/'+slug+'/';
 const html=`<small>${areas[k]} · ${topic}</small><h1>${name}</h1><section><h2>O que essa pessoa faz no dia a dia</h2><p>${daily}</p></section><section><h2>Quanto ganha</h2>${clt?`<h3>Admissão CLT · Novo Caged (MTE)</h3><p>Out/2025 a set/2026 · salário mensal em reais</p><p>${clt.replace(/\d[\d.]*/g,'R$ $&')}</p>`:''}${rh?`<h3>Faixa de mercado experiente · Robert Half 2026</h3><p>Guia Salarial 2026 · salário mensal projetado, do percentil 25 ao 75. Os níveis indicam o cargo pesquisado.</p>${rh.split('; ').map(t=>'<p>'+t.replace(/\d[\d.]*/g,'R$ $&')+'</p>').join('')}`:''}<small>${nota}</small></section><section><h2>Como chegar lá</h2><p>Matérias para explorar na escola: ${subjects}.</p><p>Curso e duração típica: em confirmação.</p></section><section><h2>Teste em 7 dias</h2><p><strong>${goal}.</strong></p><p>Use papel e lápis ou um editor gratuito no celular. Você pode apresentar um protótipo em papel.</p><ol>${days.map(([t,d])=>`<li><strong>${t}.</strong> ${d}</li>`).join('')}</ol><a class="btn" href="/?comprar=1&profissao=${slug}">Iniciar projeto no Rumo</a></section><section><h2>Compartilhar com um responsável</h2><p>Envie o link público desta profissão. O resumo dos dias registrados fica no seu Passaporte.</p><a href="https://wa.me/?text=${encodeURIComponent(name+' · https://rumolearn.com.br'+url)}" rel="noreferrer">Enviar link pelo WhatsApp</a></section>`;
 fs.mkdirSync(path.join(dir,slug),{recursive:true});fs.writeFileSync(path.join(dir,slug,'index.html'),layout(name,html));
 }
 return projects;
}
module.exports={gerar};
