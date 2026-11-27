// Seeded random number generator (Mulberry32)
export function seededRandom(seed) {
    let t = seed >>> 0;
    return function() {
        t += 0x6D2B79F5;
        let tt = t;
        tt = (tt ^ (tt >>> 15)) * (tt | 1);
        tt ^= (tt + (tt ^ (tt >>> 7)) * (tt | 61));
        return ((tt ^ (tt >>> 14)) >>> 0) / 4294967296;
    };
}