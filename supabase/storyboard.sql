-- 스토리보드 테이블·이미지 저장소 (Supabase SQL Editor 에서 한 번 실행)
-- 보드: 로그인한 팀원은 모두 보기, 만든 사람만 수정·삭제
-- 댓글: 팀원 누구나 작성, 쓴 사람만 삭제
-- 이미지: 팀원은 모두 보기, 업로드·삭제는 각자 자기 폴더({user_id}/...)만

create table if not exists public.storyboards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_name text not null default '',
  title text not null default '새 스토리보드',
  frames jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.storyboard_comments (
  id uuid primary key default gen_random_uuid(),
  storyboard_id uuid not null references public.storyboards (id) on delete cascade,
  frame_id text not null,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- 2026-11-26 추가: 맨 왼쪽 시나리오 카드 내용 (이미 위 테이블을 만든 경우 이 줄만 실행)
alter table public.storyboards add column if not exists scenario jsonb not null default '{}'::jsonb;

create index if not exists storyboard_comments_board_idx on public.storyboard_comments (storyboard_id, created_at);

alter table public.storyboards enable row level security;
alter table public.storyboard_comments enable row level security;

drop policy if exists "팀원은 보드 보기" on public.storyboards;
create policy "팀원은 보드 보기" on public.storyboards
  for select to authenticated using (true);

drop policy if exists "본인 보드 만들기" on public.storyboards;
create policy "본인 보드 만들기" on public.storyboards
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "본인 보드 수정" on public.storyboards;
create policy "본인 보드 수정" on public.storyboards
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "본인 보드 삭제" on public.storyboards;
create policy "본인 보드 삭제" on public.storyboards
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "팀원은 댓글 보기" on public.storyboard_comments;
create policy "팀원은 댓글 보기" on public.storyboard_comments
  for select to authenticated using (true);

drop policy if exists "본인 이름으로 댓글 작성" on public.storyboard_comments;
create policy "본인 이름으로 댓글 작성" on public.storyboard_comments
  for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "본인 댓글 삭제" on public.storyboard_comments;
create policy "본인 댓글 삭제" on public.storyboard_comments
  for delete to authenticated using (author_id = auth.uid());

insert into storage.buckets (id, name, public)
values ('storyboard-images', 'storyboard-images', false)
on conflict (id) do nothing;

drop policy if exists "팀원은 스토리보드 이미지 보기" on storage.objects;
create policy "팀원은 스토리보드 이미지 보기" on storage.objects
  for select to authenticated using (bucket_id = 'storyboard-images');

drop policy if exists "본인 폴더에 스토리보드 이미지 올리기" on storage.objects;
create policy "본인 폴더에 스토리보드 이미지 올리기" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'storyboard-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "본인 스토리보드 이미지 삭제" on storage.objects;
create policy "본인 스토리보드 이미지 삭제" on storage.objects
  for delete to authenticated
  using (bucket_id = 'storyboard-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- 2026-12-02 추가: 보드 복사 시 댓글을 원래 작성자 그대로 복사 (이미 위를 실행했다면 아래만 실행)
-- 댓글은 '내 이름으로'만 쓸 수 있으므로, 사본 보드의 주인만 부를 수 있는 함수로 복사한다
create or replace function public.copy_storyboard_comments(src uuid, dst uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if not exists (select 1 from storyboards where id = dst and owner_id = auth.uid()) then
    raise exception '사본 보드의 주인만 댓글을 복사할 수 있습니다';
  end if;
  if exists (select 1 from storyboard_comments where storyboard_id = dst) then
    raise exception '이미 댓글이 있는 보드에는 복사할 수 없습니다';
  end if;
  insert into storyboard_comments (storyboard_id, frame_id, author_id, author_name, body, created_at)
    select dst, frame_id, author_id, author_name, body, created_at
    from storyboard_comments where storyboard_id = src;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.copy_storyboard_comments(uuid, uuid) from public, anon;
grant execute on function public.copy_storyboard_comments(uuid, uuid) to authenticated;
