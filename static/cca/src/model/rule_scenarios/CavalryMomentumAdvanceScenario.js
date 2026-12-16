import { hexOf } from "../../lib/hexlib.js";
import { ORDER_2_CENTER_CARD, ORDER_MOUNTED_CARD } from "../cards.js";
import { RESULT_HEAVY, RESULT_MEDIUM, RESULT_SWORDS } from "../dice.js";
import { Scenario } from "../scenarios.js";
import { Side } from "../side.js";
import * as units from "../units.js";

/*
     1,4   2,4    3,4
        1,5   2,5    3,5
                         the cavalry starts on 1,5, the medium infantry on 1,4, the heavy infantry on 2,3
*/
export class CavalryMomentumAdvanceScenario extends Scenario {
    title = "Cavalry momentum advance";
    description = [
        "A mounted unit that wins a close combat may advance into the hex the enemy left, " +
        "and then battle again: a bonus close combat. After a successful bonus close combat it may " +
        "advance again, but it may not battle a third time.",
        "Play Order Mounted (it orders the cavalry on 1,5), end the order and movement phases, and attack " +
        "the medium infantry on 1,4. The dice are fixed: the cavalry eliminates it, advances, and eliminates the " +
        "heavy infantry on 2,3 in its bonus close combat. Then it may advance once more, and the battle " +
        "phase is over. After that the dice roll randomly.",
    ];
    firstSide = Side.ROMAN;
    sideNorth = Side.CARTHAGINIAN;
    sideSouth = Side.ROMAN;
    pointsToWin = 3;
    commandNorth = 2;
    commandSouth = 2;

    hands = {
        south: [ORDER_MOUNTED_CARD, ORDER_2_CENTER_CARD],
        north: [ORDER_2_CENTER_CARD, ORDER_2_CENTER_CARD],
    };

    dice = [
        // the close combat: four hits on the medium infantry (strength 4)
        RESULT_MEDIUM, RESULT_MEDIUM, RESULT_MEDIUM, RESULT_SWORDS,
        // the bonus close combat: four hits on the heavy infantry (strength 4)
        RESULT_HEAVY, RESULT_HEAVY, RESULT_HEAVY, RESULT_HEAVY,
    ];

    placeUnitsOn(board) {
        board.placeUnit(hexOf(1, 5), new units.HeavyCavalry(Side.ROMAN));
        board.placeUnit(hexOf(1, 4), new units.MediumInfantry(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(2, 3), new units.HeavyInfantry(Side.CARTHAGINIAN));
    }
}
