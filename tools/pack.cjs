// Joins every comic's json into dist/comics/all.json (run by Netlify, see netlify.toml).
const fs=require('fs'),d='dist/comics/',o={};
for(const k of JSON.parse(fs.readFileSync(d+'list.json','utf8')))o[k]=JSON.parse(fs.readFileSync(d+k+'.json','utf8'));
fs.writeFileSync(d+'all.json',JSON.stringify(o));
console.log(Object.keys(o).length+' comics packed');
