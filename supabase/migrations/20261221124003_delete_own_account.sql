create function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.users as account
  where account.id = (select auth.uid())
    and exists (
      select 1 from auth.sessions as session
      where session.user_id = account.id
        and session.id::text = (select auth.jwt() ->> 'session_id')
    );

  if not found then
    raise exception 'An active account session is required' using errcode = '28000';
  end if;
end;
$$;

revoke execute on function public.delete_own_account() from public, anon, authenticated, service_role;
grant execute on function public.delete_own_account() to authenticated;
