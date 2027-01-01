import {readFileSync,writeFileSync} from 'node:fs'
const photo=(dir,id,title)=>`<figure><img src="data:image/png;base64,${readFileSync('artifacts/'+dir+'/'+id+'.png').toString('base64')}" alt="${title}"><figcaption>${title}</figcaption></figure>`
const compare=[['wax','上弦月'],['wane','下弦月'],['full','满月'],['pool','满月倒影']]
const cycle=[['dark','新月'],['crescent','蛾眉月'],['wax','上弦月'],['gibbous','盈凸月'],['full','满月'],['late','亏凸月'],['wane','下弦月'],['waning','残月']]
const sections=compare.map(([id,name])=>`<section><h2>${name}</h2><div>${photo('E12',id,'改前')}${photo('Moon',id,'改后')}</div></section>`).join('')
writeFileSync('artifacts/CozyDays-Moon-Gallery.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>岛上的月光</title>
<style>body{margin:0 auto;max-width:780px;background:#101e36;color:#e1edff;padding:4vw;font:15px/1.7 system-ui}h1,h2{font:normal 28px serif}h2{font-size:21px;margin-top:40px}i{font:italic 20px Georgia;color:#baccea}div{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}img{display:block;border-radius:12px;width:100%}figure{margin:0;text-align:center}figcaption{margin:6px}</style>
<i>Cozy Days</i><h1>岛上的月光</h1><p>同机位对照 · 晴夜 23:00 · 均衡画质 · 360 × 640</p>${sections}<h2>八种月相</h2><div>${cycle.map(([id,title])=>photo('Moon',id,title)).join('')}</div><h2>水中月</h2><div>${photo('Moon','waxPool','上弦月')}${photo('Moon','pool','满月')}</div></html>`)
