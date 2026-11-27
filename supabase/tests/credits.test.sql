-- Credits: starting grant, atomic reserve, idempotency, refunds, ledger integrity, no self-service.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a4', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b4', 'b@example.test');

create temporary table t (k text primary key, v uuid);
grant all on t to service_role, authenticated;

select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  100, 'new user receives starting credits once');

-- Server reserves 25 credits for a 25-question job.
set local role service_role;
insert into t select 'j1', job_id from public.start_generation_job(
  '00000000-0000-0000-0000-0000000000a4', 'key-1', '{"exam":"SSC CGL"}', 25, 'openai', 'm');
select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  75, 'reservation deducts the estimated cost');

select results_eq(
  $$ select job_id, created from public.start_generation_job(
       '00000000-0000-0000-0000-0000000000a4', 'key-1', '{}', 25, 'openai', 'm') $$,
  $$ select (select v from t where k = 'j1'), false $$,
  'same idempotency key returns the same job');
select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  75, 'retry with the same key does not charge again');
select is((select count(*)::int from public.generation_jobs where user_id = '00000000-0000-0000-0000-0000000000a4'),
  1, 'retry does not create a second job');

-- Partial success: 20 of 25 delivered -> 5 refunded.
select lives_ok($$ select public.finish_generation_job((select v from t where k = 'j1'), 'completed', 20, 3, 20) $$,
  'finish job');
select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  80, 'unused credits refunded');
select lives_ok($$ select public.finish_generation_job((select v from t where k = 'j1'), 'completed', 20, 3, 20) $$,
  'finishing twice is a no-op');
select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  80, 'double finish does not double refund');

-- Failure refunds everything.
insert into t select 'j2', job_id from public.start_generation_job(
  '00000000-0000-0000-0000-0000000000a4', 'key-2', '{}', 10, 'openai', 'm');
select public.finish_generation_job((select v from t where k = 'j2'), 'failed', 0, 0, 10, 'timeout');
select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  80, 'failed generation is fully refunded');

-- Not enough credits: nothing is created or charged.
select throws_ok($$ select * from public.start_generation_job(
  '00000000-0000-0000-0000-0000000000a4', 'key-3', '{}', 81, 'openai', 'm') $$,
  'P0001', 'insufficient_credits', 'insufficient credits rejected');
select is((select count(*)::int from public.generation_jobs where idempotency_key = 'key-3'), 0,
  'no job left behind after insufficient credits');

-- Stale jobs are failed and refunded.
insert into t select 'j4', job_id from public.start_generation_job(
  '00000000-0000-0000-0000-0000000000a4', 'key-4', '{}', 5, 'openai', 'm');
reset role;
update public.generation_jobs set created_at = now() - interval '1 hour' where id = (select v from t where k = 'j4');
set local role service_role;
select is(public.fail_stale_generation_jobs('00000000-0000-0000-0000-0000000000a4'), 1, 'stale job failed');
select is((select balance from public.credit_balances where user_id = '00000000-0000-0000-0000-0000000000a4'),
  80, 'stale job refunded');

select is((select sum(amount)::int from public.credit_transactions where user_id = '00000000-0000-0000-0000-0000000000a4'),
  80, 'ledger sums to the balance');

select is(public.admin_adjust_credits('00000000-0000-0000-0000-0000000000a4', 20, 'Support credit', 'ticket-1'),
  100, 'admin adjustment is applied and audited');

-- Users cannot touch credits.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';
select throws_ok($$ update public.credit_balances set balance = 999999 $$, '42501', null,
  'user cannot set their own balance');
select throws_ok($$ insert into public.credit_transactions (user_id, amount, event_type, idempotency_key)
  values ('00000000-0000-0000-0000-0000000000a4', 1000, 'grant', 'x') $$, '42501', null,
  'user cannot grant themselves credits');
select throws_ok($$ select public.admin_adjust_credits('00000000-0000-0000-0000-0000000000a4', 1000, 'x', 'y') $$,
  '42501', null, 'user cannot call credit functions');
select results_eq($$ select user_id from public.credit_balances $$,
  $$ values ('00000000-0000-0000-0000-0000000000a4'::uuid) $$, 'user sees only their own balance');

select * from finish();
rollback;
