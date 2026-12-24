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
const shell=title=>`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Rumo</title><meta name="description" content="Conheça profissões, referências de salário e projetos de sete dias no Rumo."><link rel="stylesheet" href="/profissoes/catalogo.css"></head><body>
<header><div class="brand"><button id="atlas-menu-button" class="menu-button" type="button" aria-label="Abrir menu" aria-controls="atlas-menu" aria-expanded="false"><span aria-hidden="true"></span></button><a href="/" class="logo" aria-label="Rumo, página inicial">rumo<span>.</span></a></div><nav class="header-links" aria-label="Profissões"><a href="/profissoes/">Explorar</a><a href="/profissoes/#catalogo">Todas as profissões</a></nav></header>
<button id="atlas-menu-shade" class="menu-shade" type="button" aria-label="Fechar menu" hidden></button><aside id="atlas-menu" class="menu-panel" role="dialog" aria-modal="true" aria-labelledby="atlas-menu-title" hidden><div class="menu-heading"><h2 id="atlas-menu-title">Menu</h2><button id="atlas-menu-close" class="menu-close" type="button" aria-label="Fechar menu">×</button></div><nav class="menu-links" aria-label="Navegação principal">
<a href="/app#home">Tela inicial<span>Voltar para o começo do Rumo</span></a>
<a href="/app#guide">Guia do app<span>Por onde começar e o que fazer depois</span></a>
<a href="/#how">Como funciona<span>Conheça os passos da exploração</span></a>
<a href="/app">Explorar o Rumo<span>Seu passo de hoje e próximos caminhos</span></a>
<a href="/app#question">Meu questionário<span>Continue suas 10 perguntas</span></a>
<a href="/app#results">Meu mapa<span>Seus caminhos e interesses</span></a>
<a href="/app#paths">Conhecer os caminhos<span>Explore os nove grupos de áreas</span></a>
<a href="/profissoes/" aria-current="page">Profissões<span>Áreas, carreiras e projetos de sete dias</span></a>
<a href="/app#routines">Rotinas e planos<span>Experimente um caminho na prática</span></a>
<a href="/app#creations">Minhas criações<span>Projetos, rascunhos e descobertas</span></a>
<a href="/app#passport">Passaporte<span>Registros da sua jornada</span></a>
<a href="/app#mentor">Mentor Rumo<span>Ajuda para os próximos passos</span></a>
<a href="/?comprar=1">Meu acesso<span>Pagamento e situação da conta</span></a>
<a href="/app#settings">Minha conta<span>Conta conectada e configurações</span></a>
<a href="/app#support">Suporte<span>Tire suas dúvidas com a gente</span></a>
<details class="menu-more"><summary>Seu próximo capítulo <span aria-hidden="true">⌄</span></summary><div class="menu-more-links">
<a href="/app#projects">Projetos por interesse</a><a href="/app#duo">Missão em dupla</a><a href="/app#compare">Comparar dois caminhos</a><a href="/app#achievements">Minhas conquistas</a><a href="/app#next">Meu próximo passo</a>
</div></details></nav></aside>
<main id="app"></main><footer><a href="/">rumo.</a> <span>Descubra o que te move. Construa seu futuro.</span></footer><script src="/profissoes/data.js"></script><script src="/profissoes/app.js"></script><script src="/profissoes/menu.js"></script></body></html>`;
function gerar(out){
 const dir=path.join(out,'profissoes');fs.mkdirSync(dir,{recursive:true});
 fs.cpSync(path.join(atlas,'img'),path.join(dir,'img'),{recursive:true});
 fs.copyFileSync(path.join(atlas,'catalogo.css'),path.join(dir,'catalogo.css'));
 fs.copyFileSync(path.join(atlas,'app.js'),path.join(dir,'app.js'));
 fs.copyFileSync(path.join(atlas,'menu.js'),path.join(dir,'menu.js'));
 fs.writeFileSync(path.join(dir,'data.js'),`const careers=${JSON.stringify(careers)};const areas=${JSON.stringify(areas)};const meta=${JSON.stringify(meta)};`);
 fs.writeFileSync(path.join(dir,'index.html'),shell('Atlas de profissões'));
 const projects={};
 for(const p of careers){
  const place=path.join(dir,p.slug);fs.mkdirSync(place,{recursive:true});
  fs.writeFileSync(path.join(place,'index.html'),shell(p.title));
  projects[p.slug]={name:p.title,legacyName:legacyNames[p.slug]||null,k:p.k,days:p.plan??days(p.goal)};
 }
 return projects;
}
module.exports={gerar,careers};
