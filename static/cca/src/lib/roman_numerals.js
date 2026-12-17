const NUMERALS = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

/**
 * @param {number} n a positive integer, small enough for the graveyard of a battle
 * @returns {string} n in Roman numerals, e.g. 7 is "VII"
 */
export function romanNumeral(n) {
    let result = "";
    for (const [value, numeral] of NUMERALS) {
        while (n >= value) {
            result += numeral;
            n -= value;
        }
    }
    return result;
}
