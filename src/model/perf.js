import { PERF_PARTS, UNIQUE_PERF_PARTS } from '../data/perf-parts.js';
import { dataView, slotBase, PERF_OFF, PERF_PURCHASE_OFF, UNIQUE_PERF_OFF } from './layout.js';
export const PERF_COUNT = PERF_PARTS.length;
export const UNIQUE_PERF_COUNT = UNIQUE_PERF_PARTS.length;
function validatePartIndex(index) {
    if (!Number.isInteger(index) || index < 0 || index >= PERF_COUNT) {
        throw new RangeError(`Part index must be 0 to ${PERF_COUNT - 1}.`);
    }
}
export function perfOffset(slot, index) {
    validatePartIndex(index);
    return slotBase(slot) + PERF_OFF + index;
}
export function perfPurchaseOffset(slot, index) {
    validatePartIndex(index);
    return slotBase(slot) + PERF_PURCHASE_OFF + (index >> 3);
}
export function getPerfPurchased(data, slot, index) {
    return (dataView(data).getUint8(perfPurchaseOffset(slot, index)) & 1 << (index & 7)) !== 0;
}
export function uniquePerfOffset(slot, index) {
    if (!Number.isInteger(index) || index < 0 || index >= UNIQUE_PERF_COUNT) {
        throw new RangeError(`Unique index must be 0 to ${UNIQUE_PERF_COUNT - 1}.`);
    }
    return slotBase(slot) + UNIQUE_PERF_OFF + index * 4;
}
export function getUniquePerfValue(data, slot, index) {
    return dataView(data).getUint32(uniquePerfOffset(slot, index), true);
}
export function setUniquePerfFlag(data, slot, index, on) {
    const out = data.slice();
    dataView(out).setUint32(uniquePerfOffset(slot, index), on ? 1 : 0, true);
    return out;
}
export function getPerfFlag(data, slot, index) {
    return data[perfOffset(slot, index)] !== 0;
}
export function setPerfFlag(data, slot, index, on) {
    const out = data.slice();
    out[perfOffset(slot, index)] = on ? 1 : 0;
    return out;
}
export function setPerfFlags(data, slot, indices, on) {
    const out = data.slice();
    for (const index of indices){
        out[perfOffset(slot, index)] = on ? 1 : 0;
    }
    return out;
}
