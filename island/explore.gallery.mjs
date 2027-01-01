import {readFileSync,writeFileSync} from 'node:fs'
const groups=[
  ['转到岛后',['home','正面全景'],['garden','树后花园'],['web','白露 · 林间蛛网'],['cave','晶石岩洞']],
  ['走近观察',['leaf','枝头鸟巢'],['path','石径地衣'],['shore','春日浅滩'],['pool','月下水池']],
  ['晴夜的同一片天空',['dark','新月'],['wax','上弦月'],['full','满月'],['wane','下弦月']]
]
const sound=readFileSync('artifacts/CozyDays-Island.wav').toString('base64')
const photo=([id,title])=>`<figure><img alt="${title}" src="data:image/png;base64,${readFileSync('artifacts/E12/'+id+'.png').toString('base64')}"><figcaption>${title}</figcaption></figure>`
writeFileSync('artifacts/CozyDays-E9-E12-Gallery.html',`<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>岛后与月夜</title>
<style>body{margin:0 auto;padding:4vw;max-width:1060px;background:#f5f6ef;color:#324736;font:16px/1.6 system-ui}h1,h2{font:normal 28px serif}h2{font-size:22px;margin:2em 0 1em}i{font:italic 19px Georgia}section{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}audio{width:min(100%,480px)}figure{margin:0;text-align:center}img{width:100%;border-radius:14px}figcaption{font-size:14px}@media(max-width:770px){section{grid-template-columns:repeat(2,1fr);gap:10px}}</style>
<i>Cozy Days</i><h1>岛后与月夜</h1><p>均衡画质 · 360 × 640 · 实时场景暂停截图。最后一组使用手动月相预览。</p><audio controls preload="none" src="data:audio/wav;base64,${sound}"></audio><p>16 秒立体声试听 · 全景旋转、瀑布、岩洞、雨中树梢，每段四秒。建议戴耳机。</p>
${groups.map(([title,...photos])=>'<h2>'+title+'</h2><section>'+photos.map(photo).join('')+'</section>').join('')}</html>`)
