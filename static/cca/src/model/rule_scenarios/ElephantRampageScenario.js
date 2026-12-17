import { hexOf } from "../../lib/hexlib.js";
import { ORDER_2_CENTER_CARD, ORDER_HEAVY_TROOPS_CARD } from "../cards.js";
import {
    RESULT_FLAG, RESULT_HEAVY, RESULT_LEADER, RESULT_LIGHT, RESULT_MEDIUM, RESULT_SWORDS,
} from "../dice.js";
import { Scenario } from "../scenarios.js";
import { Side } from "../side.js";
import * as units from "../units.js";

/*
           4,2   5,2           Carthaginian heavy infantry and auxilia, behind the elephant
        3,3   4,3   5,3        the Carthaginian elephant on 4,3, a Carthaginian medium infantry on 5,3
           3,4   4,4           Roman light infantry and the Roman heavy infantry that attacks
*/
export class ElephantRampageScenario extends Scenario {
    title = "Elephant rampage";
    description = [
        "An elephant ignores sword hits. When it must retreat it first rampages: 2 dice for every unit " +
        "next to it, friend or foe; each die of the unit's type symbol is a hit. Then it retreats 1 hex " +
        "per flag. If units block its way back, it stays and loses nothing: each unit in the way loses a " +
        "block for each hex the elephant could not retreat. An elephant that holds its ground battles back.",
        "Play Order Heavy Troops (it orders the heavy infantry on 4,4), end the order and movement phases, " +
        "and attack the elephant on 4,3. The dice are fixed: 2 flags, a red square hit, and a sword the " +
        "elephant ignores. It rampages over the five units around it, cannot retreat past the two " +
        "Carthaginian units behind it, which lose 2 blocks each, and battles back: a sword, re-rolled " +
        "into a flag, makes the heavy infantry retreat. Click where it retreats. After that the dice " +
        "roll randomly.",
    ];
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 3;
    commandNorth = 2;
    commandSouth = 2;

    hands = {
        south: [ORDER_HEAVY_TROOPS_CARD, ORDER_2_CENTER_CARD],
        north: [ORDER_2_CENTER_CARD, ORDER_2_CENTER_CARD],
    };

    dice = [
        // the heavy infantry attacks the elephant with 5 dice: 1 hit, the sword is ignored, 2 flags
        RESULT_FLAG, RESULT_FLAG, RESULT_HEAVY, RESULT_SWORDS, RESULT_LIGHT,
        // the rampage, in the order of the neighbors of 4,3
        RESULT_MEDIUM, RESULT_FLAG,     // 5,3 Carthaginian medium infantry: 1 hit
        RESULT_SWORDS, RESULT_LIGHT,    // 4,2 Carthaginian heavy infantry: no hit
        RESULT_LIGHT, RESULT_HEAVY,     // 5,2 Carthaginian auxilia: 1 hit
        RESULT_LIGHT, RESULT_LIGHT,     // 3,4 Roman light infantry: 2 hits
        RESULT_HEAVY, RESULT_LEADER,    // 4,4 Roman heavy infantry: 1 hit
        // the elephant cannot retreat; it battles back with the 5 dice of the heavy infantry
        RESULT_HEAVY, RESULT_SWORDS, RESULT_LIGHT, RESULT_LIGHT, RESULT_MEDIUM,
        RESULT_FLAG,                    // the sword re-rolled
    ];

    placeUnitsOn(board) {
        board.placeUnit(hexOf(4, 3), new units.Elephant(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(5, 3), new units.MediumInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(4, 2), new units.HeavyInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(5, 2), new units.AuxiliaInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(3, 4), new units.LightInfantry(Side.ROMAN));
        board.placeUnit(hexOf(4, 4), new units.HeavyInfantry(Side.ROMAN));
    }
}
