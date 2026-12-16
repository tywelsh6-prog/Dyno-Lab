import { UNLOCK_CATEGORY_OFFSETS, UNLOCK_OFFSETS } from '../data/unlock-table.js';
import { slotBase } from './layout.js';
export const UNLOCK_COUNT = UNLOCK_OFFSETS.length;
const ON = 0xff;
const OFF = 0x00;
function countOffsets(data, slot, offsets) {
    const base = slotBase(slot);
    let count = 0;
    for (const rel of offsets){
        if (data[base + rel] === ON) count++;
    }
    return count;
}
function writeOffsets(data, slot, offsets, on) {
    const base = slotBase(slot);
    const out = data.slice();
    const value = on ? ON : OFF;
    for (const rel of offsets){
        out[base + rel] = value;
    }
    return out;
}
export function countUnlocked(data, slot) {
    return countOffsets(data, slot, UNLOCK_OFFSETS);
}
export function setUnlocks(data, slot, on) {
    return writeOffsets(data, slot, UNLOCK_OFFSETS, on);
}
export function countUnlockedCategory(data, slot, category) {
    return countOffsets(data, slot, UNLOCK_CATEGORY_OFFSETS[category]);
}
export function setUnlockCategory(data, slot, category, on) {
    return writeOffsets(data, slot, UNLOCK_CATEGORY_OFFSETS[category], on);
}
