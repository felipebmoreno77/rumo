const {JSDOM}=require('../../auth-test-deps/node_modules/jsdom');
const fs=require('node:fs');
const assert=require('node:assert/strict');

const script=fs.readFileSync(__dirname+'/../catalogo/atlas/menu.js','utf8');
for(const route of ['profissoes/index.html','profissoes/ia/index.html']){
 const html=fs.readFileSync(__dirname+'/../cloudflare-dist/'+route,'utf8');
 const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://rumolearn.com.br/'+route});
 const {document,KeyboardEvent}=dom.window;
 dom.window.eval(script);
 const button=document.querySelector('#atlas-menu-button');
 const panel=document.querySelector('#atlas-menu');
 assert(button&&panel&&panel.hidden);
 button.click();
 assert.equal(panel.hidden,false);
 assert.equal(button.getAttribute('aria-expanded'),'true');
 assert.equal(document.activeElement.id,'atlas-menu-close');
 assert.equal(panel.querySelector('a[href="/"]').textContent.includes('Tela inicial'),true);
 assert(panel.querySelector('a[href="/app"]'));
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert(panel.hidden);
 assert.equal(document.activeElement,button);
 button.click();
 document.querySelector('#atlas-menu-shade').click();
 assert(panel.hidden);
 dom.window.close();
}
console.log('Menu do atlas abre e fecha no catálogo e nas profissões.');
