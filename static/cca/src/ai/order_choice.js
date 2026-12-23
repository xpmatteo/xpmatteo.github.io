import { OrderUnitCommand } from "../model/commands/order_unit_command.js";
import { attackProximityScoreForHex } from "./score.js";

/**
 * The best orders to search first.  A card such as Order Four Units Center allows hundreds of orders: if the
 * search tries them all, the card is worth their average, and loses to a card that orders a few units.
 *
 * An order ranks by its units: those near the enemy, with many dice, come first, as in the plans for the moves
 * (see movement_plans.js).  Equal ranks stay in the order of the rules, so the same position always gives the
 * same orders.
 * @param {Game} game
 * @param {Command[]} commands
 * @param {number} count
 * @returns {Command[]} the first `count` of the ranked orders; all the commands if they are not a choice of orders
 */
export function likelyOrders(game, commands, count) {
    if (commands.length <= count || !commands.every(command => command instanceof OrderUnitCommand)) {
        return commands;
    }
    const urgencies = new Map();
    const urgencyAt = hex => {
        if (!urgencies.has(hex)) urgencies.set(hex, urgency(game, hex));
        return urgencies.get(hex);
    };
    return commands
        .map(command => ({ command, rank: command.hexes.reduce((sum, hex) => sum + urgencyAt(hex), 0) }))
        .sort((a, b) => b.rank - a.rank)
        .slice(0, count)
        .map(({ command }) => command);
}

function urgency(game, hex) {
    const score = attackProximityScoreForHex(game, game.unitAt(hex), hex);
    // a unit with one block has a negative score, 100 times larger: near the enemy it is urgent to save it
    return score < 0 ? -score / 100 : score;
}
