import {readFileSync,writeFileSync} from 'node:fs'
const groups=[
  ['初见与入夜',['home','春日全景'],['night','夏夜全景'],['nest','枝间停栖'],['lights','岸边萤火']],
  ['一方花境',['spring','春 · 蓝铃花'],['summer','夏 · 薰衣草'],['autumn','秋 · 波斯菊'],['winter','冬 · 雪滴花']],
  ['同一棵树',['bud','立春 · 萌芽'],['bloom','春分 · 花开']],
  ['奇遇预览',['rainbow','雨后彩虹'],['meteor','晴夜流星'],['birds','候鸟迁徙'],['aurora','冬夜极光']]
]
const photo=([id,title])=>`<figure><img alt="${title}" src="data:image/png;base64,${readFileSync('artifacts/E8-after/'+id+'.png').toString('base64')}"><figcaption>${title}</figcaption></figure>`
writeFileSync('artifacts/CozyDays-E5-E8-Gallery.html',`<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>云岛四时</title>
<style>body{margin:0 auto;padding:4vw;max-width:1060px;background:#f5f6ef;color:#324736;font:16px/1.6 system-ui}h1,h2{font:normal 28px serif}h2{font-size:22px;margin:2em 0 1em}i{font:italic 19px Georgia}section{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}section:nth-of-type(3){grid-template-columns:repeat(2,1fr);max-width:720px}figure{margin:0;text-align:center}img{width:100%;border-radius:14px}figcaption{font-size:14px}@media(max-width:770px){section{grid-template-columns:repeat(2,1fr);gap:10px}}</style>
<i>Cozy Days</i><h1>云岛四时</h1><p>均衡画质 · 360 × 640 · 实时场景暂停截图。最后一组使用手动奇遇预览。</p>
${groups.map(([title,...photos])=>'<h2>'+title+'</h2><section>'+photos.map(photo).join('')+'</section>').join('')}</html>`)
