'use strict'
const $=id=>document.getElementById(id),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([a,v])=>a+'="'+v+'"').join(' ')+'/>').join('')}</svg>`;
const btn=(act,label,i='',cls='',id='')=>`<button type="button" data-act="${act}" data-id="${esc(id)}" class="${cls}" aria-label="${esc(label||act)}">${i?icon(i):''}${esc(label)}</button>`;
const opts=(arr,value)=>arr.map(x=>`<option ${value===x?'selected':''}>${esc(x)}</option>`).join('');
const nav={'工作台':'LayoutDashboard','AI 任务':'Bot','全部作品':'Library','文章':'FileText','图片':'Image','视频':'Film','作品集':'Layers','收藏':'Star','接入设置':'Settings'};
let page='工作台',filter='全部',topic='',status='全部状态',busy=false,timer,active,urls=[];
const modal=$('modal'),view=$('view'),search=$('search'),actButton=btn('add','收录作品','Plus','primary'),taskButton=btn('task','新建任务','Sparkles','plain');
$('menu').innerHTML=icon('Menu');$('glass').innerHTML=icon('Search');$('refresh').innerHTML=icon('RefreshCw');
function toast(t){const el=$('notice');(modal.open?modal:document.body).append(el);el.textContent=t;clearTimeout(timer);timer=setTimeout(()=>el.textContent='',4000)}
function show(title,html){document.body.append($('notice'));modal.innerHTML=`<div class="row"><h2>${esc(title)}</h2>${btn('close','','X')}</div>`+html;if(!modal.open)modal.showModal();modal.scrollTop=0}
const size=n=>n<1e3?n+' B':n<1e6?(n/1000).toFixed(1)+' KB':(n/1e6).toFixed(2)+' MB';
const date=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const pill=r=>`<span class="pill ${r.status.startsWith('待')?'warm':''}">${esc(r.status)}</span>`;
const works=()=>records.filter(r=>r.kind!=='任务'),jobs=()=>records.filter(r=>r.kind==='任务'),topics=()=>[...new Set(records.map(r=>r.topic).filter(Boolean))];
function empty(task=false){return `<div class="empty"><i class="badge">${icon(task?'Bot':'Inbox')}</i><h3>${search.value||filter!=='全部'||status!=='全部状态'?'没有匹配的内容':task?'还没有创作任务':'这里将展示你的作品'}</h3><p>${task?'把同一份需求分配给多个 AI':'支持文章、图片、视频和外部链接'}</p>${task?taskButton:btn('add','收录作品','Plus','plain')}</div>`}
const line=r=>`<div class="item" role="button" tabindex="0" data-act="open" data-id="${r.id}"><i class="badge ${r.kind}">${icon(nav[r.kind]||'Bot')}</i><div><b class="cut">${esc(r.title)}</b><p class="cut">${esc(r.agent)} · ${date(r.created)}</p></div>${pill(r)}</div>`;
const tabs=()=>`<div class="tabs">${['全部',...types].map(t=>btn('filter',t,'',filter===t?'active':'',t)).join('')}</div>`;
function home(list){
 const latest=list.filter(r=>filter==='全部'||r.kind===filter).slice(0,5);
 const counts=[...types,'待审核'].map((t,i)=>btn('page',t,nav[t]||'Clock','',t).replace(icon(nav[t]||'Clock')+t,`<i class="badge">${icon(nav[t]||'Clock')}</i><div><span>${t}</span><b>${works().filter(r=>r.kind===t||r.status===t).length}</b></div>`)).join('');
 return `<div class="hero"><div class="kicker">${date(new Date()).slice(0,10)}　/　创作空间</div><h1>今天，想创作点什么？</h1><p>把灵感交给 AI，在这里挑选和整理作品。</p><div class="tools foot">${actButton}${taskButton}</div></div>
 <div class="stats">${counts}</div><div class="split"><div class="panel"><div class="row"><h2>最近作品</h2>${btn('page','查看全部','ArrowUpRight','mini','全部作品')}</div>${tabs()}${latest.map(line).join('')||empty()}</div>
 <div class="panel"><div class="row"><h2>AI 任务</h2>${btn('page','管理任务','ChevronRight','mini','AI 任务')}</div><div class="agents">${agents.map(a=>`<div><b><span class="dot"></span>${a}</b><p>${jobs().filter(r=>r.agent===a&&r.status!=='已完成').length} 项未完成</p></div>`).join('')}</div>${jobs().filter(r=>r.status!=='已完成').slice(0,3).map(line).join('')||`<p>${folder?'文件夹已连接，等待作品回传。':'尚无待办。可复制任务给 AI，或连接本机文件夹。'}</p>`}<div class="foot">${btn('settings','配置 AI 交接','FolderOpen','plain')}</div></div></div>`
}
function card(r){return `<article class="card" data-act="open" data-id="${r.id}" tabindex="0"><div class="cover">${r.body?'<div class="excerpt">'+esc(r.body.slice(0,160))+'</div>':r.file&&r.kind==='图片'?'<img alt="" loading="lazy" id="img'+r.id+'">':icon(r.link?'Link':nav[r.kind])}</div><div class="desc"><h3 class="cut">${esc(r.title)}</h3><p class="cut">${esc(r.agent)} · ${esc(r.topic||r.kind)} · ${date(r.created).slice(5,10)}</p><div class="row">${pill(r)}${btn('star','','Star',r.favorite?'star':'',r.id)}</div></div></article>`}
function render(){
 const localMode=!session;
 $('title').textContent=page;$('account').innerHTML=icon(localMode?'HardDrive':'Cloud')+(localMode?'本机版':'云端');
 $('side').innerHTML=`<div class="brand"><i>${icon('Feather')}</i><b>拾集<small>MEDIA STUDIO</small></b></div>`+Object.entries(nav).map(([t,i],k)=>(k===2?'<small>内容管理</small>':k===8?'<div class="spacer"></div>':'')+btn('page',t,i,page===t?'active':'',t)).join('')+`<div class="usage"><b>${icon('HardDrive')}　${localMode?'本机作品':'云端作品'}</b><br>文件约 ${size(works().filter(r=>r.file||r.path).reduce((s,r)=>s+r.bytes,0))}<br>${localMode?'仅此浏览器可见':'视频优先保存链接'}</div>`;
 const q=search.value.trim().toLowerCase(),list=records.filter(r=>[r.title,r.topic,r.body,r.prompt,r.agent].join(' ').toLowerCase().includes(q));
 let items=list.filter(r=>r.kind!=='任务'&&(!types.includes(page)||page===r.kind)&&(page!=='收藏'||r.favorite)&&(!topic||topic===r.topic)&&(status==='全部状态'||status===r.status)&&(filter==='全部'||r.kind===filter));
 const heading=`<div class="row"><h2>${esc(topic||page)}</h2><div class="tools">${page==='AI 任务'?taskButton:actButton}</div></div>`;
 if(page==='工作台'&&!q)view.innerHTML=home(items);
 else if(page==='接入设置')view.innerHTML=settings();
 else if(page==='AI 任务'){view.innerHTML=heading+`<div class="panel foot"><p>同一需求可分配给多个 AI。选择任务查看提示词、交接方式和回传作品。</p>${list.filter(r=>r.kind==='任务').map(line).join('')||empty(true)}</div>`}
 else if(page==='作品集'&&!topic)view.innerHTML=heading+'<p>收录作品或创建任务时填写相同的作品集名称，即可自动分组。</p><div class="grid">'+topics().filter(t=>t.toLowerCase().includes(q)).map(t=>btn('topic',t+' · '+works().filter(r=>r.topic===t).length+' 件','Folder','plain',t)).join('')+'</div>'+(topics().length?'':empty());
 else{
 view.innerHTML=heading+`<div class="tools foot">${types.includes(page)?'':tabs()}<select id="status">${opts(['全部状态','待审核','已采用','已发布','需修改'],status)}</select>${topic?btn('page','所有作品集','Layers','plain','作品集'):''}</div>`+(items.length?'<div class="grid">'+items.map(card).join('')+'</div>':empty())+(q?list.filter(r=>r.kind==='任务').map(line).join(''):'');
 $('status').onchange=e=>{status=e.target.value;render()};
 for(const r of items){let img=$('img'+r.id);if(img)media(r).then(url=>img.src=url)}
 }
}
function settings(){return `<div class="panel"><h2>存储与同步</h2><p>${session?'已登录 '+esc(session.user.email)+'。仅按需读取云端原图和视频。':'作品保存在当前浏览器，清除网站数据会丢失。请保留原文件，并定期导出文章和任务。'}</p><div class="tools">${btn('account',session?'退出登录':'云端登录','Cloud','plain')}${btn('export','导出文本与清单','Download','plain')}</div></div>
 <div class="panel foot"><h2>文件夹自动收录</h2><p>在电脑端 Chrome 或 Edge 选择专用空目录。看板会创建 ChatGPT、Codex、Muse、Gemini 四个子目录，把任务写成 JSON。允许读写该目录的 AI 可以直接读取任务并将成品放回对应子目录。</p><p>页面打开期间约每 8 秒检查一次。支持 UTF-8 的 .md / .txt（最多 2 MB）、常见图片、MP4、MOV 和 WebM（最多 100 MB）。成品文件名以任务 ID 和短横线开头时自动关联任务。重新打开页面后需重新选择目录。</p><p>${folder?'已连接 '+esc(folder.name):'未连接。仅在本机版可用。'}</p>${session?'':btn('folder',folder?'断开文件夹':'连接专用目录','FolderOpen','primary')}</div>
 <div class="panel foot"><h2>网页 AI 交接</h2><p>打开任务，复制提示词并交给对应 AI。下载成品至对应目录，或在任务里点「收录成果」。接入目录本身不会启动模型，也不会使用你的付费额度。</p></div>`}
function edit(task=false,job){
 const kind=types.includes(page)?page:'文章';
 show(task?'新建创作任务':job?'收录任务成果':'收录作品',`<form id="editor"><label>标题<input name="title" required maxlength="180" value="${esc(job?.title)}" placeholder="给这次创作起个名字"></label>
 ${task?`<label>分配给 AI（可多选）</label><div class="tools">${agents.map((a,i)=>`<label><input type="checkbox" name="agents" value="${a}" ${!i?'checked':''}> ${a}</label>`).join('')}</div><p>${folder?'保存后写入对应 AI 的文件夹。':'创建后可复制提示词给 AI，当前不会自动启动模型。'}</p>`:`<div class="tools"><label>类型<select name="kind" id="kind">${opts(types,kind)}</select></label><label>来源<select name="agent" ${job?'disabled':''}>${opts(['手动',...agents],job?.agent)}</select></label></div><div id="content"></div>`}
 <label>作品集<input name="topic" list="topics" maxlength="100" placeholder="输入新名称或选择已有分组" value="${esc(job?.topic||topic)}"></label><datalist id="topics">${opts(topics())}</datalist>
 <label>提示词<textarea name="prompt" rows="${task?5:2}" ${task?'required':''}>${esc(job?.prompt)}</textarea></label>
 <div class="tools foot">${btn('close','取消','','plain')}<button class="primary">${task?'创建任务':'保存作品'}</button></div></form>`);
 if(!task){
 const switchKind=()=>{$('content').innerHTML=$('kind').value==='文章'?'<label>正文<textarea rows="6" name="body" required></textarea></label>':`<label>分享链接<input name="link" type="url" placeholder="https://"></label><p>建议视频仅存长期有效的链接，不占用文件额度。</p><label>或选择本机文件<input type="file" name="file" accept="${$('kind').value==='图片'?'image/*':'video/*'}"></label>`};
 $('kind').onchange=switchKind;switchKind()
 }
 $('editor').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);run(e.submitter,async()=>{
 const base={title:f.get('title').trim(),topic:f.get('topic').trim(),prompt:f.get('prompt').trim()};
 if(!base.title)throw Error('请填写标题');
 if(task){
 const names=f.getAll('agents');if(!names.length||!base.prompt)throw Error('请选择 AI 并填写提示词');
 await insertItems(names.map(agent=>newItem({...base,agent})))
 }else{
 const r=newItem({...base,job:job?.id||null,kind:f.get('kind'),agent:job?.agent||f.get('agent'),status:'待审核',body:f.get('body')?.trim()||'',link:f.get('link')?.trim()||''});
 const file=f.get('file');
 if(r.kind==='文章'&&!r.body)throw Error('请填写文章正文');
 if(r.kind!=='文章'){
 if(!!r.link===!!file?.size)throw Error('请选择链接或文件其中一种');
 if(r.link&&new URL(r.link).protocol!=='https:')throw Error('仅支持 HTTPS 链接');
 if(file?.size){if(fileKind(file.name)!==r.kind||!file.type.startsWith(r.kind==='图片'?'image/':'video/'))throw Error('请选择匹配类型的常用媒体文件');if(file.size>(session?20:100)*1e6)throw Error('文件过大，请改用链接');r.file=file;r.bytes=file.size}
 }
 await insertItems([r]);if(job)await change(job.id,{status:'已完成'})
 }
 modal.close();go(task?'AI 任务':'全部作品');toast(task?'任务已创建':'已收录')
 })}
}

async function openItem(r){
 active=r;const task=r.kind==='任务';
 show(r.title,`<p>${esc(r.agent)} · ${esc(r.topic||r.kind)} · ${date(r.created)} 北京时间</p>
 ${r.prompt?'<details '+(task?'open':'')+'><summary>提示词</summary><pre>'+esc(r.prompt)+'</pre></details>':''}
 ${r.body?'<pre>'+esc(r.body)+'</pre>':''}<div id="preview"></div>
 ${r.link&&r.link.startsWith('https://')?`<a class="action" target="_blank" rel="noopener noreferrer" href="${esc(r.link)}">打开原链接</a>`:''}
 <div class="tools foot">${task?pill(r)+btn('copy','复制任务','Copy','plain')+btn('result','收录成果','Plus','primary'):`<select id="state">${opts(['待审核','已采用','需修改','已发布'],r.status)}</select>${btn('saveState','更新状态','Check','plain')}


 ${r.body?btn('copy','复制文章','Copy','primary'):''}${btn('star',r.favorite?'已收藏':'收藏','Star',r.favorite?'star':'',r.id)}`}</div>
 ${task?works().filter(w=>w.job===r.id).map(line).join(''):''}`);
 if(r.path||r.file){
 let root=$('preview');root.textContent='加载中…';const url=await media(r);
 root.innerHTML=(r.kind==='图片'?`<img src="${url}" alt="">`:`<video src="${url}" controls playsinline></video>`)+`<a href="${url}" download="${esc(r.file?.name||r.title)}">下载原文件 · ${size(r.bytes)}</a>`
 }
}
function go(t){page=t==='待审核'?'全部作品':t;topic='';filter='全部';search.value='';status=t==='待审核'?t:'全部状态';$('side').classList.remove('open');render();scrollTo(0,0)}
function account(){
 if(session){show('退出云端',btn('logout','返回本机版','HardDrive','plain'));return}
 if(!publicKey){show('本机工作区','<p>当前版本保存在这台设备的浏览器中，未连接云端。请保留原文件，不要清除网站数据。导出清单包含正文、链接和任务，媒体原件需单独保存。</p>'+btn('export','导出文本与清单','Download','primary'));return}
 show('云端登录',`<p>本机和云端分开存储，登录不会上传已有文件。关闭或刷新页面需重新登录。</p><form id="login"><label>邮箱<input type="email" name="email" required></label><label>密码<input type="password" name="password" minlength="10" required></label><div class="tools foot"><button class="primary">登录</button><button class="plain" value="signup">注册并验证邮箱</button></div></form>`);
 $('login').onsubmit=e=>{e.preventDefault();const form=new FormData(e.target);run(e.submitter,async()=>{
 const signup=e.submitter.value==='signup';
 const result=await api('/auth/v1/'+(signup?'signup':'token?grant_type=password'),'POST',{email:form.get('email'),password:form.get('password')});
 if(!result.access_token){toast('请先在邮件中确认，然后回到本页登录');return}
 folder=null;session=result;records=[];clearMedia();modal.close();go('工作台')
 })}
}
async function run(b,fn){
 if(busy)return;busy=true;if(b)b.disabled=true;
 try{await fn();await loadItems();if(folder){await sendFolder();await scan();await loadItems()}render()}
 catch(e){if(e.name!=='AbortError')toast(e.message)}
 finally{busy=false;if(b)b.disabled=false}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b){if(!e.target.closest('aside'))$('side').classList.remove('open');return}
 const {act,id}=b.dataset,r=records.find(r=>r.id===id);
 try{switch(act){
 case 'menu':$('side').classList.toggle('open');break;
 case 'page':go(id);break;
 case 'settings':go('接入设置');break;
 case 'add':edit();break;
 case 'task':edit(true);break;
 case 'result':edit(false,active);break;
 case 'open':await openItem(r);break;
 case 'topic':topic=id;render();break;
 case 'filter':filter=id;render();break;
 case 'close':modal.close();break;
 case 'star':run(b,async()=>{await change(id,{favorite:!r.favorite});if(modal.open)modal.close()});break;
 case 'saveState':run(b,async()=>{await change(active.id,{status:$('state').value});modal.close()});break;
 case 'copy':await navigator.clipboard.writeText(active.title+'\n\n'+(active.body||active.prompt));toast('已复制');break;
 case 'sync':run(b,async()=>{});break;
 case 'account':account();break;
 case 'logout':run(b,async()=>{await api('/auth/v1/logout?scope=local','POST');session=null;clearMedia();records=[];modal.close();go('工作台')});break;
 case 'export':{
 const file=new Blob([JSON.stringify(records.map(({file,...r})=>r),null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='拾集-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);break}
 case 'folder':run(b,async()=>{
 if(folder){folder=null;return}
 if(!window.showDirectoryPicker)throw Error('请使用电脑上的 Chrome 或 Edge');
 const dir=await showDirectoryPicker({mode:'readwrite'});
 for await(const [name,h] of dir.entries())if(!agents.includes(name)||h.kind!=='directory')throw Error('请选择空目录或之前的专用目录');
 folder=dir;seenFiles.clear()
 });break;
 }}catch(err){toast(err.message)}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('article,.item'))e.target.click()});
search.oninput=()=>{if(page==='接入设置')page='全部作品';render()};
run(null,async()=>{});
setInterval(()=>{if((session||folder)&&!modal.open&&!document.hidden)run(null,async()=>{})},8000)
const cloudEntry=document.createElement('script');cloudEntry.src='cloud.js';document.head.append(cloudEntry);
