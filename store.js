'use strict';
const agents=['ChatGPT','Codex','Muse','Gemini'], types=['文章','图片','视频'];
let records=[], folder, session, storageBase='', publicKey='';
const uuid=()=>crypto.randomUUID();
const db=new Promise((resolve,reject)=>{
 const req=indexedDB.open('shiji-media-studio-v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'id'});
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});
async function local(action){
 const tx=(await db).transaction('items','readwrite'),r=action(tx.objectStore('items'));
 return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error)})
}
async function api(path,method='GET',body,extra={}){
 const binary=body instanceof Blob;
 const res=await fetch(storageBase+path,{method,headers:{apikey:publicKey,...(session?{Authorization:'Bearer '+session.access_token}:{}),'Content-Type':binary?body.type:'application/json',...extra},body:binary?body:JSON.stringify(body)});
 if(!res.ok){const err=await res.json().catch(()=>({}));throw Error(err.msg||err.message||err.error_description||'连接失败 '+res.status)}
 return res.status===204?null:res.headers.get('content-type')?.includes('json')?res.json():res.blob()
}
async function loadItems(){
 const start=session;
 let rows=[];
 if(session){
  if(Date.now()/1000>session.expires_at-90) Object.assign(session,await api('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token}));
  for(let offset=0;;offset+=300){
   let batch=await api('/rest/v1/works?select=*&order=created.desc,id&limit=300&offset='+offset);
   rows.push(...batch);if(batch.length<300)break;
  }
 }else rows=await local(s=>s.getAll());
 if(start===session)records=rows.sort((a,b)=>b.created.localeCompare(a.created))
}
const newItem=(values)=>({id:uuid(),created:new Date().toISOString(),title:'',kind:'任务',agent:'手动',topic:'',body:'',prompt:'',status:'待交接',favorite:false,link:'',bytes:0,path:'',job:null,...values});
async function insertItems(rows){
 if(session){
  for(const r of rows)if(r.file){
   r.path=session.user.id+'/'+r.id;
   await api('/storage/v1/object/media/'+r.path,'POST',r.file);delete r.file
  }
  await api('/rest/v1/works','POST',rows);
 }else await local(s=>{for(const r of rows)s.add(r);return s.count()})
}
async function change(id,fields){
 if(session)await api('/rest/v1/works?id=eq.'+id,'PATCH',fields)
 else await local(s=>{let r=s.get(id);r.onsuccess=()=>s.put({...r.result,...fields});return r})
}
const mediaCache=new Map();
async function media(r){
 if(!r.file&&!r.path)return '';
 if(!mediaCache.has(r.id))mediaCache.set(r.id,URL.createObjectURL(r.file||await api('/storage/v1/object/authenticated/media/'+r.path)));
 return mediaCache.get(r.id)
}
function clearMedia(){for(const url of mediaCache.values())URL.revokeObjectURL(url);mediaCache.clear()}
function fileKind(name){
 return /\.(md|txt)$/i.test(name)?'文章':/\.(png|jpe?g|webp|gif|avif)$/i.test(name)?'图片':/\.(mp4|mov|webm)$/i.test(name)?'视频':null
}
async function sendFolder(){
 if(!folder||session)return;
 for(const r of records.filter(r=>r.kind==='任务'&&r.status==='待交接')){
  const dir=await folder.getDirectoryHandle(r.agent,{create:true});
  const name='task-'+r.id+'.json';
  try{await dir.getFileHandle(name);continue}catch(e){if(e.name!=='NotFoundError')throw e}
  const handle=await dir.getFileHandle(name,{create:true});
  const stream=await handle.createWritable();
  await stream.write(JSON.stringify({id:r.id,title:r.title,topic:r.topic,prompt:r.prompt,saveAs:r.id+'-作品标题.md'},null,2));
  await stream.close();
  await change(r.id,{status:'已交接'})
 }
}
let seenFiles=new Map();
async function scan(){
 if(!folder||session)return;
 for(const agent of agents){
  const dir=await folder.getDirectoryHandle(agent,{create:true});
  for await(const [name,h] of dir.entries()){
   const kind=fileKind(name);if(!kind||h.kind!=='file')continue;
   const file=await h.getFile(),key=agent+'/'+name+'-'+file.lastModified+'-'+file.size;
   if(!file.size||file.size>100e6||(kind==='文章'&&file.size>2e6)||records.some(r=>r.origin===key))continue;
   if(!seenFiles.has(key)){seenFiles.set(key,1);continue}
   const job=records.find(r=>r.kind==='任务'&&r.agent===agent&&name.startsWith(r.id+'-'));
   const title=name.slice(job?37:0).replace(/\.[^.]+$/,'')||job?.title||'未命名';
   const item=newItem({kind,title,agent,topic:job?.topic||'',job:job?.id||null,prompt:job?.prompt||'',status:'待审核',origin:key,bytes:file.size});
   if(kind==='文章')item.body=await file.text();else item.file=file;
   await insertItems([item]);if(job)await change(job.id,{status:'已完成'})
  }
 }
}
