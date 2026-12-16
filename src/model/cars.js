import { bytesToHex, dataView, CAR_TYPE_HASH_REL } from './layout.js';
export const SLOT_BLOCK_OFFSETS = [
    0x5870,
    0x5950,
    0x5b20
];
export const KEY_BLOCK_OFF = 0x5b20;
function hexToBytes(hex) {
    return Uint8Array.from(hex.trim().split(/\s+/), (h)=>parseInt(h, 16));
}
export function parseCarDatabase(raw) {
    return Object.entries(raw).map(([name, blocks], id)=>{
        const slotBlocks = blocks.filter((b)=>SLOT_BLOCK_OFFSETS.includes(b.off)).map((b)=>({
                off: b.off,
                bytes: hexToBytes(b.hex)
            }));
        if (slotBlocks.length !== SLOT_BLOCK_OFFSETS.length) {
            throw new Error(`Donor "${name}" is missing slot blocks.`);
        }
        const keyBlock = slotBlocks.find((b)=>b.off === KEY_BLOCK_OFF);
        const carBlock = slotBlocks.find((b)=>b.off === SLOT_BLOCK_OFFSETS[0]);
        if (carBlock.bytes.length < CAR_TYPE_HASH_REL + 4) {
            throw new Error(`Donor "${name}" is missing its car type hash.`);
        }
        return {
            id,
            name: name.trim(),
            key: bytesToHex(keyBlock.bytes.subarray(keyBlock.bytes.length - 4)),
            hash: dataView(carBlock.bytes).getUint32(CAR_TYPE_HASH_REL, true),
            blocks: slotBlocks
        };
    });
}
export function buildCarIndex(donors) {
    const index = new Map();
    for (const donor of donors){
        if (donor.hash === 0 || index.has(donor.hash)) continue;
        index.set(donor.hash, donor);
    }
    return index;
}
export function identifyCar(index, hash) {
    return index.get(hash) ?? null;
}
