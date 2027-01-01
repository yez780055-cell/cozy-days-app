// Offline design review. All values below are fixtures, with no storage access.
export function demoControls(apply,focus){
  const bar=document.createElement('div')
  bar.id='examples'
  bar.innerHTML=`<style>
  #examples{position:absolute;z-index:5;bottom:4%;left:3%;width:94%;text-align:center;pointer-events:none;font:3.1cqw system-ui}
  #examples p{display:inline-block;padding:6px 12px;margin:0 auto 7px;background:#142d46aa;color:white;border-radius:18px;backdrop-filter:blur(9px)}
  #examples div{display:flex;border:1px solid #fff9;border-radius:23px;padding:6px;background:#fcffffdd;backdrop-filter:blur(18px);box-shadow:0 8px 28px #142d4618}
  #examples button{pointer-events:auto;flex:1;color:#23415a;padding:4px 0;min-height:45px;font-size:3.6cqw}
  #examples button+button{border-left:1px solid #41546228}
  #examples small{display:block;font:3cqw system-ui;color:#45665c;margin-top:3px}
  #examples button:focus-visible{outline:2px solid #284e54}
  .overlay footer,.overlay i{display:none}
  </style><p aria-live="polite">模拟联动 · 点下方切换效果，不保存记录</p>
  <div><button>待办<small></small></button><button>生理期<small></small></button><button>纪念日<small></small></button></div>`
  document.querySelector('main').appendChild(bar)
  const labels=bar.querySelectorAll('small')
  const [todo,period,anniversary]=bar.querySelectorAll('button')
  const state={shoots:5,flowers:0,memory:'quiet',pearl:false}
  function show(index){
    labels[0].textContent='已开 '+state.flowers+' / 5'
    labels[1].textContent=state.pearl?'模拟珠光':'默认水色'
    labels[2].textContent={quiet:'平日',bud:'七天内',bloom:'当天'}[state.memory]
    apply({...state})
    if(index)focus(index)
  }
  todo.onclick=()=>{state.flowers=(state.flowers+1)%6;show(16)}
  period.onclick=()=>{state.pearl=!state.pearl;show(2)}
  anniversary.onclick=()=>{
    state.memory={quiet:'bud',bud:'bloom',bloom:'quiet'}[state.memory]
    show(17)
  }
  const select=document.querySelector('#focus')
  select.add(new Option('待办花径'))
  select.add(new Option('纪念花丛'))
  show()
}
