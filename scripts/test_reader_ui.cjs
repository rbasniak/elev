'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','logistik-scm','assets','reader-ui.js'),'utf8');

function reader(preferred='da'){
 const listeners=new Map(),storage=new Map([['elev:lang',JSON.stringify(preferred)]]),enabled=[];
 const buttons=['da','en','pt'].map(lang=>({
  dataset:{setLang:lang},attributes:{},
  setAttribute(name,value){this.attributes[name]=value;},
  addEventListener(name,fn){this[name]=fn;}
 }));
 const panels=['da','en','pt'].map(lang=>({dataset:{bookLang:lang,available:String(lang==='da')},hidden:lang!=='da'}));
 const notice={hidden:true,textContent:''},back={dataset:{readerLabel:'contents'},textContent:''};
 const document={
  documentElement:{lang:'da'},body:{dataset:{}},
  getElementById(id){return id==='translation-notice'?notice:null;},
  querySelector(selector){return selector==='[data-book-lang="da"]'?panels[0]:null;},
  querySelectorAll(selector){
   return {'[data-set-lang]':buttons,'[data-reader-label]':[back],'[data-book-lang]':panels}[selector]||[];
  },
  addEventListener(name,fn){listeners.set(name,fn);},dispatchEvent(){}
 };
 const window={addEventListener(){},vocabulary:{enable(value){enabled.push(value);}}};
 const localStorage={getItem(key){return storage.get(key)||null;},setItem(key,value){storage.set(key,value);}};
 vm.runInNewContext(source,{window,document,localStorage,CustomEvent:class {},URLSearchParams,setTimeout,clearTimeout});
 return {document,buttons,panels,notice,back,enabled,storage,window,choose(lang){buttons.find(b=>b.dataset.setLang===lang).click();}};
}

test('unavailable translations keep Danish content and identify the fallback',()=>{
 const app=reader('pt');
 assert.equal(app.document.documentElement.lang,'pt-BR');
 assert.equal(app.buttons[2].attributes['aria-pressed'],'true');
 assert.equal(app.panels[0].hidden,false);
 assert.equal(app.panels[2].hidden,true);
 assert.match(app.notice.textContent,/ainda não está disponível/i);
 assert.equal(app.notice.hidden,false);
 assert.equal(app.enabled.at(-1),false);
});

test('language changes persist and enable vocabulary only in Danish',()=>{
 const app=reader();
 assert.equal(app.enabled.at(-1),true);
 app.choose('en');
 assert.equal(app.storage.get('elev:lang'),'"en"');
 assert.equal(app.enabled.at(-1),false);
 assert.equal(app.back.textContent,'← Contents');
 app.choose('da');
 assert.equal(app.storage.get('elev:lang'),'"da"');
 assert.equal(app.notice.hidden,true);
 assert.equal(app.enabled.at(-1),true);
});

test('available translations replace the source without an unavailable notice',()=>{
 const app=reader();
 app.panels[1].dataset.available='true';
 app.choose('en');
 assert.equal(app.panels[0].hidden,true);
 assert.equal(app.panels[1].hidden,false);
 assert.equal(app.notice.hidden,true);
 assert.equal(app.enabled.at(-1),false);
});

function preparedReader(entries,preferred='da'){
 const storage=new Map([['elev:lang',JSON.stringify(preferred)]]),enabled=[],scrolls=[];
 class Node {
  constructor(text=''){this.textContent=text;this.dataset={};this.hidden=false;this.children=[];this.parent=null;this.classList={add(){}};this.top=200;}
  append(child){if(child.parent)child.parent.children.splice(child.parent.children.indexOf(child),1);child.parent=this;this.children.push(child);}
  insertBefore(child,before){if(child.parent)child.parent.children.splice(child.parent.children.indexOf(child),1);child.parent=this;this.children.splice(this.children.indexOf(before),0,child);}
  getBoundingClientRect(){return {top:this.top,width:10,height:10};}
  setAttribute(){}
 }
 const buttons=['da','en','pt'].map(language=>({
  dataset:{setLang:language},setAttribute(){},addEventListener(name,fn){this[name]=fn;}
 }));
 const panels=['da','en','pt'].map(language=>{
  const node=new Node();node.dataset={bookLang:language,available:String(language==='da')};node.hidden=language!=='da';return node;
 });
 const source=new Node(),container=new Node(),notice=new Node();
 source.dataset.pageid='13';source.top=400;
 const texts=entries.map(entry=>{const node=new Node(entry.da);node.top=400;return node;});
 source.querySelectorAll=()=>texts;container.append(source);
 const document={
  documentElement:{lang:'da'},body:{dataset:{}},
  getElementById(id){return {primaryPage:source,svgcontent:container,'translation-notice':notice}[id]||null;},
  querySelector(selector){
   if(selector==='[data-book-lang]:not([hidden])')return panels.find(panel=>!panel.hidden)||null;
   const match=selector.match(/^\[data-book-lang="(da|en|pt)"\]$/);
   return match?panels.find(panel=>panel.dataset.bookLang===match[1]):null;
  },
  querySelectorAll(selector){return {'[data-set-lang]':buttons,'[data-reader-label]':[],'[data-book-lang]':panels}[selector]||[];},
  createElement(){return new Node();},addEventListener(){},dispatchEvent(){}
 };
 const window={scmTranslation:{page:'0013',entries},addEventListener(){},scrollBy(x,y){scrolls.push(y);},vocabulary:{enable(value){enabled.push(value);}}};
 const localStorage={getItem(key){return storage.get(key)||null;},setItem(key,value){storage.set(key,value);}};
 vm.runInNewContext(sourceCode(),{window,document,localStorage,CustomEvent:class {},URLSearchParams,setTimeout,clearTimeout});
 return {source,container,panels,notice,enabled,scrolls,choose(language){buttons.find(button=>button.dataset.setLang===language).click();}};
}
function sourceCode(){return source;}

test('prepared placeholders show Danish text and keep the original figures accessible',()=>{
 const app=preparedReader([{id:'p0013-t0001',da:'Kilde ',en:'Kilde ',pt:'Kilde '}],'pt');
 assert.equal(app.panels[2].children[0].textContent,'Kilde ');
 assert.equal(app.panels[2].children[0].lang,'da');
 assert.equal(app.notice.hidden,false);
 assert.match(app.notice.textContent,/dinamarquês/);
 assert.equal(app.source.parent.className,'original-reference');
 assert.equal(app.enabled.at(-1),false);
});

test('edited translation and blank fallback switch live while retaining the matching passage',()=>{
 const app=preparedReader([{id:'p0013-t0001',da:'Kilde',en:'Source',pt:''}]);
 app.choose('en');
 assert.equal(app.panels[1].children[0].textContent,'Source');
 assert.equal(app.panels[1].children[0].lang,'en');
 assert.equal(app.notice.hidden,true);
 assert.equal(app.scrolls.at(-1),-200);
 app.choose('pt');
 assert.equal(app.panels[2].children[0].textContent,'Kilde');
 assert.equal(app.panels[2].children[0].lang,'da');
 assert.equal(app.notice.hidden,false);
 app.choose('da');
 assert.equal(app.source.parent,app.container);
 assert.equal(app.panels[2].hidden,true);
 assert.equal(app.enabled.at(-1),true);
});

test('invalid catalog keeps the original fallback instead of misaligning text',()=>{
 const app=preparedReader([{id:'wrong',da:'Kilde',en:'Source',pt:'Fonte'}],'en');
 assert.equal(app.panels[0].hidden,false);
 assert.equal(app.panels[1].hidden,true);
 assert.match(app.notice.textContent,/not available/i);
});

test('figure-only pages keep their original and warn translations are unavailable',()=>{
 const app=preparedReader([],'en');
 assert.equal(app.notice.hidden,false);
 assert.equal(app.source.parent.className,'original-reference');
 assert.equal(app.panels[1].children.length,0);
});
