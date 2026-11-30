'use strict';
(() => {
 const languages=['da','en','pt'];
 const labels={
  da:{contents:'← Indholdsfortegnelse',home:'← ELEV · Alle kurser',page:'Side',of:'af',previous:'Forrige side',next:'Næste side',unavailable:'',voice:'Dansk stemme er ikke tilgængelig på denne enhed.'},
  en:{contents:'← Contents',home:'← ELEV · All courses',page:'Page',of:'of',previous:'Previous page',next:'Next page',unavailable:'English translation is not available yet. The original Danish text is shown.',partial:'Some passages are identical to the Danish original or have no translation. Figures remain in Danish.',reference:'Show original page and figures (Danish)',voice:'A Danish voice is unavailable on this device.'},
  pt:{contents:'← Índice',home:'← ELEV · Todos os cursos',page:'Página',of:'de',previous:'Página anterior',next:'Próxima página',unavailable:'A tradução em português ainda não está disponível. O texto original em dinamarquês é exibido.',partial:'Alguns trechos são iguais ao original dinamarquês ou não têm tradução. As figuras permanecem em dinamarquês.',reference:'Mostrar página e figuras originais (dinamarquês)',voice:'Não há voz dinamarquesa disponível neste dispositivo.'}
 };
 let lang='da',toastTimer,audio=null,generation=0,initial=true;
 try{const saved=JSON.parse(localStorage.getItem('elev:lang'));if(languages.includes(saved))lang=saved;}catch{}
 const toast=text=>{const el=document.getElementById('toast');if(!el)return;el.textContent=text;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4200);};
 window.elev={get lang(){return lang;},toast};
 function stop(){generation++;if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null;}if('speechSynthesis' in window)window.speechSynthesis.cancel();}
 async function play(text){
  stop();if(lang!=='da')return;
  const ticket=generation,chunks=[];text=String(text).replace(/\s+/g,' ').trim();
  while(text.length>180){let pos=text.lastIndexOf(' ',180);if(pos<40)pos=180;chunks.push(text.slice(0,pos));text=text.slice(pos).trim();}
  if(text)chunks.push(text);
  for(let i=0;i<chunks.length;i++){
   if(ticket!==generation)return;
   try{await new Promise((resolve,reject)=>{const a=new Audio();audio=a;a.referrerPolicy='no-referrer';a.src='https://translate.google.com/translate_tts?'+new URLSearchParams({ie:'UTF-8',client:'tw-ob',tl:'da',q:chunks[i]});a.onended=resolve;a.onerror=reject;a.play().catch(reject);});}
   catch{if(ticket!==generation)return;if(!('speechSynthesis' in window)){toast(labels[lang].voice);return;}const utterance=new SpeechSynthesisUtterance(chunks.slice(i).join(' '));utterance.lang='da-DK';speechSynthesis.speak(utterance);return;}
  }
  audio=null;
 }
 window.studyTts={play,stop};
 function prepareTranslations(){
  const catalog=window.scmTranslation,source=document.getElementById('primaryPage'),container=document.getElementById('svgcontent');
  if(!catalog||!source||!container||!Array.isArray(catalog.entries)||String(Number(catalog.page))!==source.dataset.pageid)return null;
  const texts=[...source.querySelectorAll('text')],panels={};
  if(texts.length!==catalog.entries.length||catalog.entries.some((entry,i)=>!entry||entry.id!==`p${catalog.page}-t${String(i+1).padStart(4,'0')}`||entry.da!==texts[i].textContent||typeof entry.en!=='string'||typeof entry.pt!=='string'))return null;
  for(const language of ['en','pt']){
   const panel=document.querySelector(`[data-book-lang="${language}"]`);
   if(!panel)return null;
   panel.classList.add('translated-page');
   panels[language]=panel;
  }
  const reference=document.createElement('details'),summary=document.createElement('summary');
  reference.className='original-reference';reference.append(summary);container.append(reference);
  for(const language of ['en','pt']){
   const panel=panels[language],nodes=[];
   for(const entry of catalog.entries){
    const paragraph=document.createElement('p'),value=entry[language].trim()?entry[language]:entry.da;
    paragraph.dataset.translationId=entry.id;
    paragraph.lang=value.trim()===entry.da.trim()?'da':language==='pt'?'pt-BR':language;
    paragraph.textContent=value;
    panel.append(paragraph);nodes.push(paragraph);
   }
   panel.dataset.available='true';
   container.append(panel);
   panels[language]={element:panel,nodes,partial:!catalog.entries.length||catalog.entries.some(entry=>!entry[language].trim()||entry[language].trim()===entry.da.trim())};
  }
  return {source,container,reference,summary,texts,panels};
 }
 const prepared=prepareTranslations();
 function visibleTextAnchor(language){
  if(!prepared)return null;
  const nodes=language==='da'?prepared.texts:prepared.panels[language]?.nodes;
  if(!nodes?.length)return null;
  let best=null;
  nodes.forEach((node,index)=>{const rect=node.getBoundingClientRect();if(!rect.width&&!rect.height)return;const distance=Math.abs(rect.top-100);if(!best||distance<best.distance)best={index,top:rect.top,distance};});
  return best;
 }
 function setLanguage(next){
  if(!languages.includes(next))return;
  const anchor=!initial?visibleTextAnchor(lang):null;
  const previous=document.querySelector('[data-book-lang]:not([hidden])');
  const before=previous?.getBoundingClientRect();
  stop();lang=next;
  try{localStorage.setItem('elev:lang',JSON.stringify(lang));}catch{}
  document.documentElement.lang=lang==='pt'?'pt-BR':lang;
  document.body.dataset.lang=lang;
  document.querySelectorAll('[data-set-lang]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.setLang===lang)));
  document.querySelectorAll('[data-reader-label]').forEach(el=>{el.textContent=labels[lang][el.dataset.readerLabel];});
  for(const [id,key] of [['pageNavigation-prev','previous'],['pageNavigation-next','next']]){
   const link=document.getElementById(id);
   if(link&&link.getAttribute('href')){link.setAttribute('aria-label',labels[lang][key]);link.setAttribute('title',labels[lang][key]);}
  }
  const available=[...document.querySelectorAll('[data-book-lang]')].find(el=>el.dataset.bookLang===lang&&el.dataset.available==='true');
  if(prepared){
   for(const language of ['en','pt'])prepared.panels[language].element.hidden=language!==lang;
   prepared.reference.hidden=lang==='da';
   if(lang==='da')prepared.container.insertBefore(prepared.source,prepared.reference);
   else{prepared.summary.textContent=labels[lang].reference;prepared.reference.append(prepared.source);}
  }else document.querySelectorAll('[data-book-lang]').forEach(el=>{el.hidden=el!==(available||document.querySelector('[data-book-lang="da"]'));});
  const notice=document.getElementById('translation-notice');
  const partial=prepared&&lang!=='da'&&prepared.panels[lang].partial;
  if(notice){notice.textContent=partial?labels[lang].partial:available?'':labels[lang].unavailable;notice.hidden=Boolean(available)&&!partial;}
  if(anchor&&prepared){
   const target=lang==='da'?prepared.texts[anchor.index]:prepared.panels[lang].nodes[anchor.index];
   if(target)window.scrollBy(0,target.getBoundingClientRect().top-anchor.top);
  }else if(!initial&&before){
   const current=available||document.querySelector('[data-book-lang="da"]'),after=current?.getBoundingClientRect();
   if(after){const target=before.top<0&&before.height?before.top*after.height/before.height:before.top;window.scrollBy(0,after.top-target);}
  }
  initial=false;
  if(window.vocabulary)window.vocabulary.enable(lang==='da');
  document.dispatchEvent(new CustomEvent('elev:language',{detail:lang}));
 }
 document.querySelectorAll('[data-set-lang]').forEach(button=>button.addEventListener('click',()=>setLanguage(button.dataset.setLang)));
 document.addEventListener('keydown',event=>{if(event.key==='Escape')stop();});
 window.addEventListener('pagehide',stop);
 setLanguage(lang);
})();
