import {Solar} from 'lunar-typescript'

// Northern temperate garden. Each row spans one solar term.
// Name, canopy, grass, bloom, snow, ice, morning dew, daylight hours, preset.
export const year=[
  ['立春',.22,.41,.26,.23,.47,.13,10.8,1],
  ['雨水',.36,.56,.42,.1,.24,.5,11.2,7],
  ['惊蛰',.57,.75,.69,0,.06,.33,11.6,4],
  ['春分',.89,.93,1,0,0,.39,12,0],
  ['清明',1,1,.96,0,0,.74,12.5,6],
  ['谷雨',1.12,1.15,.78,0,0,.68,13,2],
  ['立夏',.82,.84,.62,0,0,.41,13.5,4],
  ['小满',.92,.94,.76,0,0,.52,13.9,1],
  ['芒种',.97,1,.87,0,0,.58,14.2,4],
  ['夏至',1.07,1.09,1,0,0,.43,14.4,0],
  ['小暑',1,1.04,.96,0,0,.32,14.2,4],
  ['大暑',.95,.96,.89,0,0,.29,13.9,0],
  ['立秋',1.48,1.22,.51,0,0,.37,13.5,4],
  ['处暑',1.35,1.16,.73,0,0,.44,13,0],
  ['白露',1.26,1.1,.92,0,0,.98,12.5,1],
  ['秋分',1,1,1,0,0,.58,12,0],
  ['寒露',.74,.82,.84,0,0,.8,11.6,6],
  ['霜降',.42,.59,.58,.06,.1,.67,11.2,1],
  ['立冬',0,1.34,.55,.14,.27,.36,10.8,5],
  ['小雪',0,1.21,.66,.36,.44,.25,10.3,11],
  ['大雪',0,1,.74,.78,.66,.16,9.8,3],
  ['冬至',0,.92,.88,.87,.76,.16,9.6,13],
  ['小寒',0,.88,.92,.94,.85,.2,9.8,3],
  ['大寒',0,.8,.98,.97,.98,.23,10.3,13]
]
export function calendar(date){
  const lunar=Solar.fromYmd(date.getFullYear(),date.getMonth()+1,date.getDate()).getLunar()
  const prev=lunar.getPrevJieQi(true),next=lunar.getNextJieQi(true)
  const start=Date.parse(prev.getSolar().toYmd()),end=Date.parse(next.getSolar().toYmd())
  const today=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())
  return {index:year.findIndex(r=>r[0]===prev.getName()),fraction:(today-start)/(end-start)}
}
export function garden(index,fraction=0){
  if(index<0)return {canopy:1,grass:1,bloom:1,snow:.94,ice:.81,dew:0,hours:12}
  const row=year[index],next=year[(index+1)%24]
  const [,canopy,grass,bloom,snow,ice,dew,hours]=row.map((v,i)=>
    !i||i===8?v:v+(next[i]-v)*fraction*(index%6===5&&i<=3?.15:1))
  return {canopy,grass,bloom,snow,ice,dew,hours}
}
export function sunHour(hour,hours){
  const d=hour-12,half=hours/2
  return 12+Math.sign(d)*(Math.abs(d)<=half?6*Math.abs(d)/half:6+6*(Math.abs(d)-half)/(12-half))
}
