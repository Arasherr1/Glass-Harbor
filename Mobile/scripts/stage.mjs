// A connected Worker runs Wrangler directly from a clean Git checkout.
import {readFile,writeFile,mkdir,lstat,readdir} from 'node:fs/promises'
const assets=['index.html','gh-192.png','gh-512.png','harbor.svg','manifest.webmanifest','sw.js']
const shell=String(await readFile('dist/index.html'))
if(!shell.includes('id="glass-harbor-game"')||shell.includes('src="/src/')||
   shell.includes('window.harbor')||shell.includes('Touch study'))throw Error('Expected a standalone production mobile build')
const dir='site'
await mkdir(dir,{recursive:true})
if((await lstat(dir)).isSymbolicLink())throw Error('Refusing to write through a symbolic link')
const intended=[
  ...await Promise.all(assets.map(async file=>[file,await readFile('dist/'+file)])),
  ...await Promise.all(['_headers','404.html'].map(async file=>[file,await readFile('static/'+file)])),
  ['.assetsignore',Buffer.from(['*',...assets.map(f=>'!'+f),'!404.html',''].join('\n'))]
]
const check=process.argv.includes('--check')
for(const file of await readdir(dir)){
  if(!intended.some(([f])=>f===file))throw Error('Unexpected published file '+file)
  if(!(await lstat(dir+'/'+file)).isFile())throw Error('Unexpected non-regular file '+file)
}
for(const [name,data] of intended){
  if(data.length>25*1024*1024)throw Error(name+' exceeds the static asset size limit')
  const path=dir+'/'+name
  if(!check)await writeFile(path,data)
  else if(!(await readFile(path)).equals(data))throw Error('Refresh '+name+' with npm run stage')
}
console.log(check?'Mobile release matches the local build.':'Staged '+intended.length+' files in Mobile/site/.')
