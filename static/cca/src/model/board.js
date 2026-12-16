import { Hex, hexOf } from '../lib/hexlib.js';
import { mapToString } from "../lib/to_string.js";

/** @type {Set<Hex>} */
const MAP = new Set();

/** @type {Map<Hex, ReadonlyArray<Hex>>} */
const ON_MAP_NEIGHBORS = new Map();

/** @type {Set<Hex>} */
export const MAP_WEST = new Set();
/** @type {Set<Hex>} */
export const MAP_EAST = new Set();
/**
 * @type {Set<Hex>}
 * Initialized with the hexes that are common to CENTER and either LEFT or RIGHT
 * that are not found by the algorithm that follows.
 */
export const MAP_CENTER = new Set([
    hexOf(4, 0),
    hexOf(8, 0),
    hexOf(3, 2),
    hexOf(7, 2),
    hexOf(2, 4),
    hexOf(6, 4),
    hexOf(1, 6),
    hexOf(5, 6),
    hexOf(0, 8),
    hexOf(4, 8),
]);

function isWest(r, q) {
    return  r == 0 && q <= 4 ||
            r == 1 && q <= 3 ||
            r == 2 && q <= 3 ||
            r == 3 && q <= 2 ||
            r == 4 && q <= 2 ||
            r == 5 && q <= 1 ||
            r == 6 && q <= 1 ||
            r == 7 && q <= 0 ||
            r == 8 && q <= 0;
}

function isEast(r, q) {
    return  r == 0 && q >= 8 ||
        r == 1 && q >= 8 ||
        r == 2 && q >= 7 ||
        r == 3 && q >= 7 ||
        r == 4 && q >= 6 ||
        r == 5 && q >= 6 ||
        r == 6 && q >= 5 ||
        r == 7 && q >= 5 ||
        r == 8 && q >= 4;
}

function makeMap() {
    function even(n) {
        return n % 2 === 0;
    }

    for (let r = 0; r <= 8; r++) {
        let col_start = -Math.trunc(r / 2);
        let num_cols = even(r) ? 13 : 12;
        for (let q = col_start; q < col_start + num_cols; q++) {
            let hex = hexOf(q, r);
            MAP.add(hex);
            if (isWest(r, q)) {
                MAP_WEST.add(hex);
            } else if (isEast(r, q)) {
                MAP_EAST.add(hex);
            } else {
                MAP_CENTER.add(hex);
            }
        }
    }
}
if (MAP.size === 0) makeMap();

function getByValue(map, searchValue) {
    for (let [key, value] of map.entries()) {
        if (value === searchValue)
            return key;
    }
}

export class Board {
    #units = new Map();
    /** The leader layer: at most one leader per hex, possibly in the same hex as a unit */
    #leaders = new Map();

    placeUnit(hex, unit) {
        if (this.unitIsPresent(unit)) {
            throw new Error(`Unit added twice`);
        }
        if (this.#units.has(hex)) {
            throw new Error(`Unit already exists at ${hex}`);
        }
        if (!MAP.has(hex)) {
            throw new Error(`Hex ${hex} outside of map`);
        }
        this.#units.set(hex, unit);
    }

    moveUnit(to, from) {
        if (!this.#units.has(from)) {
            throw new Error(`No unit at ${from}`);
        }
        if (to === from) {
            // retreat to same hex
            return;
        }
        if (this.#units.has(to)) {
            throw new Error(`Unit already exists at ${to}`);
        }
        this.#units.set(to, this.#units.get(from));
        this.#units.delete(from);
    }

    removeUnit(hex) {
        if (!this.#units.has(hex)) {
            throw new Error(`No unit at ${hex}`);
        }
        this.#units.delete(hex);
    }

    subtractOffMap(hexes) {
        return hexes.filter(hex => MAP.has(hex));
    }

    subtractOccupiedHexes(hexes) {
        return hexes.filter(hex => !this.#units.has(hex));
    }

    subtractEnemyOccupiedHexes(hexes, mySide) {
        return hexes.filter(hex => {
            const otherUnit = this.#units.get(hex);
            return !otherUnit || otherUnit.side === mySide;
        });
    }

    foreachUnit(f) {
        this.#units.forEach(f);
    }

    foreachHex(f) {
        MAP.forEach(f);
    }

    /**
     * @param {Hex} hex
     * @returns {Unit|undefined}
     */
    unitAt(hex) {
        return this.#units.get(hex);
    }

    /**
     * @param {Unit} unit
     * @returns {Hex|undefined}
     */
    hexOfUnit(unit) {
        return getByValue(this.#units, unit);
    }

    unitIsPresent(unit) {
        return Array.from(this.#units.values()).includes(unit);
    }

    play(move) {
        move.execute(this);
    }

    unitsOfSide(side) {
        return Array.from(this.#units.values()).filter(unit => unit.side === side);
    }

    /** @returns {ReadonlyArray<Hex>} the neighbors that are on the map; the map never changes */
    neighbors(hex) {
        let result = ON_MAP_NEIGHBORS.get(hex);
        if (result === undefined) {
            result = Object.freeze(this.subtractOffMap(hex.neighbors()));
            ON_MAP_NEIGHBORS.set(hex, result);
        }
        return result;
    }

    // ---- leaders ----

    placeLeader(hex, leader) {
        if (this.hexOfLeader(leader) !== undefined) {
            throw new Error(`Leader added twice`);
        }
        if (this.#leaders.has(hex)) {
            throw new Error(`Leader already exists at ${hex}`);
        }
        if (!MAP.has(hex)) {
            throw new Error(`Hex ${hex} outside of map`);
        }
        this.#leaders.set(hex, leader);
    }

    moveLeader(to, from) {
        if (!this.#leaders.has(from)) {
            throw new Error(`No leader at ${from}`);
        }
        if (to === from) {
            return;
        }
        if (this.#leaders.has(to)) {
            throw new Error(`Leader already exists at ${to}`);
        }
        this.#leaders.set(to, this.#leaders.get(from));
        this.#leaders.delete(from);
    }

    removeLeader(hex) {
        if (!this.#leaders.has(hex)) {
            throw new Error(`No leader at ${hex}`);
        }
        this.#leaders.delete(hex);
    }

    /**
     * @param {Hex} hex
     * @returns {Leader|undefined}
     */
    leaderAt(hex) {
        return this.#leaders.get(hex);
    }

    /**
     * @param {Leader} leader
     * @returns {Hex|undefined}
     */
    hexOfLeader(leader) {
        return getByValue(this.#leaders, leader);
    }

    foreachLeader(f) {
        this.#leaders.forEach(f);
    }

    get hasLeaders() {
        return this.#leaders.size > 0;
    }

    clone() {
        let board = new Board();
        this.foreachUnit((unit, hex) => {
            board.placeUnit(hex, unit);
        });
        this.foreachLeader((leader, hex) => {
            board.placeLeader(hex, leader);
        });
        return board;
    }

    toString() {
        if (this.#leaders.size === 0) {
            return mapToString(this.#units);
        }
        return mapToString(this.#units) + " leaders: " + mapToString(this.#leaders);
    }
}

