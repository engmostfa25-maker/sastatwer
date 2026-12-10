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
export const setMemberPasswordResetFlag = route('members', membersPg, 'setMemberPasswordResetFlag');
export const addMemberInbody = route('members', membersPg, 'addMemberInbody');

// facilities
export const getFacilities = route('facilities', facilitiesPg, 'getFacilities');
export const addFacility = route('facilities', facilitiesPg, 'addFacility');
export const toggleFacilityStatus = route('facilities', facilitiesPg, 'toggleFacilityStatus');
export const deleteFacility = route('facilities', facilitiesPg, 'deleteFacility');
export const findFacilityByAdmin = route('facilities', facilitiesPg, 'findFacilityByAdmin');
export const rotateFacilityPassword = route('facilities', facilitiesPg, 'rotateFacilityPassword');

// trainers
export const getTrainers = route('trainers', trainersPg, 'getTrainers');
export const addTrainer = route('trainers', trainersPg, 'addTrainer');
export const updateTrainer = route('trainers', trainersPg, 'updateTrainer');
export const deleteTrainer = route('trainers', trainersPg, 'deleteTrainer');
export const verifyTrainerCredentials = route('trainers', trainersPg, 'verifyTrainerCredentials');

// What this process is actually serving, for the health check and the logs.
export function backendSummary() {
  const out = {};
  for (const entity of ['members', 'facilities', 'trainers']) out[entity] = backendEnabled(entity) ? 'postgres' : 'json';
  return out;
}
