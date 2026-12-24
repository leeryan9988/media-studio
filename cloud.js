'use strict';
storageBase='https://huimgafdsyjyvfedzsxe.supabase.co';
publicKey='sb_publishable_28hFDZyh59ZCYAGTyx5uJQ_oKvnak-d';
const oldRender=render, oldSettings=settings;
render=function(){
 oldRender();
 if(page==='工作台'&&matchMedia('(max-width:820px)').matches)$('title').textContent='赚100万';
 if(!session){
 $('account').innerHTML=icon('Cloud')+'云端登录';
 const area=document.querySelector('.usage');
 if(area)area.insertAdjacentHTML('beforeend','<br><a href="?cloud=1">进入云端工作区</a>');
 }else{
 const info=document.querySelector('.usage');
 const bytes=works().reduce((n,r)=>n+(r.path?r.bytes:0),0);
 info.insertAdjacentHTML('beforeend','<br>文件参考额度 1 GB<br>已登记 '+(bytes/1e7).toFixed(2)+'%');
 const hint=document.querySelector('#editor .tools + p');
 if(hint)hint.textContent='已接入的执行程序可领取任务。未接入时请手动复制提示词。';
 }
};
settings=function(){
 if(!session)return oldSettings();
 return `<div class="panel"><h2>云端工作区</h2><p>${esc(session.user.email)} · 个人作品仅本人登录后可见。文件按需加载，视频建议保留长期链接。容量按当前作品记录估算，以 Supabase 用量页为准。</p><div class="tools">${btn('account','退出登录','Cloud','plain')}${btn('export','导出文本与清单','Download','plain')}</div></div>
 <div class="panel foot"><h2>AI 接口</h2><p>能调用 HTTPS 接口的程序可以领取分配给自己的任务，提交文章或图片、视频链接。创建令牌不会自动运行模型。没有接入程序时，可以复制任务提示词，完成后手动收录。</p>
 <div class="tools">${agents.map(a=>btn('agentKey',a,'Bot','plain',a)).join('')}</div><p><a href="bridge.md" target="_blank" rel="noopener">查看接入说明</a></p></div>`
};
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 if(b.dataset.act==='agentKey'&&session){
 const source=b.dataset.id;
 show(source+' 接入',`<p>令牌允许读取分配给 ${esc(source)} 的待办提示词、回传新作品。请仅交给可信执行程序，不要发在聊天或公开仓库中。每个来源只创建一次，请妥善保管。</p>${btn('issue','生成专用令牌','Check','primary',source)}`)
 }
 if(b.dataset.act==='issue'&&session)run(b,async()=>{
 try{
 const key=await api('/rest/v1/rpc/register_agent','POST',{source:b.dataset.id});
 show('请立即安全保存',`<p>关闭后无法再次查看。请存入密码管理器。</p><textarea readonly rows="3">${esc(key)}</textarea><p>接口地址</p><pre>${storageBase}/rest/v1/rpc/studio_exchange</pre>`)
 }catch(e){throw Error(/duplicate|unique/.test(e.message)?'此来源已生成令牌，请使用之前保存的令牌。':e.message)}
 })
});
modal.addEventListener('close',()=>{if(modal.querySelector('textarea[readonly]'))modal.replaceChildren()});
const callback=new URLSearchParams(location.hash.slice(1));
if(callback.has('access_token')||callback.has('error_description')){
 history.replaceState(null,'',location.pathname+'?cloud=1');
 account();
 toast(callback.has('error_description')?'邮件链接过期或无效，请先尝试登录。':'邮箱验证已返回，请使用刚注册的邮箱和密码登录。');
 for(const key of Array.from(callback.keys()))callback.delete(key);
}else if(location.search.includes('cloud=1'))account();
render();
matchMedia('(max-width:820px)').addEventListener('change',render);
