export const MAGIC = [
    0x32,
    0x30,
    0x43,
    0x4d
];
export const HEADER_SIZE = 0x1c;
export const MONEY_OFF = 0xa16a;
export const MAX_MONEY = 0x7fffffff;
export const NAME_OFF = 0xd225;
export const NAME_FIELD_SIZE = 32;
export const NAME_MAX_BYTES = 31;
export const SLOT_BASE = 0x5870;
export const SLOT_STRIDE = 0x7f2;
export const SLOT_COUNT = 5;
export const SLOT_RECORD_REL = -8;
export const SLOT_RECORD_END_REL = SLOT_STRIDE + SLOT_RECORD_REL;
export const PROFILE_SIZE = 54966;
export const EXTRA_SLOT_RECORD_BASE = PROFILE_SIZE;
export const MAX_SLOT_COUNT = 25;
export const EXTENDED_SAVE_SIZE = EXTRA_SLOT_RECORD_BASE + (MAX_SLOT_COUNT - SLOT_COUNT) * SLOT_STRIDE;
export const SLOT_USED_OFF = 0x27c;
export const CAR_KEY_REL = 0x2bc;
export const CAR_TYPE_HASH_REL = 0x14;
export const SLOT_LOCK_REL = 0x428;
export const SLOT_BOUGHT_REL = 0x429;
export const CURRENT_STAGE_OFF = 0xa175;
export const PERF_OFF = 0x310;
export const VISUAL_OFF = 0x18;
export const VISUAL_COUNT = 170;
export const UNIQUE_PERF_OFF = 0x2e8;
export const PERF_PURCHASE_OFF = 0x586;
export function dataView(data) {
    return new DataView(data.buffer, data.byteOffset, data.byteLength);
}
export function slotBase(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_SLOT_COUNT) {
        throw new RangeError(`Slot must be 0 to ${MAX_SLOT_COUNT - 1}.`);
    }
    if (slot < SLOT_COUNT) return SLOT_BASE + slot * SLOT_STRIDE;
    return EXTRA_SLOT_RECORD_BASE + (slot - SLOT_COUNT) * SLOT_STRIDE - SLOT_RECORD_REL;
}
export function slotCount(data) {
    return data.length === EXTENDED_SAVE_SIZE ? MAX_SLOT_COUNT : SLOT_COUNT;
}
export function checkedSlotBase(data, slot) {
    const count = slotCount(data);
    if (!Number.isInteger(slot) || slot < 0 || slot >= count) {
        throw new RangeError(`Slot must be 0 to ${count - 1}.`);
    }
    return slotBase(slot);
}
export function bytesToHex(bytes) {
    return Array.from(bytes, (b)=>b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
