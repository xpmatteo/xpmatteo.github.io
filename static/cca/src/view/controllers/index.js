import { AttackerRetreatPhase } from "../../model/phases/attacker_retreat_phase.js";
import { BattlePhase } from "../../model/phases/BattlePhase.js";
import { BonusCloseCombatPhase } from "../../model/phases/BonusCloseCombatPhase.js";
import { ElephantBattlesPhase, ElephantRetreatPhase } from "../../model/phases/ElephantRetreatPhase.js";
import { DiceOrderPhase } from "../../model/phases/dice_order_phase.js";
import { FirePhase } from "../../model/phases/fire_phase.js";
import { FirstDefenderEvasionPhase } from "../../model/phases/FirstDefenderEvasionPhase.js";
import { FirstDefenderRetreatPhase } from "../../model/phases/FirstDefenderRetreatPhase.js";
import { AttackerRetreatAfterFirstStrikePhase, FirstStrikePhase } from "../../model/phases/FirstStrikePhase.js";
import { GroupOrderUnitsPhase } from "../../model/phases/group_order_units_phase.js";
import { LeaderEvadePhase } from "../../model/phases/LeaderEvadePhase.js";
import { LeadershipOrderPhase } from "../../model/phases/leadership_order_phase.js";
import { MomentumAdvancePhase } from "../../model/phases/MomentumAdvancePhase.js";
import { MovementPhase } from "../../model/phases/MovementPhase.js";
import { DoubleOrderUnitsPhase, OneUnitInEachOrderPhase, OrderUnitsPhase } from "../../model/phases/order_units_phase.js";
import { PlayCardPhase } from "../../model/phases/play_card_phase.js";
import { RangedCombatRetreatPhase } from "../../model/phases/RangedCombatRetreatPhase.js";
import {
    BonusCloseCombatController,
    ChooseHexController,
    EvasionController,
    FirstStrikeController,
    MovementController,
    PlayCardController,
    SelectAndTargetController,
} from "./choice_controllers.js";
import {
    DiceOrderController,
    DoubleOrderUnitsController,
    GroupOrderUnitsController,
    LeadershipOrderController,
    OneUnitInEachController,
    OrderUnitsController,
} from "./order_controllers.js";

/*
    A controller turns the human's clicks, on a hex or on a card, into commands, or orders,
    for one kind of phase, and says which hexes to hilight and which cards may be clicked.  The phases know only the rules; a new phase needs a
    controller here.

    @typedef {{toHex: Hex, diceCount: number}} ExpectedAttack an attack the human may choose now

    @typedef {Object} Controller
    @property {(interactiveGame: InteractiveGame) => Set<Hex>} hilightedHexes
    @property {(hex: Hex, interactiveGame: InteractiveGame) => Command|undefined} onClick
        the command to execute, if any; it may change the selection, or the orders, by itself
    @property {(interactiveGame: InteractiveGame) => Card[]} [clickableCards]
        the cards of the human, in hand or just played, that do something when clicked
    @property {(card: Card, interactiveGame: InteractiveGame) => Command|undefined} [onCardClick]
    @property {(interactiveGame: InteractiveGame) => ExpectedAttack[]} [expectedAttacks]
        the attacks open to the selected unit, with the dice each would roll
 */

const CONTROLLERS = new Map([
    [PlayCardPhase, PlayCardController],
    [OrderUnitsPhase, OrderUnitsController],
    [DoubleOrderUnitsPhase, DoubleOrderUnitsController],
    [OneUnitInEachOrderPhase, OneUnitInEachController],
    [GroupOrderUnitsPhase, GroupOrderUnitsController],
    [LeadershipOrderPhase, LeadershipOrderController],
    [DiceOrderPhase, DiceOrderController],
    [MovementPhase, MovementController],
    [BattlePhase, SelectAndTargetController],
    [FirePhase, SelectAndTargetController],
    [FirstStrikePhase, FirstStrikeController],
    [FirstDefenderEvasionPhase, EvasionController],
    [FirstDefenderRetreatPhase, ChooseHexController],
    [AttackerRetreatPhase, ChooseHexController],
    [AttackerRetreatAfterFirstStrikePhase, ChooseHexController],
    [RangedCombatRetreatPhase, ChooseHexController],
    [ElephantRetreatPhase, ChooseHexController],
    [ElephantBattlesPhase, ChooseHexController],
    [LeaderEvadePhase, ChooseHexController],
    [MomentumAdvancePhase, ChooseHexController],
    [BonusCloseCombatPhase, BonusCloseCombatController],
]);

/**
 * @param {Phase} phase
 * @returns {Controller}
 */
export function controllerFor(phase) {
    const Controller = CONTROLLERS.get(phase.constructor);
    if (!Controller) {
        throw new Error(`No controller for the phase ${phase.constructor.name}`);
    }
    return new Controller(phase);
}
