const menuButton=document.querySelector('#atlas-menu-button');
const menuPanel=document.querySelector('#atlas-menu');
const menuShade=document.querySelector('#atlas-menu-shade');
const menuClose=document.querySelector('#atlas-menu-close');

function setMenuOpen(open){
 menuPanel.hidden=!open;
 menuShade.hidden=!open;
 menuButton.setAttribute('aria-expanded',String(open));
 document.body.classList.toggle('atlas-menu-open',open);
 if(open)menuClose.focus();
 else menuButton.focus();
}

menuButton.addEventListener('click',()=>setMenuOpen(true));
menuClose.addEventListener('click',()=>setMenuOpen(false));
menuShade.addEventListener('click',()=>setMenuOpen(false));
document.addEventListener('keydown',event=>{
 if(menuPanel.hidden)return;
 if(event.key==='Escape')setMenuOpen(false);
 if(event.key==='Tab'){
  const focusable=[...menuPanel.querySelectorAll('a,button,summary')].filter(element=>element.tagName==='SUMMARY'||!element.closest('details:not([open])'));
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 }
});
