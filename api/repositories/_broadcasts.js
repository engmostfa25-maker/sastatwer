// Broadcasts: one message, one row per member per channel.
//
// The channel is an adapter, not a branch inside the send loop. Today only
// in_app is implemented; WhatsApp and SMS get added as another adapter without
// touching the broadcast, the audience selection or the delivery log. That is
// the point of the split: the log says what was delivered and through which
// channel, so turning on WhatsApp later does not rewrite history.
import { sql } from '../db.js';

// --- channel adapters -------------------------------------------------------
// send() gets one delivery row and returns {ok, error}. It must not touch the
// broadcast itself, so a slow or failing channel cannot corrupt the record.
const channels = {
  in_app: {
    label: 'داخل التطبيق',
    async send(delivery) {
      // Nothing to push: the member's app reads its own deliveries from the
      // database, so "sent" here means the row is visible in their inbox.
      return { ok: true };
    }
  }
  // whatsapp: { label: 'واتساب', async send(d) { ... } },
  // sms:      { label: 'رسالة نصية', async send(d) { ... } }
};

export function listChannels() {
  return Object.entries(channels).map(([key, c]) => ({ key, label: c.label, ready: true }));
}

function audienceWhere(audience) {
  switch (audience) {
    case 'active': return `and m.status = 'active'`;
    case 'expiring': return `and m.end_date between local_today() and local_today() + 7`;
    case 'expired': return `and m.end_date < local_today()`;
    case 'overdue': return `and exists (select 1 from member_dues d where d.member_id = m.id and d.amount > d.amount_paid)`;
    default: return '';
  }
}

export async function createBroadcast({ facilityCode, title, body, audience = 'all', channel = 'in_app', sentBy = null, deviceId = null }) {
  const adapter = channels[channel];
  if (!adapter) throw new Error('قناة الإرسال غير مدعومة');
  const cleanTitle = String(title || '').trim().slice(0, 120);
  const cleanBody = String(body || '').trim().slice(0, 2000);
  if (!cleanTitle) throw new Error('عنوان الرسالة مطلوب');
  if (!cleanBody) throw new Error('نص الرسالة مطلوب');

  const rows = await sql(
    `insert into broadcasts (facility_id, title, body, audience, channel, status, sent_by, device_id)
     values ((select id from facilities where code = $1), $2, $3, $4, $5, 'sending', $6, $7)
     returning id`,
    [facilityCode, cleanTitle, cleanBody, audience, channel, sentBy, deviceId]
  );
  const broadcastId = rows[0].id;

  // One delivery row per member in the audience. The unique key means a retried
  // send cannot create a second row for the same member and channel.
  await sql(
    `insert into broadcast_deliveries (broadcast_id, member_id, channel)
     select $1, m.id, $2
     from members m join facilities f on f.id = m.facility_id
     where f.code = $3 ` + audienceWhere(audience) + `
     on conflict (broadcast_id, member_id, channel) do nothing`,
    [broadcastId, channel, facilityCode]
  );

  const pending = await sql(
    `select d.id, d.member_id, d.channel, m.name as member_name
     from broadcast_deliveries d left join members m on m.id = d.member_id
     where d.broadcast_id = $1 and d.status = 'pending'`,
    [broadcastId]
  );

  let sent = 0;
  let failed = 0;
  for (const d of pending) {
    try {
      const result = await adapter.send(d);
      await sql(
        `update broadcast_deliveries set status = $2, sent_at = case when $2 = 'sent' then now() else sent_at end, error = $3
         where id = $1`,
        [d.id, result.ok ? 'sent' : 'failed', result.ok ? null : (result.error || 'فشل الإرسال')]
      );
      if (result.ok) sent += 1; else failed += 1;
    } catch (err) {
      await sql(`update broadcast_deliveries set status = 'failed', error = $2 where id = $1`, [d.id, String(err.message || err).slice(0, 300)]);
      failed += 1;
    }
  }

  await sql(
    `update broadcasts set status = $2, sent_at = now(), updated_at = now() where id = $1`,
    [broadcastId, failed === 0 ? 'sent' : (sent > 0 ? 'partial' : 'failed')]
  );

  return getBroadcast({ facilityCode, broadcastId });
}

export async function listBroadcasts({ facilityCode }) {
  const rows = await sql(
    `select b.*,
            (select count(*) from broadcast_deliveries d where d.broadcast_id = b.id) as recipients,
            (select count(*) from broadcast_deliveries d where d.broadcast_id = b.id and d.status = 'sent') as delivered,
            (select count(*) from broadcast_deliveries d where d.broadcast_id = b.id and d.status = 'failed') as failed
     from broadcasts b join facilities f on f.id = b.facility_id
     where f.code = $1 order by b.created_at desc limit 100`,
    [facilityCode]
  );
  return rows.map((b) => ({
    id: b.id, title: b.title, body: b.body, audience: b.audience, channel: b.channel,
    channelLabel: (channels[b.channel] || {}).label || b.channel,
    status: b.status, sentAt: b.sent_at, createdAt: b.created_at,
    recipients: Number(b.recipients || 0),
    delivered: Number(b.delivered || 0),
    failed: Number(b.failed || 0)
  }));
}

export async function getBroadcast({ facilityCode, broadcastId }) {
  const rows = await sql(
    `select b.*,
            (select count(*) from broadcast_deliveries d where d.broadcast_id = b.id) as recipients,
            (select count(*) from broadcast_deliveries d where d.broadcast_id = b.id and d.status = 'sent') as delivered,
            (select count(*) from broadcast_deliveries d where d.broadcast_id = b.id and d.status = 'failed') as failed
     from broadcasts b join facilities f on f.id = b.facility_id
     where f.code = $1 and b.id = $2::uuid`,
    [facilityCode, broadcastId]
  );
  if (!rows.length) return null;
  const b = rows[0];
  return {
    id: b.id, title: b.title, body: b.body, audience: b.audience, channel: b.channel,
    channelLabel: (channels[b.channel] || {}).label || b.channel,
    status: b.status, sentAt: b.sent_at, createdAt: b.created_at,
    recipients: Number(b.recipients || 0),
    delivered: Number(b.delivered || 0),
    failed: Number(b.failed || 0)
  };
}

// The member's own inbox: what was addressed to them and actually delivered.
export async function memberInbox({ memberCode }) {
  const rows = await sql(
    `select b.title, b.body, b.channel, d.sent_at
     from broadcast_deliveries d
     join broadcasts b on b.id = d.broadcast_id
     join members m on m.id = d.member_id
     -- A member session carries whichever identifier the login used, so the
     -- inbox matches on the code, the username or the row id.
     where (m.code = $1 or m.username = $1 or m.id::text = $1) and d.status = 'sent'
     order by d.sent_at desc nulls last limit 50`,
    [memberCode]
  );
  // A renewal reminder is written straight into the member's own log, so his
  // inbox reads both: the gym's broadcasts and the reminder about his own
  // membership, which no one had to send by hand.
  const reminders = await sql(
    `select r.body, r.created_at, r.status
       from retention_messages r
       join members m on m.id = r.member_id
      where (m.code = $1 or m.username = $1 or m.id::text = $1)
        and r.kind = 'renewal'
      order by r.created_at desc limit 50`,
    [memberCode]);

  const all = [
    ...rows.map((r) => ({ title: r.title, body: r.body, channel: r.channel, sentAt: r.sent_at })),
    ...reminders.map((r) => ({ title: 'تجديد الاشتراك', body: r.body, channel: 'in_app', sentAt: r.created_at }))
  ];
  all.sort((a, b) => new Date(b.sentAt || 0) - new Date(a.sentAt || 0));
  return all;
}

// ---------------------------------------------------------------------------
// Member <-> gym chat, for the supervision screen
// ---------------------------------------------------------------------------
// The audit screen asked for a conversation list that did not exist and read
// messages from an array in memory, so a restart erased every thread. A thread
// belongs to one member of one facility.
export async function listChatThreads(facilityCode, { memberCode = null, trainerId = null } = {}) {
  const rows = await sql(
    `select t.id, t.subject, t.created_at, t.updated_at, t.trainer_id, m.code as member_code, m.name as member_name,
            (select count(*) from chat_messages c where c.thread_id = t.id) as messages_count,
            (select count(*) from chat_messages c where c.thread_id = t.id and c.sender_role = 'gym') as gym_count,
            (select max(c.created_at) from chat_messages c where c.thread_id = t.id) as last_at
       from chat_threads t
       join facilities f on f.id = t.facility_id
       left join members m on m.id = t.member_id
      where f.code = $1
        and ($2::text is null or m.code = $2)
        and ($3::uuid is null or t.trainer_id = $3)
      order by coalesce((select max(c.created_at) from chat_messages c where c.thread_id = t.id), t.created_at) desc
      limit 200`,
    [String(facilityCode || ''), memberCode, trainerId]
  );
  return rows.map((r) => ({
    id: r.id,
    subject: r.subject || '',
    memberCode: r.member_code || null,
    trainerId: r.trainer_id || null,
    memberName: r.member_name || 'عضو محذوف',
    messagesCount: Number(r.messages_count || 0),
    gymNoticesCount: Number(r.gym_count || 0),
    lastMessageAt: r.last_at || r.created_at
  }));
}

export async function listChatMessages(facilityCode, threadId) {
  const rows = await sql(
    `select c.id, c.sender_role, c.sender_name, c.body, c.created_at
       from chat_messages c
       join chat_threads t on t.id = c.thread_id
       join facilities f on f.id = c.facility_id
      where f.code = $1 and t.id = $2
      order by c.created_at asc
      limit 500`,
    [String(facilityCode || ''), String(threadId || '')]
  );
  return rows.map((r) => ({
    id: r.id,
    senderRole: r.sender_role,
    senderName: r.sender_name || '',
    text: r.body,
    at: r.created_at,
    createdAt: r.created_at
  }));
}

export async function chatThreadOwner(facilityCode, threadId) {
  const rows = await sql(
    `select t.id, t.trainer_id, m.code as member_code
       from chat_threads t
       join facilities f on f.id = t.facility_id
       left join members m on m.id = t.member_id
      where f.code = $1 and t.id = $2
      limit 1`,
    [String(facilityCode || ''), String(threadId || '')]
  );
  return rows[0] ? { id: rows[0].id, trainerId: rows[0].trainer_id || null, memberCode: rows[0].member_code || null } : null;
}

export async function addChatMessage({ facilityCode, threadId, memberCode, trainerId, senderRole, senderName, text }) {
  const fac = await sql('select id from facilities where code = $1', [String(facilityCode || '')]);
  if (!fac.length) throw new Error('الفرع غير موجود');
  if (!String(text || '').trim()) throw new Error('الرسالة فاضية');
  let thread = null;
  if (threadId) {
    const t = await sql('select id, trainer_id from chat_threads where id = $1 and facility_id = $2', [String(threadId), fac[0].id]);
    if (!t.length) throw new Error('المحادثة مش موجودة');
    thread = t[0].id;
    // The first trainer named on a thread becomes its owner, so a coach's
    // conversations can be told apart from every other coach's.
    if (trainerId && !t[0].trainer_id) {
      await sql('update chat_threads set trainer_id = $2 where id = $1', [thread, String(trainerId)]);
    }
  } else {
    const mem = await sql('select id, name from members where code = $1 and facility_id = $2',
      [String(memberCode || ''), fac[0].id]);
    if (!mem.length) throw new Error('العضو مش موجود في صالتك');
    const existing = await sql('select id from chat_threads where facility_id = $1 and member_id = $2',
      [fac[0].id, mem[0].id]);
    thread = existing.length
      ? existing[0].id
      : (await sql('insert into chat_threads (facility_id, member_id, subject, trainer_id) values ($1,$2,$3,$4) returning id',
          [fac[0].id, mem[0].id, mem[0].name, trainerId ? String(trainerId) : null]))[0].id;
    if (existing.length && trainerId) {
      await sql('update chat_threads set trainer_id = coalesce(trainer_id, $2) where id = $1', [thread, String(trainerId)]);
    }
  }
  const rows = await sql(
    `insert into chat_messages (thread_id, facility_id, sender_role, sender_name, body)
     values ($1,$2,$3,$4,$5) returning id, created_at`,
    [thread, fac[0].id, senderRole === 'gym' ? 'gym' : 'member', String(senderName || '').slice(0, 80) || null,
     String(text).slice(0, 2000)]
  );
  await sql('update chat_threads set updated_at = now() where id = $1', [thread]);
  return { threadId: thread, messageId: rows[0].id, at: rows[0].created_at };
}

// ---------------------------------------------------------------------------
// Renewal reminders: the engine, the log, and the member's own inbox
// ---------------------------------------------------------------------------
// There is no WhatsApp or SMS gateway wired yet, so the honest split is:
// the server decides who is close to running out and writes the exact message
// once per member per day, the member reads it in the app, and the desk sends
// the same words on WhatsApp with one tap. When a gateway is connected it takes
// over the send and the log already has the rows to update.

function renewalBody({ name, plan, endDate, daysLeft, facilityName }) {
  const planText = plan ? ` (${plan})` : '';
  const n = Number(daysLeft);
  const unit = n >= 3 && n <= 10 ? 'أيام' : 'يوم';
  return `أهلاً ${name}، اشتراكك في ${facilityName}${planText} بينتهي ${endDate}، باقي ${n} ${unit}. جدد من استقبال الصالة أو من التطبيق قبل ما توقف عن التمرين.`;
}

function waLink(phone, body) {
  const clean = String(phone || '').replace(/[^0-9]/g, '').replace(/^0+/, '');
  if (!clean) return null;
  return `https://wa.me/2${clean}?text=${encodeURIComponent(body)}`;
}

export async function expiringMembers(facilityCode, days = 7) {
  const rows = await sql(
    `select m.code, m.name, m.phone, m.plan, m.status,
            to_char(m.end_date, 'YYYY-MM-DD') as end_date,
            (m.end_date::date - local_today()) as days_left
       from members m
       join facilities f on f.id = m.facility_id
      where f.code = $1
        and m.status = 'active'
        and m.end_date is not null
        and m.end_date::date >= local_today()
        and m.end_date::date <= local_today() + $2::int
      order by m.end_date asc, m.name asc`,
    [facilityCode, days]);
  return rows;
}

export async function queueRenewalReminders(facilityCode, days = 7) {
  const fac = (await sql('select id, name from facilities where code = $1 limit 1', [facilityCode]))[0];
  if (!fac) return { facility: facilityCode, queued: [], skipped: 0 };

  const members = await expiringMembers(facilityCode, days);
  const queued = [];
  let skipped = 0;

  for (const m of members) {
    // One reminder per member per day: running the job twice must not double
    // the member's phone with the same sentence.
    const already = (await sql(
      `select 1 from retention_messages
        where member_code = $1 and kind = 'renewal'
          and created_at::date = local_today() limit 1`, [m.code])).length;
    if (already) { skipped += 1; continue; }

    const body = renewalBody({ name: m.name, plan: m.plan, endDate: m.end_date, daysLeft: m.days_left, facilityName: fac.name });
    const row = (await sql(
      `insert into retention_messages
         (facility_id, member_id, member_code, member_name, phone, kind, body, status, scheduled_for, sender_mode, consent)
       values ($1, (select id from members where code = $2), $2, $3, $4, 'renewal', $5, 'queued', now(), 'manual_whatsapp', true)
       returning id`,
      [fac.id, m.code, m.name, m.phone || null, body]))[0];
    queued.push({ id: row.id, code: m.code, name: m.name, phone: m.phone, endDate: m.end_date, daysLeft: m.days_left, body, waLink: waLink(m.phone, body) });
  }
  return { facility: facilityCode, queued, skipped };
}

export async function listRenewalReminders(facilityCode) {
  return await sql(
    `select r.id, r.member_code as code, r.member_name as name, r.phone, r.body, r.status,
            to_char(r.created_at, 'YYYY-MM-DD') as created_on
       from retention_messages r
       join facilities f on f.id = r.facility_id
      where f.code = $1 and r.kind = 'renewal'
      order by r.created_at desc limit 100`,
    [facilityCode]);
}
