// Use original mobile key art. The UE reference images remain separate.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
await mkdir('.generated',{recursive:true})
const vendors=['three','@fontsource/barlow-condensed','@fontsource/barlow','@fontsource/ibm-plex-mono']
const credits=await Promise.all(vendors.map(async dir=>dir+'\n'+await readFile('node_modules/'+dir+'/LICENSE','utf8')))
await writeFile('.generated/licenses.txt',credits.join('\n\n'))
const layout=execFileSync(process.env.PYTHON||'python3',['-B','-c','import json;from tools.harbor_tools.touch import spec;print(json.dumps(spec(campaign=True),separators=(",",":")))'],{cwd:'..'})
await writeFile('.generated/touch.json',layout)
