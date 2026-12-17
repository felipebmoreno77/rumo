'use strict';
const fs=require('node:fs');
const path=require('node:path');
const atlas=path.join(__dirname,'atlas');
const {careers,areas,meta}=require('./atlas/dados.json');
const legacyNames=Object.fromEntries(require('./profissoes.cjs').dados.map(([slug,name])=>[slug,name]));
const days=goal=>[
 ['Defina a entrega',`Defina ${goal.toLowerCase()} e para quem isso seria útil.`],
 ['Busque referências','Compare dois exemplos públicos e anote uma ideia de cada um.'],
 ['Faça um rascunho','Desenhe uma primeira versão em papel.'],
 ['Construa uma versão',goal+'.'],
 ['Teste com um exemplo','Experimente sua versão e registre uma dificuldade concreta.'],
 ['Revise','Corrija a dificuldade encontrada e compare com a primeira versão.'],
 ['Apresente','Mostre o resultado e registre no Passaporte o que gostaria de repetir.']
];
const shell=title=>`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Rumo</title><meta name="description" content="Conheça profissões, referências de salário e projetos de sete dias no Rumo."><link rel="stylesheet" href="/profissoes/catalogo.css"></head><body><header><a href="/" class="logo" aria-label="Rumo, página inicial">rumo<span>.</span></a><nav><a href="/profissoes/">Explorar</a><a href="/profissoes/#catalogo">Todas as profissões</a></nav></header><main id="app"></main><footer><a href="/">rumo.</a> <span>Descubra o que te move. Construa seu futuro.</span></footer><script src="/profissoes/data.js"></script><script src="/profissoes/app.js"></script></body></html>`;
function gerar(out){
 const dir=path.join(out,'profissoes');fs.mkdirSync(dir,{recursive:true});
 fs.cpSync(path.join(atlas,'img'),path.join(dir,'img'),{recursive:true});
 fs.copyFileSync(path.join(atlas,'catalogo.css'),path.join(dir,'catalogo.css'));
 fs.copyFileSync(path.join(atlas,'app.js'),path.join(dir,'app.js'));
 fs.writeFileSync(path.join(dir,'data.js'),`const careers=${JSON.stringify(careers)};const areas=${JSON.stringify(areas)};const meta=${JSON.stringify(meta)};`);
 fs.writeFileSync(path.join(dir,'index.html'),shell('Atlas de profissões'));
 const projects={};
 for(const p of careers){
  const place=path.join(dir,p.slug);fs.mkdirSync(place,{recursive:true});
  fs.writeFileSync(path.join(place,'index.html'),shell(p.title));
  projects[p.slug]={name:p.title,legacyName:legacyNames[p.slug]||null,k:p.k,days:days(p.goal)};
 }
 return projects;
}
module.exports={gerar,careers};
