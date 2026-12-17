
/**
 * Shuffles the array in place
 * @template T
 * @param {T[]} array
 * @param {() => number} random a number in [0, 1)
 * @returns {T[]} the same array
 */
export function randomShuffleArray(array, random = Math.random) {
    for (let i = 0; i < array.length; i++) {
        const j = Math.floor(random() * (array.length - i)) + i;
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

/**
 * @template T
 * @param {T[]} array
 * @returns {T}
 */
export function randomElement(array) {
    return array[Math.floor(Math.random() * array.length)];
}

/**
 * Small seedable PRNG (mulberry32): the same seed gives the same numbers
 * @param {number} seed
 * @returns {() => number} a number in [0, 1)
 */
export function seededRandom(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** @returns {number} a seed for seededRandom */
export function newSeed() {
    return Math.floor(Math.random() * 4294967296);
}

const RANDOM_VALUES = [0.1, 0.3, 0.2, 0.7, 0.9, 0.6, 0.4, 0.8];
let nextRandom = 0;
export function fixedRandom(seed) {
    return RANDOM_VALUES[nextRandom++ % 8];
}
export function resetFixedRandom() {
    nextRandom = 0;
}
