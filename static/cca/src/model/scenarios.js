import { hexOf } from "../lib/hexlib.js";
import { FIRST_STRIKE_CARD } from "./cards.js";
import { Deck, THE_DECK } from "./deck.js";
import GameStatus from "./game_status.js";
import { Side } from "./side.js";
import * as units from "./units.js";
import { Leader } from "./leaders.js";

export class Scenario {
    /**
     * @type {Side}
     */
    firstSide;
    /**
     * @type {Side}
     */
    sideNorth;
    /**
     * @type {Side}
     */
    sideSouth;
    /**
     * @type {number}
     */
    pointsToWin;
    /**
     * @type {number}
     */
    commandNorth;
    /**
     * @type {number}
     */
    commandSouth;

    /**
     * @param side
     * @returns {Side}
     */
    opposingSide(side) {
        return side === this.sideNorth ? this.sideSouth : this.sideNorth;
    }

    /**
     * @param {Game} game
     * @returns {GameStatus}
     */
    gameStatus(game) {
        for (const side of [this.sideNorth, this.sideSouth]) {
            if (game.bannersLostBy(this.opposingSide(side)) >= this.pointsToWin) {
                return GameStatus.victoryOf(side);
            }
        }
        return GameStatus.ONGOING;
    }

    /**
     * @param {Board|Game} board
     */
    placeUnitsOn(board) {
        throw new Error("Subclass must implement");
    }
}

export class NullScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 3;
    commandNorth = 1;
    commandSouth = 1;

    placeUnitsOn(board) {
    }

    /** Without First Strike, so that a random hand never interrupts a close combat in a test */
    makeDeck() {
        return new Deck(THE_DECK.talon().filter(card => card !== FIRST_STRIKE_CARD));
    }

    gameStatus(board) {
        return GameStatus.ONGOING;
    }
}

export class MeleeScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 3;
    commandNorth = 4;
    commandSouth = 3;

    placeUnitsOn(board) {
        // 1522
        board.placeUnit(hexOf(0, 5), new units.HeavyInfantry(Side.ROMAN));
        board.placeUnit(hexOf(1, 5), new units.HeavyInfantry(Side.ROMAN));
        board.placeUnit(hexOf(2, 5), new units.HeavyInfantry(Side.ROMAN));
        board.placeUnit(hexOf(3, 5), new units.HeavyInfantry(Side.ROMAN));

        // 6422
        // board.placeUnit(hexOf(1, 4), new units.HeavyInfantry(Side.ROMAN));
        // board.placeUnit(hexOf(2, 4), new units.HeavyInfantry(Side.ROMAN));
        // board.placeUnit(hexOf(3, 4), new units.HeavyInfantry(Side.ROMAN));
        // board.placeUnit(hexOf(4, 4), new units.HeavyInfantry(Side.ROMAN));

        board.placeUnit(hexOf(2, 3), new units.HeavyInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(3, 3), new units.HeavyInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(4, 3), new units.HeavyInfantry(Side.CARTHAGINIAN));
    }
}

export class OneToOneMeleeScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 1;
    commandNorth = 3;
    commandSouth = 3;

    placeUnitsOn(board) {
        board.placeUnit(hexOf(2, 2), new units.HeavyInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(1, 4), new units.LightBowsInfantry(Side.ROMAN));
    }
}

export class TwoOnTwoMeleeScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 2;
    commandNorth = 4;
    commandSouth = 3;

    placeUnitsOn(board) {
        board.placeUnit(hexOf(-1, 6), new units.HeavyInfantry(Side.ROMAN));
        board.placeUnit(hexOf(0, 6), new units.HeavyInfantry(Side.ROMAN));

        board.placeUnit(hexOf(0, 4), new units.HeavyInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(1, 4), new units.HeavyInfantry(Side.CARTHAGINIAN));
    }
}

export class HeavyVersusLightScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 2;
    commandNorth = 4;
    commandSouth = 3;

    placeUnitsOn(board) {
        board.placeUnit(hexOf(-1, 6), new units.HeavyInfantry(Side.ROMAN));
        board.placeUnit(hexOf(0, 6), new units.HeavyInfantry(Side.ROMAN));

        board.placeUnit(hexOf(0, 5), new units.LightInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(1, 5), new units.LightInfantry(Side.CARTHAGINIAN));
    }
}

export class AkragasScenario extends Scenario {
    firstSide = Side.SYRACUSAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.SYRACUSAN;
    pointsToWin = 5;
    commandNorth = 5;
    commandSouth = 6;

    placeUnitsOn(board) {
        board.placeUnit(hexOf(1, 1), new units.MediumInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(2, 1), new units.AuxiliaInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(3, 1), new units.HeavyInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(4, 1), new units.MediumInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(6, 1), new units.AuxiliaInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(7, 1), new units.AuxiliaInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(8, 1), new units.AuxiliaInfantry(Side.CARTHAGINIAN));

        board.placeUnit(hexOf(1, 2), new units.HeavyChariot(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(3, 2), new units.LightBowsInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(7, 2), new units.LightInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(9, 2), new units.HeavyChariot(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(10, 1), new units.LightCavalry(Side.CARTHAGINIAN));

        board.placeUnit(hexOf(-2, 7), new units.LightCavalry(Side.SYRACUSAN));
        board.placeUnit(hexOf(-1, 7), new units.AuxiliaInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(0, 7), new units.HeavyInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(2, 7), new units.HeavyInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(3, 7), new units.HeavyInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(4, 7), new units.HeavyInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(5, 7), new units.AuxiliaInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(6, 7), new units.AuxiliaInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(7, 7), new units.MediumCavalry(Side.SYRACUSAN));

        board.placeUnit(hexOf(0, 6), new units.LightBowsInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(3, 6), new units.LightBowsInfantry(Side.SYRACUSAN));
        board.placeUnit(hexOf(7, 6), new units.LightInfantry(Side.SYRACUSAN));

        board.placeLeader(hexOf(3, 1), new Leader(Side.CARTHAGINIAN));
        board.placeLeader(hexOf(7, 1), new Leader(Side.CARTHAGINIAN));
        board.placeLeader(hexOf(4, 7), new Leader(Side.SYRACUSAN));
        board.placeLeader(hexOf(7, 7), new Leader(Side.SYRACUSAN));
    }
}

/**
 * Bagradas, 253 BC (First Punic War), scenario 3 of the base game: Xanthippus' Carthaginians,
 * with 3 elephants, against Regulus' legions.  No special rules.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/first-punic-war-264-241-bc/003-bagradas-253-bc.html
 */
export class BagradasScenario extends Scenario {
    firstSide = Side.CARTHAGINIAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 7;
    commandNorth = 6;
    commandSouth = 4;

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(2, 0), new units.MediumCavalry(C));
        board.placeUnit(hexOf(4, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(6, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(7, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(8, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(10, 0), new units.MediumCavalry(C));
        board.placeUnit(hexOf(1, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(3, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(4, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(5, 1), new units.Elephant(C));
        board.placeUnit(hexOf(6, 1), new units.Elephant(C));
        board.placeUnit(hexOf(7, 1), new units.Elephant(C));
        board.placeUnit(hexOf(9, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(10, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(3, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(7, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(8, 2), new units.LightInfantry(C));
        board.placeLeader(hexOf(2, 0), new Leader(C)); // Hasdrubal
        board.placeLeader(hexOf(4, 0), new Leader(C)); // Xanthippus
        board.placeLeader(hexOf(10, 0), new Leader(C)); // Hamilcar

        board.placeUnit(hexOf(0, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(2, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(4, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(6, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(-2, 7), new units.LightCavalry(R));
        board.placeUnit(hexOf(-1, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(0, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(1, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(2, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(3, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(4, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(5, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(6, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(7, 7), new units.LightCavalry(R));
        board.placeUnit(hexOf(-2, 8), new units.MediumCavalry(R));
        board.placeUnit(hexOf(0, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(3, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(6, 8), new units.MediumCavalry(R));
        board.placeLeader(hexOf(1, 7), new Leader(R));
        board.placeLeader(hexOf(4, 7), new Leader(R)); // Regulus
    }
}

/**
 * The hex that takes the place of the given one when the board is turned around (180°):
 * north becomes south and west becomes east, and the map is mapped onto itself.
 * @param {Hex} hex
 * @returns {Hex}
 */
export function flipHex(hex) {
    return hexOf(8 - hex.q, 8 - hex.r);
}

/**
 * A scenario seen from the other side of the table: the board is turned around, so that the
 * side that was North plays from the South.  The human always plays South, so this is how the
 * human plays the scenario's other side.
 */
export class FlippedScenario extends Scenario {
    /** @type {Scenario} */
    original;

    /**
     * @param {Scenario} original
     */
    constructor(original) {
        super();
        this.original = original;
        this.title = original.title;
        this.description = original.description;
        this.firstSide = original.firstSide;
        this.sideNorth = original.sideSouth;
        this.sideSouth = original.sideNorth;
        this.pointsToWin = original.pointsToWin;
        this.commandNorth = original.commandSouth;
        this.commandSouth = original.commandNorth;
        if (original.hands) {
            this.hands = { north: original.hands.south, south: original.hands.north };
        }
        this.talon = original.talon;
        this.dice = original.dice;
        if (original.makeDeck) {
            this.makeDeck = () => original.makeDeck();
        }
    }

    gameStatus(game) {
        return this.original.gameStatus(game);
    }

    /**
     * @param {Board|Game} board
     */
    placeUnitsOn(board) {
        this.original.placeUnitsOn({
            placeUnit: (hex, unit) => board.placeUnit(flipHex(hex), unit),
            placeLeader: (hex, leader) => board.placeLeader(flipHex(hex), leader),
        });
    }
}
