// Ledger schema fixes. Idempotent: safe to run more than once.
//
// 1. Two record_payment() overloads existed (8 and 9 arguments, the 9-argument
//    one with a defaulted purpose). A call with 8 arguments matched both and the
//    database answered "function ... is not unique", so every payment failed.
//    The 8-argument copy is dropped and the 9-argument one is the only one.
// 2. The surviving function used RETURNING id, share_token unqualified, which
//    PL/pgSQL resolved against both the table and the function's own variables
//    ("column reference share_token is ambiguous"). It is recreated with the
//    columns qualified.
import { sql } from '../api/db.js';

await sql('drop function if exists record_payment(text,text,numeric,text,uuid,uuid,uuid,text)');

const body = `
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
  returning payments.id into v_payment;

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
  returning receipts.id, receipts.share_token into v_receipt, v_token;

  if p_due_id is not null then
    select * into v_due from member_dues where member_dues.id = p_due_id for update;
    if v_due.id is null then raise exception 'المستحق غير موجود'; end if;
    if v_due.member_id <> v_member then raise exception 'المستحق لا يخص هذا العضو'; end if;

    update member_dues
       set amount_paid = least(member_dues.amount, member_dues.amount_paid + p_amount),
           status = case
                      when least(member_dues.amount, member_dues.amount_paid + p_amount) >= member_dues.amount then 'paid'
                      when member_dues.amount_paid + p_amount > 0 then 'partial'
                      else 'unpaid'
                    end
     where member_dues.id = p_due_id;
  end if;

  return query
    select v_receipt, v_number, v_year, v_payment,
           (select member_dues.status from member_dues where member_dues.id = p_due_id), v_token;
end;
`;

await sql(`
create or replace function record_payment(
  p_facility_code text, p_member_code text, p_amount numeric, p_method text,
  p_due_id uuid default null, p_shift_id uuid default null, p_issued_by uuid default null,
  p_issued_label text default null, p_purpose text default null
) returns table(receipt_id uuid, receipt_number integer, receipt_year integer, payment_id uuid, due_status text, share_token text)
language plpgsql as $fn$${body}$fn$;
`);

const rows = await sql(`
  select p.oid::regprocedure::text as signature
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.proname = 'record_payment'
`);
console.log(JSON.stringify({ ok: true, record_payment: rows }, null, 2));
process.exit(0);
