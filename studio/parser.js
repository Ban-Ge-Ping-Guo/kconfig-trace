'use strict';
// 来自 kconfig-trace/src/app.js 的原始报告验证与配置文本解析函数。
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
function extract(f,key,order){
  const hits=[];
  f.text.split(/\r\n?|\n/).forEach((s,i)=>{
    const t=s.trim(),prefix=key+'=';
    if(t.startsWith(prefix)||t==='# '+key+' is not set')
      hits.push({file:f.name,order,line:i+1,value:t.startsWith('#')?'n':t.slice(prefix.length)});
  });
  return hits;
}
async function read(f){
  if(!f||f.size>12000000)throw Error('请选择 12 MB 以内的文件');
  return {name:f.name,text:await f.text()};
}
