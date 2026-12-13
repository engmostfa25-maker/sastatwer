// One import surface for the routes.
//
// Every name the routes use comes from here. By default each one is the JSON
// store, exactly as before. A slice moves to Postgres by name through
// STORE_BACKEND, e.g. STORE_BACKEND="members,facilities,trainers" (or "all").
// The switch is a redeploy with a different env value, nothing else, and
// removing the value puts everything back on JSON.
//
// The superadmin account stays in the JSON store on purpose: it is not a
// facility admin, so it has no Postgres row, and his own login is the one thing
// that must not move in this step.

export * from './_store.js';

import * as json from './_store.js';
import * as membersPg from './repositories/members.js';
import * as facilitiesPg from './repositories/facilities.js';
import * as trainersPg from './repositories/trainers.js';
import { backendEnabled } from './db.js';

function route(entity, pg, name) {
  return (...args) => (backendEnabled(entity) ? pg[name](...args) : json[name](...args));
}

// members
export const getMembers = route('members', membersPg, 'getMembers');
export const getMemberById = route('members', membersPg, 'getMemberById');
export const getMemberByUsername = route('members', membersPg, 'getMemberByUsername');
export const verifyMemberCredentials = route('members', membersPg, 'verifyMemberCredentials');
export const addMember = route('members', membersPg, 'addMember');
export const updateMember = route('members', membersPg, 'updateMember');
export const deleteMember = route('members', membersPg, 'deleteMember');

// Dues only exist in Postgres: the JSON store has no ledger, so a deployment
// without the members backend simply opens no due.
export async function createMembershipDue(memberCode, options) {
  if (!backendEnabled('members')) return null;
  return membersPg.createMembershipDue(memberCode, options);
}

export async function openDueForMember(memberCode) {
  if (!backendEnabled('members')) return null;
  return membersPg.openDueForMember(memberCode);
}
export const setMemberPasswordResetFlag = route('members', membersPg, 'setMemberPasswordResetFlag');
export const addMemberInbody = route('members', membersPg, 'addMemberInbody');
// The session epoch has to come from the same backend the member rows come from,
// otherwise a token is issued under one epoch and checked against another.
export const memberSessionEpoch = route('members', membersPg, 'memberSessionEpoch');
export const findMemberForSession = route('members', membersPg, 'findMemberForSession');

// facilities
export const getFacilities = route('facilities', facilitiesPg, 'getFacilities');
// The public directory follows the facilities slice, so it can never disagree
// with the admin list about which facilities exist.
export const getNearbyGyms = route('facilities', facilitiesPg, 'getNearbyGyms');
export const addFacility = route('facilities', facilitiesPg, 'addFacility');
export const toggleFacilityStatus = route('facilities', facilitiesPg, 'toggleFacilityStatus');
export const deleteFacility = route('facilities', facilitiesPg, 'deleteFacility');
export const updateFacility = route('facilities', facilitiesPg, 'updateFacility');
export const findFacilityByAdmin = route('facilities', facilitiesPg, 'findFacilityByAdmin');
export const rotateFacilityPassword = route('facilities', facilitiesPg, 'rotateFacilityPassword');

// trainers
export const getTrainers = route('trainers', trainersPg, 'getTrainers');
export const addTrainer = route('trainers', trainersPg, 'addTrainer');
export const updateTrainer = route('trainers', trainersPg, 'updateTrainer');
export const deleteTrainer = route('trainers', trainersPg, 'deleteTrainer');
export const verifyTrainerCredentials = route('trainers', trainersPg, 'verifyTrainerCredentials');

// Sign-up writes to the same place the facility list reads from, otherwise a
// gym that registers after the switch would never appear in the directory.
// Member sign-up still goes to the JSON store, because members stay on JSON.
export async function registerAccount(payload) {
  const body = payload || {};
  if (!backendEnabled('facilities')) return json.registerAccount(body);
  if (body.role !== 'admin' && body.role !== 'gym') return json.registerAccount(body);

  const cleanPhone = String(body.phone || '').trim();
  const cleanName = String(body.name || '').trim();
  const cleanUser = String(body.username || cleanPhone || `user_${Date.now().toString().slice(-4)}`).toLowerCase().trim();
  const cleanPass = String(body.password || '123456').trim();
  const created = await facilitiesPg.addFacility({
    name: body.facilityName || `${cleanName} Gym`,
    managerName: cleanName,
    phone: cleanPhone,
    adminUser: cleanUser,
    adminPass: cleanPass,
    city: body.city || 'القاهرة'
  });
  return {
    success: true,
    role: 'admin',
    facilityId: created.id,
    facilityName: created.name,
    name: created.managerName,
    user: {
      username: cleanUser,
      name: cleanName,
      role: 'admin',
      facilityId: created.id,
      facilityName: created.name
    },
    redirect: '/gym.html'
  };
}

// Converting a lead also creates a facility, so it follows the same rule as
// sign-up: the row lands where the facility list reads from.
export async function convertLead(leadId) {
  if (!backendEnabled('facilities')) return json.convertLead(leadId);
  const lead = (json.getLeads() || []).find((l) => l.id === leadId);
  if (!lead) return null;
  // One lead converts once. A second click used to create another facility and
  // throw away its credentials; refuse it and point at the reset button.
  if (String(lead.status || '').includes('مفعل')) {
    return { alreadyConverted: true, leadId: lead.id, status: lead.status };
  }

  // Arabic-only facility names sanitise to an empty string, which used to hand
  // out a login like "_361". Fall back to the phone's last digits, and generate
  // a real password instead of FP + six digits.
  const namePart = String(lead.facilityName || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  const phonePart = String(lead.phone || '').replace(/[^0-9]/g, '').slice(-4);
  const adminUser = (namePart || ('gym' + (phonePart || String(Date.now()).slice(-4))))
    + '_' + Math.floor(100 + Math.random() * 900);
  const adminPass = json.generateStrongPassword();
  const newFac = await facilitiesPg.addFacility({
    name: lead.facilityName,
    city: lead.governorate || 'القاهرة',
    managerName: lead.contactName,
    phone: lead.phone,
    adminUser,
    adminPass,
    plan: lead.businessType === 'coach' ? 'باقة الكوتش المستقل (Solo)' : 'باقة الأندية المحترفة (Pro)',
    trialDays: Number(lead.trialDays) || 14
  });
  // The lead itself still lives in the JSON store.
  await json.convertLead(leadId).catch(() => null);
  return {
    facility: newFac,
    credentials: {
      username: adminUser,
      password: adminPass,
      portal: lead.businessType === 'academy' ? '/academy.html' : (lead.businessType === 'coach' ? '/coach.html' : '/gym.html')
    }
  };
}

// What this process is actually serving, for the health check and the logs.
export function backendSummary() {
  const out = {};
  for (const entity of ['members', 'facilities', 'trainers']) out[entity] = backendEnabled(entity) ? 'postgres' : 'json';
  return out;
}
