create table rumo_private.app_admins (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null unique,created_at timestamptz not null default now()
);
alter table rumo_private.app_admins enable row level security;
revoke all on rumo_private.app_admins from public,anon,authenticated;
insert into rumo_private.app_admins(user_id,email)
select id,lower(email) from auth.users where id='c81df282-f2a2-43c8-bc27-8e27aa1d740e'
and lower(email)='asafe.baptistelli1@gmail.com' and email_confirmed_at is not null and deleted_at is null;
do $migration$
declare d text;
begin
 if not exists(select from rumo_private.app_admins) then raise exception 'Conta confirmada ausente';end if;
 d:=pg_get_functiondef('rumo_private.license_manual(text,jsonb)'::regprocedure);
 if position('from rumo_private.portal_config where owner_id=uid and owner_email=email' in d)=0 then raise exception 'Versão divergente';end if;
 execute replace(d,'from rumo_private.portal_config where owner_id=uid and owner_email=email',
 'from (select owner_id,owner_email from rumo_private.portal_config union all select admin_entry.user_id,admin_entry.email from rumo_private.app_admins admin_entry) c where owner_id=uid and owner_email=email');
 d:=pg_get_functiondef('rumo_private.portal(text,jsonb)'::regprocedure);
 if position('from rumo_private.portal_config c' in d)=0 then raise exception 'Versão divergente';end if;
 execute replace(d,'from rumo_private.portal_config c',
 'from (select owner_id,owner_email from rumo_private.portal_config union all select admin_entry.user_id,admin_entry.email from rumo_private.app_admins admin_entry) c');
end $migration$;