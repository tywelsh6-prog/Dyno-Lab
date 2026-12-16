import { dataView, bytesToHex, checkedSlotBase, slotBase, SLOT_BASE, SLOT_COUNT, CAR_KEY_REL, CAR_TYPE_HASH_REL, SLOT_LOCK_REL, SLOT_BOUGHT_REL, SLOT_RECORD_END_REL, PERF_OFF, VISUAL_OFF, VISUAL_COUNT } from './layout.js';
import { PERF_COUNT } from './perf.js';
import { TRAFFIC_CARS } from '../data/traffic-cars.js';
export function isSlotUsed(data, slot) {
    return isCarBought(data, slot);
}
export function getCarKey(data, slot) {
    const start = slotBase(slot) + CAR_KEY_REL;
    return bytesToHex(data.subarray(start, start + 4));
}
export function getCarTypeHash(data, slot) {
    return dataView(data).getUint32(slotBase(slot) + CAR_TYPE_HASH_REL, true);
}
export function setSlotTrafficCar(data, slot, hash) {
    const base = checkedSlotBase(data, slot);
    if (!TRAFFIC_CARS.some((car)=>car.hash === hash)) throw new RangeError('Unknown traffic vehicle.');
    if (slotState(data, slot) !== 'filled' || !isSlotUsed(data, slot)) {
        throw new RangeError('Traffic experiments require an unlocked, filled car slot.');
    }
    const out = data.slice();
    dataView(out).setUint32(base + CAR_TYPE_HASH_REL, hash, true);
    return out;
}
export function isSlotLocked(data, slot) {
    return data[slotBase(slot) + SLOT_LOCK_REL] !== 0;
}
export function isCarBought(data, slot) {
    return data[slotBase(slot) + SLOT_BOUGHT_REL] !== 0;
}
export function slotState(data, slot) {
    if (isSlotLocked(data, slot)) return 'locked';
    return isCarBought(data, slot) ? 'filled' : 'open';
}
export function setSlotCar(data, slot, donor) {
    const base = checkedSlotBase(data, slot);
    for (const block of donor.blocks){
        const rel = block.off - SLOT_BASE;
        if (rel < 0 || rel + block.bytes.length > SLOT_RECORD_END_REL) {
            throw new RangeError('Donor block does not fit inside a car slot.');
        }
    }
    const out = data.slice();
    out.fill(0, base + VISUAL_OFF, base + VISUAL_OFF + VISUAL_COUNT * 4);
    for (const block of donor.blocks){
        out.set(block.bytes, base + block.off - SLOT_BASE);
    }
    for (const [first, end] of [
        [
            64,
            68
        ],
        [
            77,
            93
        ],
        [
            97,
            153
        ],
        [
            154,
            159
        ]
    ]){
        out.fill(0, base + VISUAL_OFF + first * 4, base + VISUAL_OFF + end * 4);
    }
    out.fill(0, base + PERF_OFF, base + PERF_OFF + PERF_COUNT);
    out[base + SLOT_LOCK_REL] = 0;
    out[base + SLOT_BOUGHT_REL] = 1;
    return out;
}
export function setSlotLocked(data, slot, locked) {
    const out = data.slice();
    out[checkedSlotBase(data, slot) + SLOT_LOCK_REL] = locked ? 1 : 0;
    return out;
}
export function swapSlots(data, slotA, slotB) {
    const a = checkedSlotBase(data, slotA);
    const b = checkedSlotBase(data, slotB);
    if (slotA === slotB) return data.slice();
    const out = data.slice();
    const blockA = data.slice(a, a + SLOT_RECORD_END_REL);
    out.set(data.subarray(b, b + SLOT_RECORD_END_REL), a);
    out.set(blockA, b);
    return out;
}
