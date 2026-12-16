import { nfsu2Crc } from './checksum.js';
import { MAGIC, HEADER_SIZE, MONEY_OFF, MAX_MONEY, NAME_OFF, NAME_FIELD_SIZE, NAME_MAX_BYTES, dataView } from './layout.js';
const HDR_LEN_A = 0x08;
const HDR_LEN_B = 0x0c;
const HDR_CRC_A = 0x10;
const HDR_CRC_B = 0x14;
const HDR_CRC_H = 0x18;
function blockRanges(data) {
    const v = dataView(data);
    const lenA = v.getUint32(HDR_LEN_A, true);
    const lenB = v.getUint32(HDR_LEN_B, true);
    const a = {
        start: HEADER_SIZE,
        end: HEADER_SIZE + lenA
    };
    const b = {
        start: a.end,
        end: a.end + lenB
    };
    return {
        a,
        b
    };
}
export function checkSave(data) {
    if (data.length < HEADER_SIZE) return {
        ok: false,
        error: 'File is too small to be a save.'
    };
    if (MAGIC.some((byte, i)=>data[i] !== byte)) return {
        ok: false,
        error: 'Not a 20CM NFSU2 career save.'
    };
    if (dataView(data).getUint16(0x04, true) !== (data.length & 0xffff)) {
        return {
            ok: false,
            error: 'Header size does not match the file length.'
        };
    }
    const { b } = blockRanges(data);
    if (b.end !== data.length) return {
        ok: false,
        error: 'Block lengths do not match the file length.'
    };
    return {
        ok: true
    };
}
export function verifyChecksums(data) {
    const v = dataView(data);
    const { a, b } = blockRanges(data);
    return {
        blockA: nfsu2Crc(data, a.start, a.end) === v.getUint32(HDR_CRC_A, true),
        blockB: nfsu2Crc(data, b.start, b.end) === v.getUint32(HDR_CRC_B, true),
        header: nfsu2Crc(data, 0, HEADER_SIZE - 4) === v.getUint32(HDR_CRC_H, true)
    };
}
export function recalculateChecksums(data) {
    const out = data.slice();
    const v = dataView(out);
    const { a, b } = blockRanges(out);
    v.setUint32(HDR_CRC_A, nfsu2Crc(out, a.start, a.end), true);
    v.setUint32(HDR_CRC_B, nfsu2Crc(out, b.start, b.end), true);
    v.setUint32(HDR_CRC_H, nfsu2Crc(out, 0, HEADER_SIZE - 4), true);
    return out;
}
export function getMoney(data) {
    return dataView(data).getInt32(MONEY_OFF, true);
}
export function setMoney(data, value) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n > MAX_MONEY) {
        throw new RangeError(`Money must be a whole number from 0 to ${MAX_MONEY}.`);
    }
    const out = data.slice();
    dataView(out).setInt32(MONEY_OFF, n, true);
    return out;
}
export function getName(data) {
    let s = '';
    for(let i = 0; i < NAME_FIELD_SIZE; i++){
        const c = data[NAME_OFF + i];
        if (c === 0) break;
        s += String.fromCharCode(c);
    }
    return s;
}
export function validateName(name) {
    if (typeof name !== 'string' || name.length === 0) return 'Name cannot be empty.';
    for (const ch of name){
        if (ch.charCodeAt(0) > 0xff) return 'Name may only use Latin-1 characters.';
    }
    if (name.length > NAME_MAX_BYTES) return `Name must be at most ${NAME_MAX_BYTES} characters.`;
    return null;
}
export function setName(data, name) {
    const error = validateName(name);
    if (error) throw new RangeError(error);
    const out = data.slice();
    for(let i = 0; i < NAME_FIELD_SIZE; i++){
        out[NAME_OFF + i] = i < name.length ? name.charCodeAt(i) : 0;
    }
    return out;
}
