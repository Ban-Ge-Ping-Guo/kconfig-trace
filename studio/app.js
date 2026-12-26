const sampleA={name:'base.config',text:'CONFIG_MODULES=y\nCONFIG_BUS=y\nCONFIG_SCOPE=y'},sampleB={name:'limit.config',text:'CONFIG_BUS=m'},sampleC={name:'override.config',text:'CONFIG_SCOPE=m'};
const cyan='#77dcf5',fire='#fe9554',white='#ecebe4',muted='#b2c4d4',scope='CONFIG_SCOPE',bus='CONFIG_BUS',tri=['n','m','y'];
let data,history=[],report,dragSource,currSel;
const str=x=>x==null?'—':String(x),short=(s,n=16)=>str(s).length>n?str(s).slice(0,n)+'…':str(s),lines=(f,key,order)=>extract(f,key,order);
const writes=(d,key)=>d.files.flatMap((f,i)=>lines(f,key,i+1));
const model=d=>d.mode==='sample';
const isReport=d=>d.mode==='report';
const num=v=>tri.indexOf(v??'n');
function evaluate(d){
 if(isReport(d)){validate(d.report);const {lab,...r}=d.report;return r}
 if(!/^[a-zA-Z0-9_]+$/.test(d.symbol))throw Error('输入完整符号名，只用字母、数字或下划线。')
 if(d.files.length>48)throw Error('最多 48 个片段')
 let events=writes(d,d.symbol),requested=events.at(-1)?.value??null,observed=d.final?lines(d.final,d.symbol,0).at(-1)?.value??null:null;
 let r={version:1,symbol:d.symbol,events,requested,observed}
 validate(r)
 if(model(d)){
  let caps=writes(d,bus),modules=writes(d,'CONFIG_MODULES')
  if([...caps,...events].some(e=>!tri.includes(e.value))||modules.some(e=>e.value!=='y'))throw Error('此小模型仅适用于 MODULES=y 与三态 SCOPE、BUS，其他配置请切换到文本追踪。')
  let cap=caps.at(-1)?.value??'n';
  r.lab={cap,caps,value:tri[Math.min(num(requested),num(cap))]}
 }
 return r
}
function install(next,record=true){
 let r=evaluate(next);
 if(data&&record){history.push(data);if(history.length>50)history.shift()}
 data=next;report=r;
 let i=report.events.length-1;currSel=i;draw()
}
function mutate(fn){let d=structuredClone(data);fn(d);install(d)}
function sample(i){
 if(i===2)return install({mode:'text',files:[],symbol:scope,final:{name:'final.config',text:'CONFIG_SCOPE=m'}})
 return install({mode:'sample',files:structuredClone([sampleA,i?sampleC:sampleB]),symbol:scope,final:{name:i?'final.config':'limited-final.config',text:'CONFIG_MODULES=y\nCONFIG_BUS='+(i?'y':'m')+'\nCONFIG_SCOPE=m'}})
}
function editFile(i,final=false){
 let f=final?data.final:data.files[i]
 edit(final?'最终构建记录':f?'修改片段':'增加片段',f?.text??(final?'':data.symbol+'=m'),final?'读入某次构建得到的 .config。编辑请求不会修改这份记录。':'支持 CONFIG_NAME=y、CONFIG_NAME=m 和 # CONFIG_NAME is not set。文件按列表从上到下依次读取。',s=>{
   let name=$('filename').value.trim();if(!name||name.length>120)throw Error('请填写 1–120 字符的文件名')
   mutate(d=>{let file={name,text:s};if(final)d.final=file;else if(i>=0)d.files[i]=file;else d.files.push(file)})
 },'<label>文件名 <input id="filename" value="'+esc(f?.name??(final?'final.config':'fragment-'+(data.files.length+1)+'.config'))+'"></label>','应用并追踪',12000000)
 $('upload').addEventListener('change',e=>{if(e.target.files[0])$('filename').value=e.target.files[0].name})
}
function patchLine(d,key,val){
 let last=writes(d,key).at(-1)
 if(last){
  let f=d.files[last.order-1],ls=f.text.split(/\r\n?|\n/);ls[last.line-1]=key+'='+val;f.text=ls.join('\n')
 }else{
  if(!d.files.length)d.files.push({name:'base.config',text:''})
  let f=d.files.at(-1);f.text+=(f.text?'\n':'')+key+'='+val
 }
}
function minus(d,e){
 let f=d.files[e.order-1],ls=f.text.split(/\r\n?|\n/);ls.splice(e.line-1,1);f.text=ls.join('\n')
}
function explain(r){
 const x=r.lab?.value??r.replay?.value,y=r.requested,z=r.observed,last=r.events.at(-1)
 let reason=''
 if(!last)reason=r.replay?'没有显式写入。报告包含默认值和其他符号的影响。':r.lab?'没有 SCOPE 请求，样例树中缺省为 n。':'只凭构建终值无法归因，请补充有序配置片段。'
 else if(r.lab&&num(y)>num(r.lab.cap))reason='最后请求 '+y+'，但 BUS 只允许 '+r.lab.cap+'。提高 BUS 上限，观察模型结果。'
 else if(r.events.some(e=>e.value!==y))reason='后写入的 '+short(last.file,38)+' 第 '+last.line+' 行把请求改为 '+short(y)+'。'
 else reason='最后请求来自 '+short(last.file,38)+' 第 '+last.line+' 行。'
 if(r.replay&&x!==y)reason+=' 独立重算与请求不一致，请核对依赖和可见性。'
 if(x!=null&&z!=null&&x!==z)reason+=' 当前结果与原构建记录不符。'
 if(x==null&&y!=null&&z!==y)reason+=' 文本追踪不做依赖求值。'
 return reason
}
begin('配置追溯','KCONFIG TRACE',btn('sample|0','依赖限制')+btn('sample|1','后写覆盖')+btn('sample|2','只有终值')+btn('cli','导入 CLI 报告')+btn('save','导出追踪 ↓'),
 '<main><section><div class="bar"><div><small id="engine"></small><h1 id="name"></h1></div><div class="row" id="mode"></div></div><div id="stream"></div><button id="magnify">放大细看　＋</button><p id="explain"></p><div id="controls"></div></section><aside><div class="bar"><h2 id="label"></h2>'+btn('undo','↶ 撤销')+'</div><div id="files"></div><div id="inspect"></div></aside></main><footer class="bar"><div class="row" id="extra"></div><small id="boundary"></small></footer>',
 svg(38,32,arr(7,i=>line('M0 '+(3+i*4)+'C15 '+(3+i*4)+' 17 16 38 16',i<4?cyan:fire,1.1))))
function particlePath(x,y,u,v,c,k){
 let d='M'+x+' '+y+' C'+((x+u)/2)+' '+y+' '+((x+u)/2)+' '+v+' '+u+' '+v
 let center=line(d,c,1.2,'opacity=".38" stroke-dasharray="1 11"')
 for(let l=0;l<5;l++){
  let dots=''
  for(let i=0;i<128;i++){
   let t=(i*l*.713+i*.239+l*.57+k*.41)%1,alt=(Math.sin(i*37+k*11+l)*15+Math.cos(i*6.1+l*55)*28)*Math.sin(Math.PI*t),a=t*t*(3-2*t)
   let px=x+(u-x)*(1.5*t*(1-t)+t*t*t),py=y+(v-y)*a+alt
   dots+=dot(px.toFixed(1),py.toFixed(1),i%9===0?1.65:.76,c)
  }
  center+='<g class="spark" style="animation-delay:-'+(l+k/3)+'s">'+dots+'</g>'
 }
 return center+line(d,c,3.5,'class="flow" stroke-linecap="round" stroke-dasharray="2 54"')
}
function ring(x,y,text,label,c,key,help){
 let s=short(text,8),font=s.length===1?63:s.length<5?35:20
 let out=dot(x,y,65,'#0a1018',c+'47')+dot(x,y,56,'#0a1018',c,1.4)+txt(x,y+font*.3,s,c,font)+txt(x,y+94,label,muted,17)
 return key?group(key,help,out):'<g><title>'+esc(help)+'</title>'+out+'</g>'
}
function draw(){
 let r=report,lab=r.lab,rep=r.replay,cli=!!isReport(data),v=lab?.value??rep?.value,cap=lab?.cap??rep?.visibility,showCap=!!(lab||rep?.visibility);
 set('name',r.symbol);set('engine',lab?'示例树　/　SCOPE 依赖 BUS':rep?'已导入报告　/　'+rep.engine:'文本追踪　/　仅识别显式请求')
 document.querySelector('[data-do="undo"]').disabled=!history.length
 put('mode',cli?btn('text','新建文本追踪'):lab?btn('text','按文本追踪'):('<input id="symbol" aria-label="配置符号名" value="'+esc(data.symbol)+'">'+btn('track','追踪符号')+(data.symbol===scope?btn('lab','套用示例树'):'')))
 let paint=showCap?particlePath(112,104,473,218,cyan,1)+particlePath(112,332,473,218,fire,2):particlePath(112,218,473,218,cyan,1);
 paint+=particlePath(473,218,820,218,v!=null&&r.observed!==null&&r.observed!==v?fire:white,3)
 paint+=ring(112,showCap?104:218,r.requested,lab?'SCOPE 请求':'最后请求',cyan,lab?'cycle|scope':'',lab?'点按循环切换最后请求':str(r.requested))
 if(showCap)paint+=ring(112,332,cap,lab?'BUS 上限':'可见性',fire,lab?'cycle|bus':'',lab?'点按循环切换 BUS':str(cap))
 paint+=ring(473,218,v,lab?'示例树求值':rep?'独立重算':'未进行重算',white,'',str(v))+ring(820,218,r.observed,cli?'报告观测':'构建记录',white,cli?'':'final',cli?str(r.observed):'编辑实际构建记录')
 put('stream',svg(935,447,paint));set('explain',explain(r))
 let choice=(k,name,t)=>'<div class="row"><span>'+name+'</span>'+tri.map(s=>btn('choose|'+k+'|'+s,s,s===t?'on':'')).join('')+'</div>'
 put('controls',lab?'<div class="bar">'+choice('scope','最后请求',r.requested)+choice('bus','BUS 上限',cap)+'</div><small>n 禁用　　m 可加载模块　　y 内建　　点左侧圆点也可切换</small>':rep?'<p>直接依赖　'+esc(rep.direct??'未提供')+'　　警告　'+esc(rep.warnings??'未提供')+'</p>':'<p>只有显示的写入记录可在这里追溯。要验证完整依赖，请导入该次构建条件下生成的重算报告。</p>')
 set('label',cli?'报告写入链':'片段顺序')
 if(cli)put('files',r.events.map((e,i)=>btn('inspect|'+i,esc(e.file)+' · L'+e.line+'　'+esc(e.value),i===currSel?'on':'')).join('')||'<p>无显式请求。</p>')
 else put('files',data.files.map((f,i)=>{
   let hits=(lab?[...lines(f,scope,i+1),...lines(f,bus,i+1)]:lines(f,r.symbol,i+1)).sort((a,b)=>a.line-b.line)
   let row=hits.map(e=>{
    let idx=r.events.findIndex(v=>v.order===e.order&&v.line===e.line),raw=f.text.split(/\r\n?|\n/)[e.line-1]
    if(idx<0)return '<div class="bus">'+btn('edit|'+i,'L'+e.line+'　'+esc(raw))+'</div>'
    return btn('inspect|'+idx,'L'+e.line+'　'+esc(raw),idx===currSel?'hit':'')
   }).join('')
   return '<article draggable="true" data-file="'+i+'"><div class="bar"><b>'+(i+1)+'　'+esc(f.name)+'</b><div class="row">'+btn('up|'+i,'↑','',!i)+btn('down|'+i,'↓','',i===data.files.length-1)+btn('edit|'+i,'编辑')+btn('drop|'+i,'移除')+'</div></div><div class="writes">'+(row||'<small>无相关写入</small>')+'</div></article>'
 }).join('')+'<div class="row">'+btn('add','＋ 片段')+'<label class="file">批量读入<input type="file" hidden multiple id="pick"></label>'+btn('final','构建记录　'+esc(short(data.final?.name,18)))+'</div>')
 if($('pick'))$('pick').onchange=async e=>{
  try{
   let files=[...e.target.files];if(files.length+data.files.length>48)throw Error('最多 48 个片段')
   let added=await Promise.all(files.map(read));mutate(d=>d.files.push(...added))
  }catch(ex){warn(ex.message)}
 }
 put('extra',lab?btn('ref|0','原始依赖报告')+btn('ref|1','原始覆盖报告'):btn('sample|0','返回双路样例'))
 set('boundary',lab?'小模型限定 MODULES=y，按较低三态值求解。构建记录始终独立。':cli?'静态导入结果，仅代表报告中固定的构建条件。':'未调用构建工具。支持有序文件、最终 .config 和 CLI 报告。')
 inspect()
}
function inspect(){
 let r=report,e=r.events[currSel],cli=isReport(data)
 if(!e)return put('inspect','<p>尚无该符号的写入。'+(cli?'':'可增加或编辑片段。')+'</p>')
 let without=e.without,req=r.events.filter((v,i)=>i!==currSel).at(-1)?.value;
 if(r.lab)without=tri[Math.min(num(req),num(r.lab.cap))]
 put('inspect','<small>只省略所选写入，其他条件保持不变</small><p class="mono">'+esc(e.file)+'　L'+e.line+'</p><div class="bar"><div>显式请求　<em>'+esc(short(req,24))+'</em></div><div>'+(r.lab?'示例求值':'重算结果')+'　<em>'+esc(short(without,24))+'</em></div></div>'+(cli?'':btn('omit','省略这一行','primary')))
}
function move(i,j){mutate(d=>{let f=d.files.splice(i,1)[0];d.files.splice(j,0,f)})}
$('files').ondragstart=e=>{let el=e.target.closest('[data-file]');if(el){dragSource=+el.dataset.file;e.dataTransfer.setData('text/plain',String(dragSource))}}
$('files').ondragover=e=>{if(dragSource!=null)e.preventDefault()}
$('files').ondrop=e=>{e.preventDefault();let el=e.target.closest('[data-file]');if(el&&dragSource!=null&&dragSource!==+el.dataset.file)move(dragSource,+el.dataset.file);dragSource=null}
$('files').ondragend=()=>dragSource=null
act((k,a,b)=>{
 if(k==='sample')return sample(+a)
 if(k==='undo')return install(history.pop(),false)
 if(k==='ref')return install({mode:'report',report:examples[a]})
 if(k==='cli')return edit('导入 CLI 重算结果','','选择 kconfig-trace 生成的 JSON 报告。导入后只查看记录，原片段可用撤销找回。',s=>install({mode:'report',report:JSON.parse(s)}),'','载入报告',12000000)
 if(k==='save'){
  let {lab,...plain}=report
  return save('trace.json',JSON.stringify(lab?{...plain,exampleOnly:{rule:'MODULES=y; SCOPE=min(request,BUS)',cap:lab.cap,value:lab.value}}:plain,null,2))
 }
 if(k==='choose'||k==='cycle'){
  let key=a==='bus'?bus:scope,val=b??tri[(num(key===bus?report.lab.cap:report.requested)+1)%3]
  return mutate(d=>patchLine(d,key,val))
 }
 if(k==='text')return isReport(data)?install({mode:'text',symbol:scope,files:[],final:null}):mutate(d=>d.mode='text')
 if(k==='track')return mutate(d=>d.symbol=$('symbol').value.trim())
 if(k==='lab')return mutate(d=>d.mode='sample')
 if(k==='edit'||k==='add')return editFile(k==='add'?-1:+a)
 if(k==='final')return editFile(-1,true)
 if(k==='up'||k==='down')return move(+a,+a+(k==='up'?-1:1))
 if(k==='drop')return mutate(d=>d.files.splice(+a,1))
 if(k==='inspect'){currSel=+a;return draw()}
 if(k==='omit')return mutate(d=>minus(d,report.events[currSel]))
})
sample(0)
const canvasPanel=$('magnify').previousElementSibling;
$('magnify').onclick=()=>{
 let expanded=canvasPanel.classList.toggle('expanded')
 $('magnify').textContent=expanded?'适应窗口　−':'放大细看　＋'
}
