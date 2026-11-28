const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto');
const html=fs.readFileSync('dist/help/index.html','utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
let checks=0;function ok(value,message){checks++;assert(value,message);}
class Element {
 constructor(tag='div'){this.tag=tag;this.children=[];this.events={};this.attributes={};this.value='';this.disabled=false;this._text='';this.dataset={};this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c)};}
 set textContent(v){this._text=String(v);this.children=[];} get textContent(){return this._text+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 append(...items){this.children.push(...items);} replaceChildren(){this.children=[];this._text='';}
 setAttribute(k,v){this.attributes[k]=v;} addEventListener(k,fn){this.events[k]=fn;}
 querySelectorAll(tag){return this.children.flatMap(c=>typeof c==='string'?[]:[...(c.tag===tag?[c]:[]),...c.querySelectorAll(tag)]);}
 get firstElementChild(){return this.children.find(c=>typeof c!=='string');} get firstChild(){return {textContent:this._text};}
 focus(){this.focused=true;} scrollIntoView(){} click(){if(!this.disabled)this.events.click?.({});}
}
function boot(options={}){
 const elements={};for(const id of ['messages','composer','question','clear','theme'])elements[id]=new Element();
 const topics=['start','import','mic','train'].map(id=>{const e=new Element('button');e.dataset.topic=id;e.textContent=id;return e;});
 const body=new Element(),events={},saved={value:options.value??null,writes:0};
 const c={console,document:{body,querySelector:s=>s==='.chat'?new Element():elements[s.slice(1)],querySelectorAll:()=>topics,createElement:tag=>new Element(tag)},localStorage:{getItem(){if(options.failRead)throw Error('denied');return saved.value;},setItem(k,v){if(options.failWrite)throw Error('full');saved.value=v;saved.writes++;}},window:{addEventListener:(k,fn)=>events[k]=fn,matchMedia:()=>({matches:false})},fetch(){throw Error('Unexpected network');},navigator:{mediaDevices:{getUserMedia(){throw Error('Unexpected microphone');}}}};
 elements.composer.requestSubmit=()=>elements.composer.events.submit({preventDefault(){}});
 vm.createContext(c);vm.runInContext(script,c);
 return {c,e:elements,body,events,saved,topics,run:s=>vm.runInContext(s,c),send(text){elements.question.value=text;elements.composer.requestSubmit();},last(){return elements.messages.children.at(-1).textContent;},buttons(){return elements.messages.children.at(-1).querySelectorAll('button');},choose(text){const b=this.buttons().find(b=>b.textContent===text);assert(b,'Missing '+text);b.click();}};
}
for(const [input,expected] of [['What sounds can my model detect?',/defines its sound labels/],['How do I train a model?',/Choose the sounds/],['How do I import my ZIP?',/compatible model backup/],['Where is my ZIP?',/cannot see files/],['My dog bark is not detected',/excluded from detections/],['Download the prototype ZIP',/Optional example model/]]){const b=boot();b.send(input);ok(expected.test(b.last()),input);if(!input.includes('prototype'))ok(!b.last().includes('Background Noise, Clap'),'General guidance must not prescribe example');}
for(const state of ['importError','micError'])for(const [input,expected] of [['What sounds can my model detect?',/defines its sound labels/],['Where is my ZIP?',/cannot see files/],['My dog bark is not detected',/excluded from detections/]]){const b=boot();b.run(`showReply(steps.${state},false)`);const old=b.buttons();b.send(input);ok(expected.test(b.last()),state+input);ok(old.every(x=>x.disabled),'Stale choices disabled');ok(b.run('activeStep === undefined'),'General reply closes recovery');}
for(const [state,input,expected] of [['importError','invalid labels',/training order/],['importError','missing model file: weights.bin',/referenced weight/],['importError','runtime did not load',/CDN/],['micError','permission denied',/Microphone to Allow/],['importError','model',/couldn’t match/],['micError','ZIP',/couldn’t match/]]){const b=boot();b.run(`showReply(steps.${state},false)`);b.send(input);ok(expected.test(b.last()),input);}
let b=boot();b.topics[1].click();b.choose('I selected my file');b.send('yes');ok(/Start listening/.test(b.last()),'Typed yes transition');b.choose('Troubleshoot the mic');b.choose('I clicked Block');b.choose('That worked');ok(/Glad/.test(b.last()),'Mic success');
b=boot();b.topics[2].click();b.choose('No permission prompt');b.choose('Still stuck');b.send('permission denied');ok(/Microphone to Allow/.test(b.last()),'Mic error recovery');b.send('cancel');ok(/closed/.test(b.last()),'Cancellation');b.send('How do I train a model?');ok(/Choose the sounds/.test(b.last()),'After cancel');b.e.clear.click();ok(b.e.messages.children.length===1,'Clear resets messages');ok(b.run('activeStep === undefined'),'Clear resets step');
b=boot();b.send('<img src=x onerror=alert(1)>');ok(b.e.messages.children[1].textContent.includes('<img'),'Literal user text');ok(!b.e.messages.querySelectorAll('img').length,'No injected element');
b=boot();b.send('Download the example model ZIP');const a=b.e.messages.querySelectorAll('a')[0];ok(a?.href==='./sound-model-prototype.zip','Adjacent ZIP');ok(a?.download==='sound-model-prototype.zip','Filename');ok(/generated sounds/.test(b.last()),'Example limitation');
for(const value of [null,'"dark"','bad','{}','"other"','"light"']){b=boot({value});ok(b.body.classes.has('light')===(value==='"light"'),'Stored theme');b.e.theme.click();ok(b.saved.value===(value==='"light"'?'"dark"':'"light"'),'JSON preference');}
b=boot({failRead:true,failWrite:true});b.e.theme.click();ok(b.body.classes.has('light'),'In-memory toggle survives denied storage');b.send('hello');ok(/Hi!/.test(b.last()),'Chat survives storage errors');
b=boot();b.saved.value='"light"';b.events.storage({key:'ssd_v2_theme'});ok(b.body.classes.has('light'),'External theme');ok(b.saved.writes===0,'No echo write');b.saved.value=null;b.events.storage({key:null});ok(!b.body.classes.has('light'),'Storage clear');b.saved.value='"light"';b.events.storage({key:'unrelated'});ok(!b.body.classes.has('light'),'Unrelated ignored');b.events.pageshow({persisted:true});ok(b.body.classes.has('light'),'Restored page');ok(b.e.theme.attributes['aria-label']==='Switch to dark theme','Accessible toggle');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);ok(new Set(ids).size===ids.length,'Unique IDs');
for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){if(/^(https?:|#)/.test(m[1]))continue;ok(fs.existsSync(path.resolve('dist/help',m[1])),'Asset '+m[1]);}
ok((html.match(/aria-current="page"/g)||[]).length===2,'Active desktop/mobile Help');ok(!/<script[^>]+src=/.test(html),'No runtime imports');
for(const page of ['index','history','library'])ok((fs.readFileSync('dist/'+page+'.html','utf8').match(/href="help\/index.html"/g)||[]).length===2,page+' Help links');
ok(crypto.createHash('sha256').update(fs.readFileSync('dist/help/sound-model-prototype.zip')).digest('hex')==='b010628ce200b266759160beeB7134fddb995e77775c884572ab112ae1ab3ad9'.toLowerCase(),'ZIP unchanged');
console.log(`PASS: ${checks} Help routing, walkthrough, storage/theme, navigation, safety and ZIP checks`);
