import {stdin} from 'node:process';
const action=process.argv[2],secret=process.env.STUDIO_TOKEN;
if(!['claim','submit','release'].includes(action)||!secret)throw Error('Set STUDIO_TOKEN and choose claim, submit or release');
let raw='';
if(action!=='claim'){stdin.setEncoding('utf8');for await(const chunk of stdin)raw+=chunk}
const payload=raw?JSON.parse(raw):{};
if(action==='submit'&&!payload.id)throw Error('Provide a unique id and reuse it for retries');
const result=await fetch('https://huimgafdsyjyvfedzsxe.supabase.co/rest/v1/rpc/studio_exchange',{
 method:'POST',redirect:'error',headers:{'Content-Type':'application/json',apikey:'sb_publishable_28hFDZyh59ZCYAGTyx5uJQ_oKvnak-d'},
 body:JSON.stringify({secret,action,payload}),signal:AbortSignal.timeout(30000)
});
const value=await result.json();
if(!result.ok)throw Error(value.message||String(result.status));
console.log(JSON.stringify(value));
