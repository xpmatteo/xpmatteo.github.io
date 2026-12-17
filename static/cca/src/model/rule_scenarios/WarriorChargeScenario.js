import { hexOf } from "../../lib/hexlib.js";
import { ORDER_2_CENTER_CARD, ORDER_MEDIUM_TROOPS_CARD } from "../cards.js";
import { RESULT_LIGHT, RESULT_MEDIUM, RESULT_SWORDS } from "../dice.js";
import { Scenario } from "../scenarios.js";
import { Side } from "../side.js";
import * as units from "../units.js";

/*
           3,2   4,2
        2,3   3,3   4,3
           3,4   4,4
        2,5   3,5   4,5
           3,6
     the Roman warrior starts on 3,6, the Carthaginian medium infantry is on 3,3, the
     Carthaginian warrior on 4,2
*/
export class WarriorChargeScenario extends Scenario {
    title = "Warrior charge";
    description = [
        "Warriors move 1 hex, or 2 hexes when the second hex takes them next to an enemy unit: a " +
        "charge, after which close combat is compulsory. At full strength they roll 1 more die in close " +
        "combat (4 instead of 3) and may ignore one flag. They may make a bonus close combat without a leader.",
        "Play Order Medium Troops (warriors are medium foot: it orders the warrior on 3,6), end the order " +
        "phase, and charge from 3,6 to 3,4. End the movement: in the battle End Phase is disabled until the " +
        "warrior attacks the medium infantry on 3,3. The dice are fixed: 4 dice score 4 hits, which 3 dice " +
        "could not, and eliminate it. Advance to 3,3 and attack the Carthaginian warrior on 4,2 in a bonus " +
        "close combat: it loses a block, and still battles back with 4 dice, because it began this combat at " +
        "full strength. After that the dice roll randomly.",
    ];
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 3;
    commandNorth = 2;
    commandSouth = 2;

    hands = {
        south: [ORDER_MEDIUM_TROOPS_CARD, ORDER_2_CENTER_CARD],
        north: [ORDER_2_CENTER_CARD, ORDER_2_CENTER_CARD],
    };

    dice = [
        // the charge: four hits on the medium infantry (strength 4)
        RESULT_MEDIUM, RESULT_MEDIUM, RESULT_MEDIUM, RESULT_SWORDS,
        // the bonus close combat: one hit on the Carthaginian warrior
        RESULT_MEDIUM, RESULT_LIGHT, RESULT_LIGHT, RESULT_LIGHT,
        // its battle back, with 4 dice: two hits on the Roman warrior
        RESULT_MEDIUM, RESULT_SWORDS, RESULT_LIGHT, RESULT_LIGHT,
    ];

    placeUnitsOn(board) {
        board.placeUnit(hexOf(3, 6), new units.WarriorInfantry(Side.ROMAN));
        board.placeUnit(hexOf(3, 3), new units.MediumInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(4, 2), new units.WarriorInfantry(Side.CARTHAGINIAN));
    }
}
