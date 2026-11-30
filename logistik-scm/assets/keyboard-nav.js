'use strict';
(() => {
 const editableSelector='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
 document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  if(event.target instanceof Element&&event.target.closest(editableSelector))return;
  const id=event.key==='ArrowLeft'?'pageNavigation-prev':'pageNavigation-next';
  const link=document.getElementById(id);
  if(!(link instanceof HTMLAnchorElement)||link.getAttribute('aria-disabled')==='true'||!link.href)return;
  event.preventDefault();
  window.location.assign(link.href);
 });
})();
