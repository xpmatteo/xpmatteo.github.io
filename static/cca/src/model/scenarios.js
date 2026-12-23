import { hexOf } from "../lib/hexlib.js";
import { FIRST_STRIKE_CARD } from "./cards.js";
import { Deck, THE_DECK } from "./deck.js";
import GameStatus from "./game_status.js";
import { Side } from "./side.js";
import * as units from "./units.js";
import { Leader } from "./leaders.js";
import { FORDABLE_RIVER, HILL, RIVER } from "./terrain.js";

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
     * The hexes that are not open ground
     * @type {ReadonlyMap<Hex, Terrain>}
     */
    terrain = new Map();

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
 * Crimissos River, 341 BC (Sicilian Wars), scenario 2 of the base game: Timoleon attacks Hasdrubal's Carthaginians
 * while they are crossing the river.  Special rules: the river can be forded only at its five bends, and the Sacred
 * Band is a special unit.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/sicilian-wars-600-265-bc/002-crimissos-river-341-bc.html
 */
export class CrimissosRiverScenario extends Scenario {
    firstSide = Side.SYRACUSAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.SYRACUSAN;
    pointsToWin = 5;
    commandNorth = 5;
    commandSouth = 5;
    terrain = new Map([
        [hexOf(6, 0), RIVER],
        [hexOf(6, 1), RIVER],
        [hexOf(6, 2), FORDABLE_RIVER],
        [hexOf(7, 2), FORDABLE_RIVER],
        [hexOf(7, 3), FORDABLE_RIVER],
        [hexOf(8, 3), FORDABLE_RIVER],
        [hexOf(8, 4), RIVER],
        [hexOf(8, 5), RIVER],
        [hexOf(8, 6), RIVER],
        [hexOf(8, 7), FORDABLE_RIVER],
        [hexOf(0, 8), HILL],
        [hexOf(1, 8), HILL],
        [hexOf(2, 8), HILL],
        [hexOf(3, 8), HILL],
        [hexOf(4, 8), HILL],
    ]);

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, S = Side.SYRACUSAN;
        board.placeUnit(hexOf(9, 0), new units.MediumInfantry(C));
        board.placeUnit(hexOf(11, 0), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(12, 0), new units.MediumCavalry(C));
        board.placeUnit(hexOf(8, 1), new units.MediumInfantry(C));
        board.placeUnit(hexOf(9, 1), new units.LightInfantry(C));
        board.placeUnit(hexOf(10, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(0, 2), new units.HeavyChariot(C));
        board.placeUnit(hexOf(2, 2), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(3, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(5, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(8, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(1, 3), new units.SacredBand(C));
        board.placeUnit(hexOf(5, 3), new units.AuxiliaInfantry(C));
        board.placeLeader(hexOf(2, 2), new Leader(C)); // Hasdrubal

        board.placeUnit(hexOf(0, 6), new units.AuxiliaInfantry(S));
        board.placeUnit(hexOf(1, 6), new units.HeavyInfantry(S));
        board.placeUnit(hexOf(2, 6), new units.HeavyInfantry(S));
        board.placeUnit(hexOf(3, 6), new units.HeavyInfantry(S));
        board.placeUnit(hexOf(4, 6), new units.HeavyInfantry(S));
        board.placeUnit(hexOf(5, 6), new units.AuxiliaInfantry(S));
        board.placeUnit(hexOf(6, 6), new units.LightSlingInfantry(S));
        board.placeUnit(hexOf(7, 6), new units.LightInfantry(S));
        board.placeUnit(hexOf(-2, 7), new units.MediumCavalry(S));
        board.placeLeader(hexOf(1, 6), new Leader(S)); // Timoleon
        board.placeLeader(hexOf(4, 6), new Leader(S)); // Mamaercus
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
 * Ticinus River, 218 BC (Second Punic War), scenario 4 of the base game: Hannibal's cavalry against the light
 * troops and cavalry of Publius Scipio.  Special rule: the river cannot be forded.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/second-punic-war-218-202-bc/004-ticinus-river-218-bc.html
 */
export class TicinusRiverScenario extends Scenario {
    firstSide = Side.CARTHAGINIAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 6;
    commandNorth = 5;
    commandSouth = 4;
    terrain = new Map([
        hexOf(11, 2), hexOf(10, 3), hexOf(10, 4), hexOf(9, 5), hexOf(9, 6), hexOf(8, 7), hexOf(7, 8),
    ].map(hex => [hex, RIVER]));

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(1, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(9, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(11, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(0, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(4, 1), new units.HeavyCavalry(C));
        board.placeUnit(hexOf(5, 1), new units.HeavyCavalry(C));
        board.placeUnit(hexOf(6, 1), new units.HeavyCavalry(C));
        board.placeUnit(hexOf(7, 1), new units.HeavyCavalry(C));
        board.placeUnit(hexOf(9, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(10, 1), new units.LightCavalry(C));
        board.placeLeader(hexOf(2, 0), new Leader(C)); // Maharbal
        board.placeLeader(hexOf(11, 0), new Leader(C)); // Mago
        board.placeLeader(hexOf(5, 1), new Leader(C)); // Hasdrubal

        board.placeUnit(hexOf(0, 7), new units.LightInfantry(R));
        board.placeUnit(hexOf(1, 7), new units.LightInfantry(R));
        board.placeUnit(hexOf(2, 7), new units.LightInfantry(R));
        board.placeUnit(hexOf(3, 7), new units.LightInfantry(R));
        board.placeUnit(hexOf(4, 7), new units.LightInfantry(R));
        board.placeUnit(hexOf(5, 7), new units.LightInfantry(R));
        board.placeUnit(hexOf(-2, 8), new units.MediumCavalry(R));
        board.placeUnit(hexOf(-1, 8), new units.MediumCavalry(R));
        board.placeUnit(hexOf(1, 8), new units.MediumCavalry(R));
        board.placeUnit(hexOf(3, 8), new units.MediumCavalry(R));
        board.placeUnit(hexOf(5, 8), new units.MediumCavalry(R));
        board.placeUnit(hexOf(6, 8), new units.MediumCavalry(R));
        board.placeLeader(hexOf(3, 8), new Leader(R)); // Scipio
    }
}

/**
 * Cannae, 216 BC (Second Punic War), scenario 7 of the base game: Hannibal's double envelopment of
 * Varro's legions.  No terrain and no special rules.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/second-punic-war-218-202-bc/007-cannae-216-bc.html
 */
export class CannaeScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 7;
    commandNorth = 6;
    commandSouth = 4;

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(1, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(0, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(1, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(3, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(8, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(9, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(10, 1), new units.MediumCavalry(C));
        board.placeUnit(hexOf(11, 1), new units.HeavyCavalry(C));
        board.placeUnit(hexOf(2, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(3, 2), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(4, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(5, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(6, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(7, 2), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(8, 2), new units.LightSlingInfantry(C));
        board.placeLeader(hexOf(1, 1), new Leader(C)); // Maharbal
        board.placeLeader(hexOf(8, 1), new Leader(C)); // Hannibal
        board.placeLeader(hexOf(11, 1), new Leader(C)); // Hasdrubal

        board.placeUnit(hexOf(2, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(4, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(-2, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(-1, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(0, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(1, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(2, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(3, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(4, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(5, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(6, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(7, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(-2, 8), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(1, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(3, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(6, 8), new units.AuxiliaInfantry(R));
        board.placeLeader(hexOf(1, 7), new Leader(R)); // Paullus
        board.placeLeader(hexOf(7, 7), new Leader(R)); // Varro
        board.placeLeader(hexOf(3, 8), new Leader(R)); // Atilius
    }
}

/**
 * Dertosa (Ebro), 215 BC (Second Punic War), scenario 8 of the base game: the Scipio brothers break the
 * center of Hasdrubal's army.  No terrain and no special rules.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/second-punic-war-218-202-bc/008-dertosa-ebro-215-bc.html
 */
export class DertosaScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 6;
    commandNorth = 4;
    commandSouth = 6;

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(0, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(1, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(10, 0), new units.MediumCavalry(C));
        board.placeUnit(hexOf(1, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(9, 1), new units.Elephant(C));
        board.placeUnit(hexOf(10, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(2, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(3, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(4, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(5, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(6, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(7, 2), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(8, 2), new units.LightSlingInfantry(C));
        board.placeLeader(hexOf(10, 1), new Leader(C)); // Hasdrubal

        board.placeUnit(hexOf(2, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(5, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(-1, 6), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(0, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(1, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(2, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(3, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(4, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(5, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(6, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(7, 6), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(-1, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(1, 7), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(4, 7), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(6, 7), new units.MediumCavalry(R));
        board.placeLeader(hexOf(1, 6), new Leader(R)); // Gnaeus Scipio
        board.placeLeader(hexOf(5, 6), new Leader(R)); // Publius Scipio
    }
}

/**
 * Ilipa, 206 BC (Second Punic War), scenario 13 of the base game: Scipio crushes the Carthaginian wings and
 * wins Spain.  No terrain and no special rules.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/second-punic-war-218-202-bc/013-ilipa-206-bc.html
 */
export class IlipaScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 7;
    commandNorth = 4;
    commandSouth = 6;

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(2, 0), new units.MediumCavalry(C));
        board.placeUnit(hexOf(5, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(6, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(7, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(10, 0), new units.MediumCavalry(C));
        board.placeUnit(hexOf(1, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(2, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(4, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(5, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(6, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(7, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(9, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(10, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(1, 2), new units.Elephant(C));
        board.placeUnit(hexOf(3, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(4, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(6, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(7, 2), new units.LightInfantry(C));
        board.placeUnit(hexOf(9, 2), new units.Elephant(C));
        board.placeLeader(hexOf(6, 0), new Leader(C)); // Hasdrubal Gisgo

        board.placeUnit(hexOf(0, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(1, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(6, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(7, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(-2, 6), new units.LightCavalry(R));
        board.placeUnit(hexOf(-1, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(0, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(6, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(7, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(8, 6), new units.LightCavalry(R));
        board.placeUnit(hexOf(-2, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(-1, 7), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(1, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(2, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(3, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(4, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(6, 7), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(7, 7), new units.MediumCavalry(R));
        board.placeLeader(hexOf(0, 6), new Leader(R)); // Marcius
        board.placeLeader(hexOf(6, 6), new Leader(R)); // Scipio
    }
}

/**
 * The Great Plains, 203 BC (Second Punic War), scenario 14 of the base game: Scipio envelops a large,
 * untried Carthaginian army in Africa.  No terrain and no special rules.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/second-punic-war-218-202-bc/014-great-plains-203-bc.html
 */
export class GreatPlainsScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 6;
    commandNorth = 4;
    commandSouth = 6;

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(1, 1), new units.HeavyCavalry(C));
        board.placeUnit(hexOf(2, 1), new units.MediumInfantry(C));
        board.placeUnit(hexOf(3, 1), new units.MediumInfantry(C));
        board.placeUnit(hexOf(4, 1), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(5, 1), new units.MediumInfantry(C));
        board.placeUnit(hexOf(6, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(7, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(8, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(9, 1), new units.LightInfantry(C));
        board.placeUnit(hexOf(3, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(5, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(7, 2), new units.LightSlingInfantry(C));
        board.placeLeader(hexOf(1, 1), new Leader(C)); // Hanno
        board.placeLeader(hexOf(4, 1), new Leader(C)); // Hasdrubal Gisgo
        board.placeLeader(hexOf(6, 1), new Leader(C)); // Bostar

        board.placeUnit(hexOf(1, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(3, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(4, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(6, 5), new units.LightInfantry(R));
        board.placeUnit(hexOf(-3, 6), new units.LightCavalry(R));
        board.placeUnit(hexOf(-2, 6), new units.LightCavalry(R));
        board.placeUnit(hexOf(0, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(1, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(4, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(5, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(6, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(-3, 7), new units.LightCavalry(R));
        board.placeUnit(hexOf(0, 7), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(3, 7), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(5, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(6, 7), new units.MediumCavalry(R));
        board.placeLeader(hexOf(-2, 6), new Leader(R)); // Masinissa
        board.placeLeader(hexOf(1, 6), new Leader(R)); // Scipio
        board.placeLeader(hexOf(4, 6), new Leader(R)); // Laelius
    }
}

/**
 * Zama, 202 BC (Second Punic War), scenario 15 of the base game: Hannibal's elephants and veterans against
 * Scipio's legions and Masinissa's cavalry.  No terrain and no special rules.  The setup comes from the map at
 * https://www.commandsandcolors.net/ancients/scenario-list/second-punic-war-218-202-bc/015-zama-202-bc.html
 */
export class ZamaScenario extends Scenario {
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 8;
    commandNorth = 5;
    commandSouth = 5;

    placeUnitsOn(board) {
        const C = Side.CARTHAGINIAN, R = Side.ROMAN;
        board.placeUnit(hexOf(3, 0), new units.MediumInfantry(C));
        board.placeUnit(hexOf(5, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(7, 0), new units.HeavyInfantry(C));
        board.placeUnit(hexOf(9, 0), new units.MediumInfantry(C));
        board.placeUnit(hexOf(11, 0), new units.LightCavalry(C));
        board.placeUnit(hexOf(1, 1), new units.MediumCavalry(C));
        board.placeUnit(hexOf(2, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(3, 1), new units.WarriorInfantry(C));
        board.placeUnit(hexOf(5, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(6, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(7, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(8, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(9, 1), new units.AuxiliaInfantry(C));
        board.placeUnit(hexOf(10, 1), new units.LightCavalry(C));
        board.placeUnit(hexOf(3, 2), new units.LightSlingInfantry(C));
        board.placeUnit(hexOf(4, 2), new units.Elephant(C));
        board.placeUnit(hexOf(5, 2), new units.Elephant(C));
        board.placeUnit(hexOf(6, 2), new units.Elephant(C));
        board.placeUnit(hexOf(7, 2), new units.LightInfantry(C));
        board.placeLeader(hexOf(5, 0), new Leader(C)); // Hannibal
        board.placeLeader(hexOf(7, 0), new Leader(C)); // Hasdrubal

        board.placeUnit(hexOf(-1, 6), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(0, 6), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(1, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(2, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(3, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(4, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(5, 6), new units.MediumInfantry(R));
        board.placeUnit(hexOf(6, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(7, 6), new units.LightInfantry(R));
        board.placeUnit(hexOf(-2, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(-1, 7), new units.MediumCavalry(R));
        board.placeUnit(hexOf(0, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(3, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(5, 7), new units.MediumInfantry(R));
        board.placeUnit(hexOf(6, 7), new units.AuxiliaInfantry(R));
        board.placeUnit(hexOf(7, 7), new units.LightCavalry(R));
        board.placeUnit(hexOf(8, 7), new units.LightCavalry(R));
        board.placeUnit(hexOf(0, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(2, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(4, 8), new units.HeavyInfantry(R));
        board.placeUnit(hexOf(7, 8), new units.LightCavalry(R));
        board.placeLeader(hexOf(3, 6), new Leader(R)); // Scipio
        board.placeLeader(hexOf(-1, 7), new Leader(R)); // Laelius
        board.placeLeader(hexOf(7, 7), new Leader(R)); // Masinissa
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
        this.terrain = new Map([...original.terrain].map(([hex, terrain]) => [flipHex(hex), terrain]));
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
