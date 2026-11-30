'use strict';
(() => {
 const languages=['da','en','pt'];
 const labels={
  da:{contents:'← Indholdsfortegnelse',home:'← ELEV · Alle kurser',page:'Side',of:'af',previous:'Forrige side',next:'Næste side',unavailable:'',voice:'Dansk stemme er ikke tilgængelig på denne enhed.'},
  en:{contents:'← Contents',home:'← ELEV · All courses',page:'Page',of:'of',previous:'Previous page',next:'Next page',unavailable:'English translation is not available yet. The original Danish text is shown.',partial:'Some passages are identical to the Danish original or have no translation. Images remain in Danish.',reference:'Show original page and figures (Danish)',voice:'A Danish voice is unavailable on this device.'},
  pt:{contents:'← Índice',home:'← ELEV · Todos os cursos',page:'Página',of:'de',previous:'Página anterior',next:'Próxima página',unavailable:'A tradução em português ainda não está disponível. O texto original em dinamarquês é exibido.',partial:'Alguns trechos são iguais ao original dinamarquês ou não têm tradução. As imagens permanecem em dinamarquês.',reference:'Mostrar página e figuras originais (dinamarquês)',voice:'Não há voz dinamarquesa disponível neste dispositivo.'}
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
   // The translated page is a copy of the original SVG page, so layout, fonts, colours, boxes and figures stay identical.
   const panel=panels[language],copy=source.cloneNode(true);
   copy.removeAttribute('id');copy.removeAttribute('data-pageid');copy.className='translated-svg';
   renameIds(copy,`-${language}`);
   const nodes=[...copy.querySelectorAll('text')];
   panel.append(copy);
   panel.dataset.available='true';
   container.append(panel);
   panels[language]={element:panel,nodes,fitted:false,partial:!catalog.entries.length||catalog.entries.some(entry=>!entry[language].trim()||entry[language].trim()===entry.da.trim())};
  }
  return {source,container,reference,summary,texts,panels,entries:catalog.entries};
 }
 function renameIds(root,suffix){
  const ids=new Map(),elements=[root,...root.querySelectorAll('*')];
  for(const el of elements)if(el.id){ids.set(el.id,el.id+suffix);el.id+=suffix;}
  if(!ids.size)return;
  for(const el of elements)for(const attr of [...(el.attributes||[])]){
   let value=attr.value.replace(/url\(\s*#([^)\s]+)\s*\)/g,(match,id)=>ids.has(id)?`url(#${ids.get(id)})`:match);
   if(/(^|:)href$/.test(attr.name)&&value.startsWith('#')&&ids.has(value.slice(1)))value='#'+ids.get(value.slice(1));
   if(value!==attr.value)el.setAttribute(attr.name,value);
  }
 }
 // The book's web fonts are subsets with Danish glyphs only; letters such as ç, ã and ê fall back to a similar local font of the same weight.
 function addFontFallback(node){
  const style=getComputedStyle(node),name=String(style.fontFamily||'').split(',')[0].replace(/["']/g,'').trim(),lower=name.toLowerCase();
  if(!name||/wingding|symbol|math|mt-extra/.test(lower))return;
  const stack=/caecilia|times/.test(lower)?'Georgia, Cambria, "Times New Roman", serif'
   :/compressed|condensed|narrow/.test(lower)?'"Fira Sans Extra Condensed", "Open Sans Condensed", "Arial Narrow", "Roboto Condensed", sans-serif'
   :'"Open Sans", "Segoe UI", Arial, sans-serif';
  node.style.fontFamily=`"${name}", ${stack}`;
  node.style.fontWeight=/semibold|medium/.test(lower)?'600':/bold|black|heavy/.test(lower)?'700':'400';
  node.style.fontStyle=/ital|oblique/.test(lower)?'italic':'normal';
  node.style.fontSynthesis='none';
 }
 // Geometry of every line in the copy's own coordinates (rotated or scaled lines keep their Danish width only).
 function lineBoxes(nodes){
  const boxes=nodes.map(node=>{try{const b=node.getBBox();return {x:b.x,mid:b.y+b.height/2,h:b.height,w:b.width,free:!node.hasAttribute('transform'),style:node.getAttribute('class')};}catch{return null;}});
  // Space available: at least the Danish width, extended to the right edge of its column (lines with the same start
  // and style) but never past the next text on the same baseline.
  for(const b of boxes){
   if(!b)continue;
   b.budget=b.w;
   if(!b.free||b.w<=1)continue;
   let right=b.x+b.w;
   for(const o of boxes)if(o&&o.free&&o.style===b.style&&Math.abs(o.x-b.x)<2)right=Math.max(right,o.x+o.w);
   for(const o of boxes)if(o&&o!==b&&o.free&&o.x>=b.x+b.w-1&&Math.abs(o.mid-b.mid)<b.h/2)right=Math.min(right,o.x-2);
   b.budget=Math.max(b.w,right-b.x);
  }
  return boxes;
 }
 // Consecutive lines of one justified paragraph: same style and start, regular line spacing, and every line except
 // the last filled the column in Danish. Words of the translation may move freely between these lines.
 function paragraphs(boxes){
  const groups=[];let group=[];
  const full=b=>b.w>=b.budget*.9;
  boxes.forEach((b,i)=>{
   const prev=group.length?boxes[group.at(-1)]:null,gap=prev&&b?b.mid-prev.mid:0;
   const continues=prev&&b&&b.free&&prev.free&&b.style===prev.style&&Math.abs(b.x-prev.x)<2&&full(prev)
    &&gap>b.h*.6&&gap<b.h*2.2&&(group.length<2||Math.abs(gap-group.gap)<group.gap*.15);
   if(continues){if(group.length===1)group.gap=gap;group.push(i);}
   else{if(group.length>1)groups.push(group);group=b&&b.free&&b.w>1?[i]:[];}
  });
  if(group.length>1)groups.push(group);
  return groups;
 }
 // Waits for the book's web fonts, otherwise the measured widths would belong to temporary fallback fonts.
 function fitTranslation(language){
  const panel=prepared?.panels[language];
  if(!panel||panel.fitted)return;
  panel.fitted=true;
  panel.nodes.forEach(node=>{try{node.getBBox();}catch{}});
  const fonts=document.fonts;
  if(fonts&&fonts.status==='loading'){
   panel.element.style.visibility='hidden';
   const done=()=>{panel.element.style.visibility='';if(panel.element.hidden)panel.fitted=false;else replaceLines(panel,language);};
   fonts.ready.then(done,done);
  }else replaceLines(panel,language);
 }
 // Replaces the Danish lines of a visible translated copy and keeps every line inside the space the Danish line used.
 function replaceLines(panel,language){
  const nodes=panel.nodes,boxes=lineBoxes(nodes),values=[],scale=new Map(),justify=new Set();
  nodes.forEach((node,i)=>{
   const entry=prepared.entries[i],value=entry[language].trim()?entry[language]:entry.da;
   values.push(value);
   node.setAttribute('data-translation-id',entry.id);
   node.setAttribute('lang',value.trim()===entry.da.trim()?'da':language==='pt'?'pt-BR':language);
   if(value===entry.da)return;
   node.removeAttribute('dx');node.removeAttribute('data-mappings');
   addFontFallback(node);
  });
  const canvas=document.createElement('canvas').getContext?.('2d');
  for(const group of canvas?paragraphs(boxes):[]){
   if(group.every(i=>values[i]===prepared.entries[i].da))continue;
   const words=group.map(i=>values[i]).join(' ').split(/\s+/).filter(Boolean);
   const style=getComputedStyle(nodes[group[0]]);
   canvas.font=`${style.fontStyle} 400 ${style.fontSize} ${style.fontFamily}`;
   const space=canvas.measureText(' ').width,sizes=words.map(word=>canvas.measureText(word).width);
   // Fit the words in the paragraph's lines with the mildest change: first a slightly smaller font (to 90%), then
   // also slightly condensed glyphs (to 87%), then a smaller font again (to 80%).
   const pack=(factor,condense)=>{
    const lines=group.map(()=>[]);let line=0,used=0;
    words.forEach((word,w)=>{
     const width=sizes[w]*factor,extra=lines[line].length?space*factor+width:width;
     if(lines[line].length&&used+extra>boxes[group[line]].budget*condense&&line<group.length-1){line++;used=width;}else used+=extra;
     lines[line].push(word);
    });
    return {lines,factor,fits:used<=boxes[group[line]].budget*condense};
   };
   const attempts=[];
   for(let f=1;f>.899;f-=.02)attempts.push([f,1]);
   for(let c=1.03;c<1.151;c+=.03)attempts.push([.9,c]);
   for(let f=.88;f>.799;f-=.02)attempts.push([f,1.15]);
   let result;
   for(const [f,c] of attempts){result=pack(f,c);if(result.fits)break;}
   const factor=result.factor;
   const last=result.lines.findLastIndex(line=>line.length);
   group.forEach((i,line)=>{
    nodes[i].textContent=result.lines[line].join(' ');
    nodes[i].setAttribute('lang',language==='pt'?'pt-BR':language);
    if(factor<1)scale.set(i,factor);
    if(line<last&&result.lines[line].length>1)justify.add(i);
    values[i]=null;
   });
  }
  nodes.forEach((node,i)=>{if(values[i]!==null&&values[i]!==prepared.entries[i].da)node.textContent=values[i];});
  for(const [i,factor] of scale){const size=parseFloat(getComputedStyle(nodes[i]).fontSize);if(size)nodes[i].style.fontSize=`${size*factor}px`;}
  const widths=nodes.map(node=>{try{return node.getBBox().width;}catch{return 0;}});
  nodes.forEach((node,i)=>{
   const budget=boxes[i]?.budget||0,ratio=budget>1?widths[i]/budget:0;
   if(justify.has(i)&&ratio<1){
    const gaps=(node.textContent.match(/ /g)||[]).length,size=parseFloat(getComputedStyle(node).fontSize)||12;
    const spacing=(budget-widths[i])/gaps;
    if(gaps&&spacing<size)node.style.wordSpacing=`${spacing}px`;
    return;
   }
   if(ratio<=1.01)return;
   // Long lines share the reduction between a slightly smaller font and horizontally condensed glyphs.
   if(ratio>1.08&&!scale.has(i)){
    const size=parseFloat(getComputedStyle(node).fontSize);
    if(size)node.style.fontSize=`${size*Math.max(.8,1/Math.sqrt(ratio))}px`;
   }
   node.setAttribute('textLength',String(budget));
   node.setAttribute('lengthAdjust','spacingAndGlyphs');
  });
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
   else{prepared.summary.textContent=labels[lang].reference;prepared.reference.append(prepared.source);fitTranslation(lang);}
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
