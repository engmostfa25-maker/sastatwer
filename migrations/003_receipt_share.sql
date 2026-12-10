-- Tatweer SAS: make a receipt shareable the way it is actually used in Egypt -
-- printed at the desk, or sent on WhatsApp as a link that opens the receipt.

alter table receipts
  add column if not exists purpose      text,
  add column if not exists share_token  text unique
      default encode(gen_random_bytes(16), 'hex'),
  add column if not exists snapshot     jsonb,
  add column if not exists share_count  integer not null default 0;

comment on column receipts.purpose is
  'What the money was for, frozen at issue time, e.g. اشتراك شهري - ديسمبر 2026';
comment on column receipts.share_token is
  'Unguessable token for the public receipt page /r/<token>. Never reused, never guessable from the number.';
comment on column receipts.snapshot is
  'Facility name, member name, lines and totals as printed, so a later rename never rewrites an old receipt.';

create index if not exists receipts_share_token_idx on receipts (share_token);

-- What the public receipt page renders: no internal ids, no other members,
-- nothing that is not on the paper receipt.
create or replace view v_receipt_public as
select
  r.share_token,
  r.number,
  r.year,
  r.amount,
  r.method,
  r.purpose,
  r.issued_at,
  r.voided_at,
  r.void_reason,
  coalesce(r.snapshot->>'facilityName', f.name) as facility_name,
  coalesce(r.snapshot->>'memberName', m.name)   as member_name,
  coalesce(r.snapshot->>'memberCode', m.code)   as member_code,
  r.snapshot
from receipts r
join facilities f on f.id = r.facility_id
left join members m on m.id = r.member_id;

-- record_payment now freezes the purpose and the snapshot at issue time.
create or replace function record_payment(
  p_facility_code text,
  p_member_code   text,
  p_amount        numeric,
  p_method        text,
  p_due_id        uuid default null,
  p_shift_id      uuid default null,
  p_issued_by     uuid default null,
  p_issued_label  text default null,
  p_purpose       text default null
) returns table (receipt_id uuid, receipt_number integer, receipt_year integer, payment_id uuid, due_status text, share_token text)
as $$
declare
  v_facility      uuid;
  v_facility_name text;
  v_member        uuid;
  v_member_name   text;
  v_member_code   text;
  v_payment       uuid;
  v_number        integer;
  v_year          integer := extract(year from current_date)::int;
  v_receipt       uuid;
  v_token         text;
  v_purpose       text;
  v_due           member_dues%rowtype;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'المبلغ يجب أن يكون أكبر من صفر';
  end if;

  select id, name into v_facility, v_facility_name from facilities where code = p_facility_code;
  if v_facility is null then raise exception 'الفرع غير موجود'; end if;

  select id, name, code into v_member, v_member_name, v_member_code from members where code = p_member_code;
  if v_member is null then raise exception 'العضو غير موجود'; end if;

  v_purpose := coalesce(p_purpose, 'دفعة');

  insert into payments (facility_id, member_id, kind, amount, method)
  values (v_facility, v_member, 'membership', p_amount, p_method)
  returning id into v_payment;

  v_number := next_receipt_number(v_facility, v_year);

  insert into receipts (
    facility_id, member_id, due_id, payment_id, shift_id, number, year, amount, method,
    issued_by, issued_label, purpose, snapshot
  ) values (
    v_facility, v_member, p_due_id, v_payment, p_shift_id, v_number, v_year, p_amount, p_method,
    p_issued_by, p_issued_label, v_purpose,
    jsonb_build_object(
      'facilityName', v_facility_name,
      'memberName',   v_member_name,
      'memberCode',   v_member_code,
      'purpose',      v_purpose,
      'amount',       p_amount,
      'method',       p_method
    )
  )
  returning id, share_token into v_receipt, v_token;

  if p_due_id is not null then
    select * into v_due from member_dues where id = p_due_id for update;
    if v_due.id is null then raise exception 'المستحق غير موجود'; end if;
    if v_due.member_id <> v_member then raise exception 'المستحق لا يخص هذا العضو'; end if;

    update member_dues
       set amount_paid = least(amount, amount_paid + p_amount),
           status = case
                      when least(amount, amount_paid + p_amount) >= amount then 'paid'
                      when amount_paid + p_amount > 0 then 'partial'
                      else 'unpaid'
                    end
     where id = p_due_id;
  end if;

  return query
    select v_receipt, v_number, v_year, v_payment,
           (select status from member_dues where id = p_due_id), v_token;
end;
$$ language plpgsql;

-- Backfill share tokens for any receipt that somehow has none, and freeze
-- purpose text for the ones issued before this migration.
update receipts r
   set purpose = coalesce(r.purpose, 'دفعة'),
       share_token = coalesce(r.share_token, encode(gen_random_bytes(16), 'hex'))
 where r.purpose is null or r.share_token is null;
