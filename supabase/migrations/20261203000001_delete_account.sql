-- Deleting your account (#68). Run it once in the Supabase SQL editor, or with
-- `supabase db push`, after the earlier migrations. Plan in docs/backend.md.
--
-- The browser can't delete a Supabase Auth user, so this function does it for the player who calls
-- it, and only them. Everything stored about a player hangs off auth.users with `on delete
-- cascade`, so it all goes in the same transaction: their profile (display name and settings), the
-- games Supabase scored for them (and so their leaderboard entries), and their saved games (#67).
-- If anything fails, nothing is deleted.

create function public.delete_account()
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in to delete your account' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- Signed-in players only. Supabase grants new functions to anon as well as to public by default,
-- so take both back.
revoke execute on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
