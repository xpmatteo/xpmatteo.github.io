import { hexOf } from "../../lib/hexlib.js";
import { ORDER_2_CENTER_CARD, ORDER_MOUNTED_CARD } from "../cards.js";
import { RESULT_FLAG, RESULT_HEAVY, RESULT_LIGHT, RESULT_MEDIUM, RESULT_SWORDS } from "../dice.js";
import { Scenario } from "../scenarios.js";
import { Side } from "../side.js";
import * as units from "../units.js";

/*
        4,3   5,3          the auxilia retreats to 4,3 (the medium infantry on 5,3 blocks the other hex)
     4,4                   the Roman auxilia
        4,5                the Carthaginian elephant
*/
export class ElephantChargeScenario extends Scenario {
    title = "Elephant charge";
    description = [
        "An elephant rolls in close combat as many dice as the unit it attacks would roll: 3 against " +
        "auxilia. Each die that scores a sword hit is rolled again, and again while it rolls swords. " +
        "Like any mounted unit, an elephant that wins may advance and battle again.",
        "Play Order Mounted (it orders the elephant on 4,5), end the order and movement phases, and attack " +
        "the auxilia on 4,4. The dice are fixed: light, swords, medium; the sword is re-rolled into another " +
        "sword, and that one into a flag. The auxilia loses 3 blocks and retreats to 4,3. Advance onto 4,4, " +
        "then battle the auxilia again and eliminate it. After that the dice roll randomly.",
    ];
    firstSide = Side.CARTHAGINIAN;
    sideNorth = Side.ROMAN;
    sideSouth = Side.CARTHAGINIAN;
    pointsToWin = 3;
    commandNorth = 2;
    commandSouth = 2;

    hands = {
        south: [ORDER_MOUNTED_CARD, ORDER_2_CENTER_CARD],
        north: [ORDER_2_CENTER_CARD, ORDER_2_CENTER_CARD],
    };

    dice = [
        // the close combat: 3 dice against auxilia, then the re-roll of a sword, then of another
        RESULT_LIGHT, RESULT_SWORDS, RESULT_MEDIUM,
        RESULT_SWORDS,
        RESULT_FLAG,
        // the bonus close combat: the auxilia, down to 1 block, is eliminated
        RESULT_LIGHT, RESULT_HEAVY, RESULT_FLAG,
    ];

    placeUnitsOn(board) {
        board.placeUnit(hexOf(4, 5), new units.Elephant(Side.CARTHAGINIAN));
        board.placeUnit(hexOf(4, 4), new units.AuxiliaInfantry(Side.ROMAN));
        board.placeUnit(hexOf(5, 3), new units.MediumInfantry(Side.ROMAN));
    }
}
