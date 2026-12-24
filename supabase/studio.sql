create table public.works(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id),
 created timestamptz not null default now(),
 title text not null check (length(trim(title)) between 1 and 180),
 kind text not null check(kind in ('文章','图片','视频','任务')),
 agent text not null check(agent in ('ChatGPT','Codex','Muse','Gemini','手动')),
 topic text not null default '' check(length(topic)<=100),
 body text not null default '' check(octet_length(body)<=2000000),
 prompt text not null default '' check(octet_length(prompt)<=100000),
 status text not null default '待审核' check(status in ('待审核','已采用','已发布','需修改','待交接','已交接','已完成','生产中')),
 favorite boolean not null default false,
 link text not null default '' check(link='' or link like 'https://%'),
 bytes bigint not null default 0 check(bytes between 0 and 20000000),
 path text not null default '' check(path='' or path=owner::text||'/'||id::text),
 job uuid,
 unique(owner,id),
 foreign key(owner,job) references public.works(owner,id)
);
create index works_recent on public.works(owner,created desc);
create index works_jobs on public.works(owner,job);
alter table public.works enable row level security;
revoke all on public.works from public,anon,authenticated;
grant select,insert,update(status,favorite) on public.works to authenticated;
create policy own_works on public.works for all to authenticated
 using (owner=(select auth.uid())) with check (owner=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('media','media',false,20000000,array['image/png','image/jpeg','image/webp','image/gif','image/avif','video/mp4','video/quicktime','video/webm']);
create policy studio_upload on storage.objects for insert to authenticated
 with check(bucket_id='media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy studio_read on storage.objects for select to authenticated
 using(bucket_id='media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create schema studio_private;
revoke all on schema studio_private from public,anon,authenticated;
create table studio_private.agents(
 owner uuid not null references auth.users(id),
 agent text not null check(agent in ('ChatGPT','Codex','Muse','Gemini')),
 digest bytea not null unique,
 primary key(owner,agent)
);
alter table studio_private.agents enable row level security;
create function public.register_agent(source text) returns text
 language plpgsql security definer set search_path='' as $$
declare secret text:=gen_random_uuid()::text||gen_random_uuid()::text;
begin
 insert into studio_private.agents(owner,agent,digest)
 values(auth.uid(),source,sha256(convert_to(secret,'UTF8')));
 return secret;
end $$;
revoke all on function public.register_agent(text) from public,anon,authenticated;
grant execute on function public.register_agent(text) to authenticated;

create function public.studio_exchange(secret text, action text, payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 a studio_private.agents; task public.works; result_id uuid; kind_in text;
begin
 select * into a from studio_private.agents where digest=sha256(convert_to(secret,'UTF8'));
 if not found then raise exception 'Invalid agent'; end if;
 if action='claim' then
  select * into task from public.works where owner=a.owner and agent=a.agent
    and kind='任务' and status='待交接' order by created limit 1 for update skip locked;
  if not found then return '{}'::jsonb; end if;
  update public.works set status='生产中' where id=task.id;
  return jsonb_build_object('id',task.id,'title',task.title,'topic',task.topic,'prompt',task.prompt);
 end if;
 if payload->>'job' is not null then
  select * into task from public.works where owner=a.owner and agent=a.agent
   and kind='任务' and id=(payload->>'job')::uuid for update;
  if not found then raise exception 'Unknown task'; end if;
 end if;
 if action='release' and task.status='生产中' then
  update public.works set status='待交接' where id=task.id;
  return jsonb_build_object('released',task.id);
 end if;
 if action<>'submit' or action is null then raise exception 'Unknown action'; end if;
 result_id:=(payload->>'id')::uuid;
 kind_in:=payload->>'kind';
 if kind_in='文章' then
  if coalesce(trim(payload->>'body'),'')='' then raise exception 'Article missing'; end if;
 elsif kind_in in ('图片','视频') then
  if coalesce(payload->>'link','') not like 'https://%' then raise exception 'HTTPS required'; end if;
 else raise exception 'Unknown format'; end if;
 insert into public.works(id,owner,title,kind,agent,topic,body,prompt,link,job)
 values(result_id,a.owner,payload->>'title',kind_in,a.agent,
  coalesce(task.topic,payload->>'topic',''),coalesce(payload->>'body',''),
  coalesce(task.prompt,payload->>'prompt',''),coalesce(payload->>'link',''),task.id)
 on conflict(id) do nothing;
 if not found then
  if exists(select 1 from public.works where owner=a.owner and agent=a.agent and id=result_id
   and job is not distinct from task.id and kind=kind_in and title=payload->>'title'
   and body=coalesce(payload->>'body','') and link=coalesce(payload->>'link','')) then
   return jsonb_build_object('duplicate',result_id);
  end if;
  raise exception 'ID conflict';
 end if;
 if task.id is not null then update public.works set status='已完成' where id=task.id; end if;
 return jsonb_build_object('created',result_id);
end $$;
revoke all on function public.studio_exchange(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.studio_exchange(text,text,jsonb) to anon,authenticated;
