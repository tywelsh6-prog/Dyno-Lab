import { checkSave } from './save-file.js';
import { EXTENDED_SAVE_SIZE, EXTRA_SLOT_RECORD_BASE, PROFILE_SIZE, SLOT_COUNT, MAX_SLOT_COUNT, SLOT_STRIDE, dataView } from './layout.js';
export const GARAGE_FILE = 'GARAGE.DAT';
export const GARAGE_MAGIC = [
    0x4e,
    0x32,
    0x47,
    0x41
];
export const GARAGE_HEADER_SIZE = 32;
export const GARAGE_SIZE = GARAGE_HEADER_SIZE + (MAX_SLOT_COUNT - SLOT_COUNT) * SLOT_STRIDE;
export const PROFILE_PAYLOAD_OFF = 36;
export const PROFILE_CARS_PART_SIZE = 39230;
export function garageFingerprint(career) {
    if (career.length < PROFILE_PAYLOAD_OFF + PROFILE_CARS_PART_SIZE) throw new RangeError('Career save is too small for a GARAGE.DAT fingerprint.');
    let hash = 0xcbf29ce484222325n;
    for(let i = PROFILE_PAYLOAD_OFF; i < PROFILE_PAYLOAD_OFF + PROFILE_CARS_PART_SIZE; i++){
        hash ^= BigInt(career[i]);
        hash = hash * 0x100000001b3n & 0xffffffffffffffffn;
    }
    return hash;
}
export function storedGarageFingerprint(garage) {
    const v = dataView(garage);
    return BigInt(v.getUint32(8, true)) | BigInt(v.getUint32(12, true)) << 32n;
}
function setGarageFingerprint(garage, career) {
    const fp = garageFingerprint(career);
    const v = dataView(garage);
    v.setUint32(8, Number(fp & 0xffffffffn), true);
    v.setUint32(12, Number(fp >> 32n), true);
}
export function checkGarage(garage, career) {
    if (career.length !== PROFILE_SIZE) return {
        state: 'invalid',
        note: `Career saves with GARAGE.DAT must be ${PROFILE_SIZE} bytes.`
    };
    if (garage.length !== GARAGE_SIZE || GARAGE_MAGIC.some((byte, i)=>garage[i] !== byte) || dataView(garage).getUint32(4, true) !== 2) {
        return {
            state: 'invalid',
            note: 'GARAGE.DAT is not an nfsu2-web version 2 garage; slots 6-25 were left unchanged.'
        };
    }
    if (storedGarageFingerprint(garage) !== garageFingerprint(career)) {
        return {
            state: 'stale',
            note: 'GARAGE.DAT belongs to another version of this profile; nfsu2-web would not load slots 6-25, so they were left unchanged.'
        };
    }
    return {
        state: 'loaded',
        note: 'nfsu2-web GARAGE.DAT loaded: slots 6-25 are available.'
    };
}
export function mergeGarage(career, garage) {
    const check = checkGarage(garage, career);
    if (check.state !== 'loaded') throw new RangeError(check.note);
    const out = new Uint8Array(EXTENDED_SAVE_SIZE);
    out.set(career);
    out.set(garage.subarray(GARAGE_HEADER_SIZE), EXTRA_SLOT_RECORD_BASE);
    return out;
}
export function buildGarage(original, working, career) {
    if (working.length !== EXTENDED_SAVE_SIZE) throw new RangeError('The working save has no GARAGE.DAT slots.');
    const out = original.slice();
    out.set(working.subarray(EXTRA_SLOT_RECORD_BASE, EXTENDED_SAVE_SIZE), GARAGE_HEADER_SIZE);
    setGarageFingerprint(out, career);
    return out;
}
export function findBackupProfiles(entries) {
    const profiles = [];
    entries.forEach((entry, careerEntry)=>{
        const parts = entry.name.split('/');
        if (parts.length < 2) return;
        const name = parts[parts.length - 1];
        const dir = parts[parts.length - 2];
        if (!name || name !== dir || !checkSave(entry.data).ok) return;
        const folder = parts.slice(0, -1).join('/');
        const garageName = `${folder}/${GARAGE_FILE}`.toLowerCase();
        const garageEntry = entries.findIndex((other)=>other.name.toLowerCase() === garageName);
        if (garageEntry < 0) {
            profiles.push({
                name,
                folder,
                careerEntry,
                garageEntry,
                garageState: 'missing',
                note: 'No GARAGE.DAT: only career slots 1-5 are stored for this profile.'
            });
            return;
        }
        const check = checkGarage(entries[garageEntry].data, entry.data);
        profiles.push({
            name,
            folder,
            careerEntry,
            garageEntry,
            garageState: check.state,
            note: check.note
        });
    });
    return profiles;
}
