// Point of sale. A sale is one row in orders plus one row per line in
// order_items, and the stock it took is decremented in the same transaction so
// two cashiers cannot sell the last unit twice.
import { sql, isoDate, withTransaction } from '../db.js';

const mapProduct = (r) => ({
  id: r.code,
  code: r.code,
  name: r.name || '',
  brand: r.brand || '',
  category: r.category || '',
  description: r.description || '',
  image: r.image_url || '',
  price: Number(r.price || 0),
  origPrice: Number(r.orig_price || 0),
  discount: Number(r.discount || 0),
  badge: r.badge || '',
  stock: Number(r.stock || 0),
  active: r.active !== false,
  facilityId: r.facility_code || null
});

const mapOrder = (r, items) => ({
  id: r.code,
  orderId: r.code,
  source: r.delivery_type && r.delivery_type !== 'pickup' ? 'Online - Delivery' : 'POS',
  orderStatus: r.status === 'delivered' ? 'تم التسليم' : (r.status === 'cancelled' ? 'ملغي' : 'قيد التجهيز'),
  timestamp: isoDate(r.placed_at),
  customerName: r.customer_name || '',
  customerPhone: r.customer_phone || '',
  memberId: r.member_code || null,
  paymentMethod: r.payment_method || '',
  deliveryType: r.delivery_type || '',
  status: r.status || 'paid',
  total: Number(r.total_amount || 0),
  facilityId: r.facility_code || null,
  placedAt: isoDate(r.placed_at),
  items: items || []
});

// A product belongs to one facility, or to the platform catalog when its
// facility is null. A gym sees its own rows plus the catalog.
export async function listProducts(facilityCode) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(
    `select p.*, f.code as facility_code
     from products p left join facilities f on f.id = p.facility_id
     where ($1::text is null or f.code = $1 or p.facility_id is null)
     order by p.created_at asc`,
    [scoped ? facilityCode : null]
  );
  return rows.map(mapProduct);
}

async function facilityIdFor(code) {
  if (!code || code === 'ALL') return null;
  const rows = await sql('select id from facilities where code = $1 limit 1', [code]);
  return rows.length ? rows[0].id : null;
}

export async function addProduct(facilityCode, data = {}) {
  const name = String(data.name || '').trim();
  if (!name) throw new Error('اسم المنتج مطلوب');
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لإضافة منتج');
  const existing = await sql('select code from products');
  const max = existing
    .map((r) => String(r.code || '').match(/^PRD-(\d+)$/))
    .filter(Boolean)
    .map((m) => parseInt(m[1], 10))
    .reduce((a, b) => Math.max(a, b), 0);
  const code = data.id || `PRD-${String(max + 1).padStart(3, '0')}`;
  const rows = await sql(
    `insert into products (code, facility_id, name, brand, category, description, image_url, price, orig_price, discount, badge, stock, active)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
    [
      code, facilityId, name, data.brand || null, data.category || null, data.description || null,
      data.image || null, Number(data.price || 0), Number(data.origPrice || 0), Number(data.discount || 0),
      data.badge || null, Number(data.stock || 0), data.active !== false
    ]
  );
  const fac = await sql('select code from facilities where id = $1', [facilityId]);
  return mapProduct({ ...rows[0], facility_code: fac[0] && fac[0].code });
}

export async function updateProduct(code, data = {}) {
  const rows = await sql(
    `update products set
       name = coalesce($2, name),
       brand = coalesce($3, brand),
       category = coalesce($4, category),
       price = coalesce($5, price),
       stock = coalesce($6, stock),
       active = coalesce($7, active)
     where code = $1 returning *`,
    [
      String(code), data.name || null, data.brand || null, data.category || null,
      data.price === undefined ? null : Number(data.price),
      data.stock === undefined ? null : Number(data.stock),
      data.active === undefined ? null : Boolean(data.active)
    ]
  );
  if (!rows.length) return null;
  const fac = await sql('select code from facilities where id = $1', [rows[0].facility_id]);
  return mapProduct({ ...rows[0], facility_code: fac[0] && fac[0].code });
}

export async function productFacility(code) {
  const rows = await sql('select p.facility_id, f.code as facility_code from products p left join facilities f on f.id = p.facility_id where p.code = $1', [String(code)]);
  return rows.length ? (rows[0].facility_code || null) : undefined;
}

// Sell. Each line carries a product code and a quantity; the price comes from
// the product row, never from the client, so a tampered cart cannot change it.
export async function createSale({ facilityCode, memberCode = null, items = [], paymentMethod = 'cash', customerName = '', customerPhone = '' } = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لإتمام البيع');
  const lines = (items || []).filter((l) => l && (l.id || l.code) && Number(l.qty || l.quantity) > 0);
  if (!lines.length) throw new Error('السلة فاضية');

  return withTransaction(async (conn) => {
    let memberId = null;
    if (memberCode) {
      const m = await conn.query('select id from members where code = $1 and facility_id = $2', [String(memberCode), facilityId]);
      if (!m.rows.length) throw new Error('العضو غير موجود في هذه الصالة');
      memberId = m.rows[0].id;
    }

    const prepared = [];
    let total = 0;
    for (const line of lines) {
      const code = String(line.id || line.code);
      const qty = Math.floor(Number(line.qty || line.quantity));
      // Lock the product row itself; FOR UPDATE cannot span an outer join.
      const p = await conn.query('select * from products where code = $1 for update', [code]);
      if (!p.rows.length) throw new Error(`المنتج ${code} غير موجود`);
      const prod = p.rows[0];
      const pf = await conn.query('select code from facilities where id = $1', [prod.facility_id]);
      prod.facility_code = pf.rows.length ? pf.rows[0].code : null;
      if (prod.facility_code && prod.facility_code !== facilityCode) {
        throw new Error(`المنتج ${prod.name} تابع لصالة أخرى`);
      }
      if (prod.active === false) throw new Error(`المنتج ${prod.name} موقوف`);
      if (Number(prod.stock) < qty) throw new Error(`المخزون لا يكفي في ${prod.name}: المتاح ${prod.stock}`);
      const unit = Number(prod.price || 0);
      total += unit * qty;
      prepared.push({ id: prod.id, code: prod.code, name: prod.name, unit, qty, lineTotal: unit * qty });
    }

    // Per facility, per year, allocated by the database: two tills selling at the
    // same second get two different numbers, and last year's numbers do not
    // continue into this year.
    const numRow = await conn.query(
      `select next_doc_number($1, 'order', extract(year from local_today())::int) as n, extract(year from local_today())::int as y`,
      [facilityId]
    );
    const orderCode = `ORD-${numRow.rows[0].y}-${String(numRow.rows[0].n).padStart(5, '0')}`;
    const order = await conn.query(
      `insert into orders (code, facility_id, member_id, customer_name, customer_phone, payment_method, delivery_type, status, total_amount)
       values ($1,$2,$3,$4,$5,$6,'pickup','delivered',$7) returning *`,
      [orderCode, facilityId, memberId, customerName || null, customerPhone || null, paymentMethod, total]
    );

    for (const l of prepared) {
      await conn.query(
        `insert into order_items (order_id, product_id, name_snapshot, unit_price, qty, line_total)
         values ($1,$2,$3,$4,$5,$6)`,
        [order.rows[0].id, l.id, l.name, l.unit, l.qty, l.lineTotal]
      );
      await conn.query('update products set stock = stock - $2 where id = $1', [l.id, l.qty]);
    }

    const fac = await conn.query('select code from facilities where id = $1', [facilityId]);
    return mapOrder({ ...order.rows[0], facility_code: fac.rows[0] && fac.rows[0].code }, prepared.map((l) => ({
      id: l.code, name: l.name, unitPrice: l.unit, qty: l.qty, lineTotal: l.lineTotal
    })));
  });
}

export async function listOrders(facilityCode) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(
    `select o.*, f.code as facility_code, m.code as member_code
     from orders o
     left join facilities f on f.id = o.facility_id
     left join members m on m.id = o.member_id
     where ($1::text is null or f.code = $1)
     order by o.placed_at desc`,
    [scoped ? facilityCode : null]
  );
  if (!rows.length) return [];
  const items = await sql(
    `select oi.*, o.code as order_code from order_items oi join orders o on o.id = oi.order_id
     where o.id = any($1::uuid[])`,
    [rows.map((r) => r.id)]
  );
  return rows.map((r) => mapOrder(r, items
    .filter((i) => i.order_id === r.id)
    .map((i) => ({ name: i.name_snapshot, unitPrice: Number(i.unit_price), qty: i.qty, lineTotal: Number(i.line_total) }))));
}

// The POS screen lets the cashier move an order along (delivered / cancelled).
// Money on the order never changes here. An online order takes its stock out of
// the shelf when it is marked delivered, once, inside the same transaction.
export async function setOrderStatus({ facilityCode, orderCode, status }) {
  const known = { 'تم التسليم': 'delivered', 'ملغي': 'cancelled', 'قيد التجهيز': 'pending', 'قيد التحضير': 'preparing' };
  const mapped = known[status] || status;
  if (!['pending', 'preparing', 'delivered', 'cancelled'].includes(mapped)) throw new Error('حالة غير معروفة');

  return withTransaction(async (conn) => {
    const row = await conn.query(
      `select o.id, o.code, o.status, o.delivery_type, o.total_amount, o.payment_method, o.facility_id, f.code as facility_code
       from orders o join facilities f on f.id = o.facility_id
       where f.code = $1 and o.code = $2 for update of o`,
      [facilityCode, orderCode]
    );
    if (!row.rows.length) throw new Error('الطلب غير موجود في هذه الصالة');
    const order = row.rows[0];

    if (mapped === 'delivered' && order.delivery_type !== 'pickup' && order.status !== 'delivered') {
      const lines = await conn.query(
        `select oi.product_id, oi.name_snapshot, oi.qty from order_items oi where oi.order_id = $1`,
        [order.id]
      );
      for (const line of lines.rows) {
        if (!line.product_id) continue;
        const prod = await conn.query('select name, stock from products where id = $1 for update', [line.product_id]);
        if (!prod.rows.length) continue;
        if (Number(prod.rows[0].stock) < Number(line.qty)) {
          throw new Error(`المخزون لا يكفي في ${prod.rows[0].name}: المتاح ${prod.rows[0].stock}`);
        }
        await conn.query('update products set stock = stock - $2 where id = $1', [line.product_id, Number(line.qty)]);
      }
    }

    const updated = await conn.query('update orders set status = $2 where id = $1 returning code, status, total_amount, payment_method', [order.id, mapped]);
    return {
      orderId: updated.rows[0].code,
      orderStatus: updated.rows[0].status,
      total: Number(updated.rows[0].total_amount || 0),
      paymentMethod: updated.rows[0].payment_method
    };
  });
}

// An order placed from the member app. Prices come from the product rows, not
// from the phone, so the cashier collects what the shelf says. Stock is checked
// here and taken when the order is marked delivered.
export async function createMemberOrder({ facilityCode, memberCode = null, data = {} } = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لتسجيل الطلب');
  const lines = (Array.isArray(data.items) ? data.items : []).filter((l) => l && (l.id || l.code) && Number(l.qty || l.quantity) > 0);
  if (!lines.length) throw new Error('السلة فاضية');

  const address = data.address && typeof data.address === 'object'
    ? [data.address.area, data.address.street, data.address.building, data.address.notes].filter(Boolean).join(' - ')
    : String(data.address || '').trim();
  const deliveryType = data.deliveryType === 'delivery' ? 'delivery' : 'pickup';

  return withTransaction(async (conn) => {
    let memberId = null;
    if (memberCode) {
      const m = await conn.query('select id from members where facility_id = $1 and (code = $2 or username = $2 or phone = $2) limit 1', [facilityId, String(memberCode)]);
      if (m.rows.length) memberId = m.rows[0].id;
    }

    const prepared = [];
    let total = 0;
    for (const line of lines) {
      const code = String(line.id || line.code);
      const qty = Math.floor(Number(line.qty || line.quantity));
      const p = await conn.query('select * from products where code = $1 for update', [code]);
      if (!p.rows.length) throw new Error(`المنتج ${code} غير موجود`);
      const prod = p.rows[0];
      const pf = await conn.query('select code from facilities where id = $1', [prod.facility_id]);
      prod.facility_code = pf.rows.length ? pf.rows[0].code : null;
      if (prod.facility_code && prod.facility_code !== facilityCode) throw new Error(`المنتج ${prod.name} تابع لصالة أخرى`);
      if (prod.active === false) throw new Error(`المنتج ${prod.name} موقوف`);
      if (Number(prod.stock) < qty) throw new Error(`المخزون لا يكفي في ${prod.name}: المتاح ${prod.stock}`);
      const unit = Number(prod.price || 0);
      total += unit * qty;
      prepared.push({ id: prod.id, code: prod.code, name: prod.name, unit, qty, lineTotal: unit * qty });
    }

    const numRow = await conn.query(
      `select next_doc_number($1, 'order', extract(year from local_today())::int) as n, extract(year from local_today())::int as y`,
      [facilityId]
    );
    const orderCode = `ORD-${numRow.rows[0].y}-${String(numRow.rows[0].n).padStart(5, '0')}`;
    const order = await conn.query(
      `insert into orders (code, facility_id, member_id, customer_name, customer_phone, payment_method, delivery_type, status, total_amount, address, notes)
       values ($1,$2,$3,$4,$5,$6,$7,'pending',$8,$9,$10) returning *`,
      [orderCode, facilityId, memberId, data.customerName || data.memberName || null, data.phone || data.customerPhone || null,
       data.paymentMethod || 'الدفع عند الاستلام', deliveryType, total, address || null, data.notes || null]
    );

    for (const l of prepared) {
      await conn.query(
        `insert into order_items (order_id, product_id, name_snapshot, unit_price, qty, line_total)
         values ($1,$2,$3,$4,$5,$6)`,
        [order.rows[0].id, l.id, l.name, l.unit, l.qty, l.lineTotal]
      );
    }

    const fac = await conn.query('select code from facilities where id = $1', [facilityId]);
    return mapOrder({ ...order.rows[0], facility_code: fac.rows[0] && fac.rows[0].code }, prepared.map((l) => ({
      id: l.code, name: l.name, unitPrice: l.unit, qty: l.qty, lineTotal: l.lineTotal
    })));
  });
}
