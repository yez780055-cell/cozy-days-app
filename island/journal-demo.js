// Ephemeral examples for the single-file review. The embedded app uses TodoPage.
export function journalDemo(api,apply,freeze){
  const main=document.querySelector('main')
  const pane=document.createElement('article')
  pane.innerHTML=`<style>
    .overlay footer,.overlay i,main.reading .overlay{display:none}
    main.reading canvas{pointer-events:none}
    article{position:absolute;z-index:5;inset:0;pointer-events:none;font:4cqw system-ui}
    article button,article input{pointer-events:auto;font:inherit;color:inherit}
    article button{cursor:pointer;border:none;background:#fff9ea;border-radius:30px;padding:12px 16px}
    article>button{position:absolute;bottom:6%;left:12%;width:76%;background:#fffdf2ed;color:#244d40;box-shadow:0 6px 24px #24382a26}
    article>div{position:absolute;inset:0;background:repeating-linear-gradient(transparent 0 29px,#ae815414 29px 30px),#fff6df;border-inline:6px solid #355d50;color:#36584d;padding:5%;overflow:auto;pointer-events:auto}
    article h2{font:600 6cqw serif}
    article label{display:flex;gap:10px;align-items:center;border-bottom:1px solid #84644532;padding:14px 0;overflow-wrap:anywhere}
    article label:has(:checked){text-decoration:line-through;color:#847761}
    article input[type=checkbox]{width:20px;height:20px;flex:none;accent-color:#486c54}
    article form:not([hidden]){display:flex;margin:18px 0 8px}
    article form input{min-width:0;flex:1;border:0;background:#fff9ea;padding:8px}
    article form button{background:#3e6051;color:white}
    article small{font-size:3.4cqw;color:#785c40}
  </style>
  <button>打开日常手账</button><div hidden><button>‹ 返回小岛</button>
  <h2>日常手账</h2><small>模拟体验 · 刷新后恢复示例</small>
  <aside></aside><form><input required maxlength="60" placeholder="今天想做什么？" aria-label="待办内容"><button>添加</button></form></div>`
  pane.ondblclick=e=>e.stopPropagation()
  pane.onkeydown=e=>e.stopPropagation()
  main.appendChild(pane)
  const [open,close]=pane.querySelectorAll('button')
  const page=pane.querySelector('div'),list=pane.querySelector('aside'),form=pane.querySelector('form')
  function update(){
    const flowers=list.querySelectorAll(':checked').length,shoots=list.children.length
    open.textContent='打开日常手账　'+flowers+' / '+shoots
    apply({flowers,shoots,memory:'quiet',pearl:false})
    form.hidden=shoots>=8
  }
  function append(label){
    const row=document.createElement('label'),check=document.createElement('input')
    check.type='checkbox'
    check.onchange=()=>{if(check.checked)api.complete();update()}
    row.append(check,label)
    list.append(row)
    update()
  }
  for(const text of ['给窗边的薄荷浇水','沿河散步十分钟','读几页喜欢的书'])append(text)
  form.onsubmit=e=>{
    e.preventDefault()
    const field=form.querySelector('input')
    if(field.value.trim()&&list.children.length<8)append(field.value.trim())
    field.value=''
  }
  open.onclick=()=>{
    main.classList.add('reading')
    open.hidden=true
    api.start(true,()=>{freeze(true);page.hidden=false;close.focus()})
  }
  close.onclick=()=>{
    page.hidden=true
    freeze(false)
    api.start(false,()=>{main.classList.remove('reading');open.hidden=false;open.focus()})
  }
}
