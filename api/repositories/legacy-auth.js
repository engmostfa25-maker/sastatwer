// Read-only lookups in the legacy JSON store, used only by the lazy hash
// migration. Nothing here writes: no password upgrade, no persistState, no
// blob write. After cutover the JSON store is a reference for passwords we have
// not hashed yet and nothing else.

import { ensureStateLoaded, getMembers, getFacilities, getTrainers, verifyPassword } from '../_store.js';

const norm = (v) => String(v || '').toLowerCase().trim();

export async function legacyVerifyMember(identifier, password) {
  await ensureStateLoaded();
  const id = norm(identifier);
  const member = getMembers().find((m) =>
    (m.username && norm(m.username) === id) ||
    (m.phone && String(m.phone).trim() === id) ||
    (m.id && norm(m.id) === id)
  );
  if (!member || !member.password) return { ok: false };
  const check = await verifyPassword(String(password || '').trim(), member.password);
  return { ok: check.ok, record: member };
}

export async function legacyVerifyTrainer(identifier, password) {
  await ensureStateLoaded();
  const id = norm(identifier);
  const trainer = getTrainers().find((t) =>
    (t.username && norm(t.username) === id) ||
    (t.phone && String(t.phone).trim() === id) ||
    (t.id && norm(t.id) === id) ||
    (t.name && norm(t.name) === id)
  );
  if (!trainer || !trainer.password) return { ok: false };
  const check = await verifyPassword(String(password || '').trim(), trainer.password);
  return { ok: check.ok, record: trainer };
}

export async function legacyVerifyFacilityAdmin(identifier, password) {
  await ensureStateLoaded();
  const id = norm(identifier);
  const facility = getFacilities().find((f) =>
    (f.adminUser && norm(f.adminUser) === id) ||
    (f.phone && String(f.phone).trim() === id) ||
    (f.id && norm(f.id) === id)
  );
  if (!facility || !facility.adminPass) return { ok: false };
  const check = await verifyPassword(String(password || '').trim(), facility.adminPass);
  return { ok: check.ok, record: facility };
}
