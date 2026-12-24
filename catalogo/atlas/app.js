const app=document.querySelector('#app');
function safeText(value){
 return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function salaryPotential(p){
 if(p.market)return {amount:`R$ ${p.market.average} a R$ ${p.market.upper}`,context:`Média até teto de referência para ${p.market.job}`,source:'Portal Salário · dezembro de 2026',url:p.market.url};
 const guide={
  ia:['R$ 19.500 a R$ 27.100','Engenharia de IA · mercado experiente'],
  'cientista-de-dados':['R$ 14.700 a R$ 24.600','Ciência de dados · mercado experiente'],
  'full-stack':['R$ 6.050 a R$ 20.950','Desenvolvimento full-stack · de júnior a sênior'],
  mobile:['R$ 6.050 a R$ 21.800','Desenvolvimento mobile · de júnior a sênior']
 }[p.slug];
 return guide?{amount:guide[0],context:guide[1],source:'Guia Salarial Robert Half 2026 · percentis 25 a 75'}:null;
}
function salaryCard(p){
 const s=salaryPotential(p);
 return `<div class="potential"><b>Potencial de salário</b>${s?`<strong>${safeText(s.amount)}<span> / mês</span></strong><small>${safeText(s.context)} · ${safeText(s.source)}</small>`:'<span>Dados de mercado em confirmação.</span>'}</div>`;
}
function salaryDetail(p){
 const s=salaryPotential(p);
 return `<section class="box sal wide"><h2>Potencial de salário</h2>${s?`<strong class="salary-amount">${safeText(s.amount)} por mês</strong><p>${safeText(s.context)}.</p><p>Fonte: ${s.url?`<a href="${safeText(s.url)}" target="_blank" rel="noopener noreferrer">${safeText(s.source)}</a>`:safeText(s.source)}.</p>`:'<p>Dados de mercado em confirmação.</p>'}<small>Faixa de mercado no Brasil. Não é promessa de salário: varia com cidade, experiência e tipo de contrato.</small></section>`;
}
function educationDetail(p){
 return `<section class="box education"><h2>Faculdade ou formação</h2><p class="education-intro">Caminhos comuns para seguir nesta profissão</p><strong class="education-course">${safeText(p.course)}</strong><h3>Matérias da escola que ajudam</h3><p>${safeText(p.school)}.</p><small>O curso mais adequado pode variar conforme a função. Confira os requisitos da formação que você escolher.</small></section>`;
}
const card=p=>`<a class="card" href="/profissoes/${p.slug}/" style="--t:${meta[p.k][2]}"><div class="photo" style="background-image:url(/profissoes/img/thumbs/${p.img}.webp)"></div><div class="cardbody"><span class="pill">${meta[p.k][0]}</span><h3>${p.title}</h3><p>${p.daily.split('. ')[0]}.</p>${salaryCard(p)}</div></a>`;
const areaCard=k=>`<a class="area" href="/profissoes/#${k}" style="--t:${meta[k][2]};--photo:url(/profissoes/img/${meta[k][1]}.webp)"><span class="pill">${careers.filter(p=>p.k===k).length} profissões</span><h3>${areas[k]}</h3></a>`;
function home(){app.innerHTML=`<section class="hero"><div><span class="kicker">Atlas de profissões</span><h1>O que você quer<br><em>experimentar?</em></h1><p class="lead">Descubra o dia a dia de ${careers.length} profissões e escolha uma para testar por sete dias.</p><a class="btn" href="/profissoes/#catalogo">Ver todas as profissões</a></div><div class="hero-art" role="img" aria-label="Composição fotográfica de tecnologia e prototipagem"></div></section><div class="head"><h2>Explore por área</h2></div><div class="grid">${Object.keys(areas).map(areaCard).join('')}</div><div class="head"><h2>Três profissões para conhecer</h2></div><div class="grid">${['cientista-de-dados','design','educacao'].map(x=>card(careers.find(p=>p.slug===x))).join('')}</div>`;}
function catalog(k){app.innerHTML=`<div class="top"><a class="back" href="/profissoes/">‹ Voltar ao atlas</a><div class="kicker">Atlas de profissões</div><h1>Todas as <em>profissões.</em></h1><p class="lead">Escolha uma área ou procure pelo nome da profissão.</p></div><div class="tools"><input type="search" aria-label="Buscar profissão" placeholder="Buscar profissão"><select aria-label="Filtrar por área"><option value="">Todas as áreas</option>${Object.entries(areas).map(([id,t])=>`<option value="${id}">${t}</option>`).join('')}</select></div><p class="count" role="status"></p><div class="grid" id="cards"></div>`;
 const input=app.querySelector('input'),sel=app.querySelector('select');sel.value=areas[k]?k:'';
 const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function filter(){const found=careers.filter(p=>(!sel.value||sel.value===p.k)&&clean(p.title+' '+p.area+' '+p.course+' '+p.slug+' '+(p.aliases||[]).join(' ')).includes(clean(input.value.trim())));app.querySelector('.count').textContent=found.length?found.length+' '+(found.length===1?'profissão':'profissões'):'Nenhuma profissão nesta seleção.';document.querySelector('#cards').innerHTML=found.map(card).join('')||'<a class="btn" href="/profissoes/#catalogo" id="reset">Limpar filtros</a>';app.querySelector('#reset')?.addEventListener('click',()=>{input.value=sel.value='';filter()});}
 input.oninput=sel.onchange=filter;filter();}
function detail(p){const days=p.plan?.map(([,task])=>task)??['Defina a entrega e para quem ela seria útil.','Compare dois exemplos e anote uma escolha de cada um.','Desenhe o primeiro rascunho em papel.',p.goal,'Teste o que criou com um exemplo e registre uma dificuldade.','Revise um detalhe que atrapalhou o teste.','Apresente o resultado e registre o que gostaria de repetir.'];
 app.innerHTML=`<article class="detail"><div class="top"><a class="back" href="/profissoes/#${p.k}">‹ Voltar para ${meta[p.k][0]}</a><div><span class="pill" style="--t:${meta[p.k][2]}">${p.area}</span></div><h1>${p.title}</h1></div><img class="cover" src="/profissoes/img/${p.img}.webp" alt=""><div class="blocks"><section class="box"><h2>Como é o dia a dia?</h2><p>${p.daily}</p></section>${educationDetail(p)}${salaryDetail(p)}<section class="box wide"><h2>Teste em 7 dias</h2><p><strong>${p.goal}</strong></p><p>Materiais: papel, lápis ou um editor gratuito no celular.</p><ol>${days.map((t,i)=>`<li><strong>Dia ${i+1}.</strong> ${t}</li>`).join('')}</ol></section>${['ia','full-stack','mobile','vendas','social-media'].includes(p.slug)?'<section class="box wide"><h2>Trilha relacionada</h2><p>IA na prática: sites, aplicativos e bots para empresas locais.</p><small>Curso em preparação.</small></section>':''}</div><a class="btn" href="/?comprar=1&profissao=${p.slug}">Iniciar projeto no Rumo →</a> <a class="back" href="/profissoes/#catalogo">Explorar outras profissões</a></article>`;}
function render(){const slug=location.pathname.split('/').filter(Boolean)[1];const p=careers.find(x=>x.slug===slug);const key=location.hash.slice(1);if(p)detail(p);else if(key)catalog(key);else home();document.title=(p?p.title:'Atlas de profissões')+' · Rumo';window.scrollTo(0,0);}
window.addEventListener('hashchange',render);render();
