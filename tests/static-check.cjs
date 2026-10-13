const fs=require('fs'),path=require('path'),assert=require('assert');const root='dist';
for(const [page,script] of [['index.html','app.js'],['history.html','history.js'],['library.html','library-page.js']]){
 const html=fs.readFileSync(path.join(root,page),'utf8'),js=fs.readFileSync(path.join(root,script),'utf8');const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,page+' contains duplicate IDs');for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert(ids.includes(m[1]),script+' references missing #'+m[1]);for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){const ref=m[1];if(/^(?:https?:|#)/.test(ref))continue;assert(fs.existsSync(path.join(root,ref.split(/[?#]/)[0])),page+' references missing '+ref);}assert(!/\beval\(/.test(js));
}
JSON.parse(fs.readFileSync(path.join(root,'waveform-config.example.json'),'utf8'));
console.log('PASS: page IDs, script targets, local assets, page links and example JSON');

