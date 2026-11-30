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
