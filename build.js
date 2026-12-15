const fs=require('fs'),esbuild=require('esbuild');
const css=fs.readFileSync('style.css','utf8');
const html=fs.readFileSync('template.html','utf8').replace('CSS_HERE',()=>css);
const bundle=entry=>esbuild.buildSync({entryPoints:[entry],bundle:true,minify:true,write:false,legalComments:'none',target:'es2021',loader:{'.html':'text','.css':'text'}}).outputFiles[0].text;
fs.writeFileSync('client.js',bundle('connected.js'));
fs.writeFileSync('index.html',html.replace('SCRIPT_HERE','<script src="/client.js"></script>'));
const demo=bundle('demo.js').replace(/<\/script/gi,'<\\/script');
fs.writeFileSync('Module_18.html',html.replace('SCRIPT_HERE',()=>'<script>'+demo+'</script>'));
