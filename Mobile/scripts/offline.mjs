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
const v=createHash('sha256').update(html).update(JSON.stringify(manifest)).digest('hex').slice(0,16)
const sw=await readFile('scripts/worker.js','utf8')
await writeFile('dist/sw.js',sw.replace('__VERSION__',v))
