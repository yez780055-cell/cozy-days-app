import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {build} from 'vite'
const bundle=await build({
  configFile:false,
  build:{write:false,lib:{entry:'island/view.js',formats:['iife'],name:'CozyIsland'}}
})
const sky=readFileSync('island/sky.png').toString('base64')
const code=bundle[0].output[0].code
const license=['three','lunar-typescript'].map(pkg=>readFileSync('node_modules/'+pkg+'/LICENSE','utf8')).join('\n')
const html=readFileSync('island/index.html','utf8')
  .replace('./sky.png','data:image/png;base64,'+sky)
  .replace('<script type="module" src="./view.js"></script>',()=>`<!--${license}--><script>${code}</script>`)
mkdirSync('artifacts',{recursive:true})
writeFileSync('artifacts/CozyDays.html',html)
