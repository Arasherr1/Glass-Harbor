import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
const html=await readFile('dist/index.html')
const icons=[]
for (const size of [192,512]) {
  const name='gh-'+size+'.png'
  await sharp('public/harbor.svg').resize(size,size).png().toFile('dist/'+name)
  icons.push({src:'./'+name,type:'image/png',sizes:size+'x'+size})
}
const manifest={name:'Glass Harbor',short_name:'Glass Harbor',background_color:'#06141a',theme_color:'#06141a',display:'standalone',orientation:'landscape',id:'./',start_url:'./',scope:'./',icons}
await writeFile('dist/manifest.webmanifest',JSON.stringify(manifest))
// Authorize only this release's inline module. The assets-only Worker
// supplies the policy through _headers, including on a cached navigation.
const scripts=Array.from(html.toString('utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))
if(scripts.length!==1||!scripts[0][1])throw Error('Expected one inline release module')
const sha=bytes=>createHash('sha256').update(bytes).digest('base64')
const policy=await readFile('static/_headers','utf8')
if(!policy.includes('__SCRIPT_HASH__'))throw Error('Missing script policy')
const headers=policy.replace('__SCRIPT_HASH__',sha(scripts[0][1].replaceAll('\r\n','\n')))
await writeFile('dist/_headers',headers)

const worker=await readFile('scripts/worker.js','utf8')
const files=[html,...await Promise.all(['manifest.webmanifest','gh-192.png','gh-512.png','harbor.svg']
  .map(file=>readFile('dist/'+file)))]
const digest=createHash('sha256')
for(const file of files)digest.update(file)
const version=digest.update(worker).update(headers).digest('hex').slice(0,16)
const integrity=files.map(file=>'sha256-'+sha(file))
await writeFile('dist/sw.js',worker.replace('__VERSION__',version).replace('__INTEGRITY__',JSON.stringify(integrity)))
