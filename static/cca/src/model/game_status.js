import { Side } from "./side.js";

/*
    The status of a game: ongoing, or the victory of a side.  There is one victory status for
    every side, made on demand by victoryOf; the constants below are only for readability.
*/
export default class GameStatus {
    static #victories = new Map();

    /**
     * @param {Side} side
     * @returns {GameStatus} the victory of side; always the same object for the same side
     */
    static victoryOf(side) {
        if (!GameStatus.#victories.has(side)) {
            GameStatus.#victories.set(side, new GameStatus(`${side.name} victory`, side));
        }
        return GameStatus.#victories.get(side);
    }

    static ONGOING = new GameStatus("ongoing");
    static ROMAN_WIN = GameStatus.victoryOf(Side.ROMAN);
    static SYRACUSAN_WIN = GameStatus.victoryOf(Side.SYRACUSAN);
    static CARTHAGINIAN_WIN = GameStatus.victoryOf(Side.CARTHAGINIAN);

    constructor(name, side) {
        this.name = name;
        this.side = side;
    }

    toString() {
        return this.name;
    }
}
