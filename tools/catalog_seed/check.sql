\pset pager off
select relname, pg_size_pretty(pg_total_relation_size(oid)) total from pg_class where relnamespace='public'::regnamespace and relkind='r' order by pg_total_relation_size(oid) desc limit 5;
select pg_size_pretty(sum(pg_column_size(description))) descriptions, count(description) from public.works;
insert into auth.users (id,email) values ('11111111-1111-1111-1111-111111111111','a@example.com');
update public.profiles set status='active' where id='11111111-1111-1111-1111-111111111111';
create temp table q(t text);
insert into q values ('yesteryear'),('yesteryear burke'),('il nome della rosa'),('l''amica geniale'),('elena ferrante'),('harry potter'),('dune'),('it'),('1984 orwell'),('la'),('signore degli anelli'),('rosa'),('il nome della rsoa'),('se questo è un uomo'),('sally rooney'),('camilleri'),('fourth wing'),('le otto montagne'),('stoner'),('the');
grant select on q to authenticated;
create temp table r(t text, ms numeric, hits text); grant all on r to authenticated;
set role authenticated; set request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ declare x text; a timestamptz; h text; begin
 perform count(*) from public.search_works('riscaldamento',10);
 for x in select t from q loop a:=clock_timestamp();
  select string_agg(title||' ['||popularity||']',' | ') into h from (select * from public.search_works(x,5)) s;
  insert into r values (x, round(extract(epoch from clock_timestamp()-a)*1000), h); end loop; end $$;
select * from r;
reset role;
select w.title, w.popularity, string_agg(e.language||':'||e.title||case when e.cover_id is null then '' else '*' end,' / ') from public.works w join public.editions e on e.work_id=w.id where exists(select 1 from public.editions i where i.work_id=w.id and i.language='it') group by w.id order by w.popularity desc limit 25;
select w.title, w.popularity, (select a.name from public.work_authors wa join public.authors a on a.id=wa.author_id where wa.work_id=w.id limit 1) from public.works w where exists(select 1 from public.editions i where i.work_id=w.id and i.language='it') order by w.popularity limit 15;
select count(*) filter (where language='it') it, count(*) filter (where language='it' and cover_id is not null) it_cover, count(*) filter (where cover_id is not null) cover, count(*) from public.editions;
select min(popularity), percentile_cont(0.5) within group(order by popularity) from public.works;
