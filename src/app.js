'use strict';
const $ = id => document.getElementById(id);
function download(name, data, type='text/plain;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type}));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

let inputs=[],final=null,active;
const fmt=x=>x==null?'—':String(x);
function validate(r){
  const value=v=>v==null||typeof v==='string';
  const positive=v=>Number.isSafeInteger(v)&&v>0;
  if(r?.version!==1||typeof r.symbol!=='string'||!/^[A-Za-z0-9_]+$/.test(r.symbol)||
    !Array.isArray(r.events)||r.events.length>4000||!value(r.requested)||!value(r.observed))
    throw Error('报告格式不完整');
  const model=r.replay;
  if(model!=null){
    if(!['conf','Kconfiglib'].includes(model.engine)||!Object.hasOwn(model,'value')||!value(model.value))
      throw Error('重算结果不完整');
    if(model.engine==='Kconfiglib'&&(!['n','m','y'].includes(model.visibility)||
        typeof model.direct!=='string'||!Number.isSafeInteger(model.warnings)||model.warnings<0))
      throw Error('Kconfiglib 证据不完整');
  }
  let last=null;
  for(const event of r.events){
    if(typeof event?.file!=='string'||!event.file||!positive(event.line)||!positive(event.order)||
        typeof event.value!=='string'||!value(event.without)||
        (model!=null)!==Object.hasOwn(event,'without'))
      throw Error('写入记录不完整');
    if(last&&(event.order<last.order||event.order===last.order&&
      (event.line<=last.line||event.file!==last.file)))throw Error('写入顺序有误');
    last=event;
  }
  if((r.requested??null)!==(last?.value??null))throw Error('最后请求与写入记录不符');
}
function render(r){
  validate(r);
  $('title').textContent=r.symbol;
  $('engine').textContent=r.replay?.engine||'文本追踪';
  $('stats').innerHTML=[['最后请求',r.requested],['实际配置',r.observed],['本次重算',r.replay?.value]].map(([k,v])=>'<div><small>'+k+'</small><b>'+esc(fmt(v))+'</b></div>').join('');
  const info=[];
  if(!r.events.length)info.push(r.replay?'没有该符号的显式请求。重算包含默认值和其他符号的影响。':
    '没有该符号的显式请求。请提供 defconfig、片段及其顺序，单凭终值无法归因。');
  else if(r.events.some(x=>x.value!==r.requested)){
    const sameFile=r.events.every(x=>x.order===r.events[0].order);
    info.push((sameFile?'同一片段内有不同写入。':'多次写入改变了请求。')+'先检查最后一次写入的位置。');
  }
  if(r.replay){
    if(r.replay.engine==='Kconfiglib')info.push('当前可见性 '+r.replay.visibility+'，直接依赖 '+r.replay.direct+'。求值警告 '+r.replay.warnings+' 条。');
    if(r.requested!=null&&r.requested!==r.replay.value)info.push('求值与请求有差异。请核对可见条件、选择关系和依赖，不能仅靠写入顺序解释。');
    if(r.observed!=null&&r.replay.value!==r.observed)info.push('重算与实际结果不同。检查内核版本、环境、片段顺序和架构。');
  } else if(r.requested!=null&&r.observed!==r.requested)info.push('终值缺失或不同。请补齐原始构建条件再重算。');
  $('reason').textContent=info.join('\n')||'所给记录未发现相互矛盾的写入。';
  $('trail').innerHTML=r.events.map((x,i)=>'<button data-index="'+i+'"><code>'+esc(x.order)+'</code><span>'+esc(x.file)+' · L'+x.line+'</span><span class="spacer"></span><b>'+esc(x.value)+'</b></button>').join('')||'没有可追踪的记录';
  active=r;pick(r.events.length-1);$('save').disabled=false;$('error').textContent='';
}
function pick(i){
  const event=active.events[i];
  [...$('trail').children].forEach((el,j)=>el.classList.toggle('active',i===j));
  if(!event){$('without').textContent='';return}
  const alternative=active.events.filter((_,j)=>j!==i).at(-1)?.value;
  $('without').textContent='省略此行后 · 显式请求 '+fmt(alternative)+'　实际重算 '+fmt(event.without);
}
function extract(f,key,order){
  const hits=[];
  f.text.split(/\r\n?|\n/).forEach((s,i)=>{
    const t=s.trim(),prefix=key+'=';
    if(t.startsWith(prefix)||t==='# '+key+' is not set')
      hits.push({file:f.name,order,line:i+1,value:t.startsWith('#')?'n':t.slice(prefix.length)});
  });
  return hits;
}
function showFiles(){
  $('order').innerHTML=inputs.map((f,i)=>'<div class="row"><strong>'+(i+1)+' · '+esc(f.name)+'</strong><button data-up="'+i+'" '+(!i?'disabled':'')+'>↑</button><button data-drop="'+i+'">移除</button></div>').join('');
  $('finalName').textContent=final?.name||'无最终记录';
  $('error').textContent='输入已变化，点「追踪片段」刷新。右侧仍为上次报告。';$('save').disabled=true;
}
async function read(f){
  if(!f||f.size>12000000)throw Error('请选择 12 MB 以内的文件');
  return {name:f.name,text:await f.text()};
}
function guard(fn){return async e=>{try{await fn(e)}catch(err){$('error').textContent=err.message+'。仍显示上一份报告。'}}}
$('order').onclick=e=>{
  const d=e.target.dataset;
  if(d.up){const i=+d.up;[inputs[i-1],inputs[i]]=[inputs[i],inputs[i-1]]}
  else if(d.drop)inputs.splice(+d.drop,1);
  showFiles();
};
$('files').onchange=guard(async e=>{
  const files=[...e.target.files]; if(files.length+inputs.length>48)throw Error('片段上限 48 份');
  inputs.push(...await Promise.all(files.map(read)));e.target.value='';showFiles();
});
$('final').onchange=guard(async e=>{final=await read(e.target.files[0]);e.target.value='';showFiles()});
$('report').onchange=guard(async e=>{const f=await read(e.target.files[0]);e.target.value='';render(JSON.parse(f.text))});
$('clear').onclick=()=>{inputs=[];final=null;showFiles()};
$('sym').oninput=showFiles;
$('run').onclick=guard(()=>{
  const symbol=$('sym').value.trim();
  if(!/^[A-Za-z0-9_]+$/.test(symbol)||(!inputs.length&&!final))throw Error('请先检查符号名与文件');
  const events=inputs.flatMap((f,i)=>extract(f,symbol,i+1));
  render({version:1,symbol,events,requested:events.at(-1)?.value??null,observed:final?extract(final,symbol,0).at(-1)?.value??null:null});
});
$('trail').onclick=e=>{const b=e.target.closest('button');if(b)pick(+b.dataset.index)};
$('save').onclick=()=>download('trace.json',JSON.stringify(active,null,2),'application/json');
$('limit').onclick=()=>render(examples[0]);$('override').onclick=()=>render(examples[1]);
$('unknown').onclick=()=>render({version:1,symbol:'CONFIG_SCOPE',events:[],observed:'m'});
render(examples[0]);
