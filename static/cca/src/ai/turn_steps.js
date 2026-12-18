import { MacroCommand } from "../model/commands/macro_command.js";

/**
 * The commands of a player's decision, one at a time: a macro-move is unpacked, so that its units
 * move one by one.  The caller executes each step on the game before it asks for the next; the
 * steps stop when the game is over or it is no longer the side's turn to choose.
 * @param {Game|InteractiveGame} game
 * @param {Side} side the side that made the decision
 * @param {Command[]} commands
 * @returns {Generator<Command>}
 */
export function* turnSteps(game, side, commands) {
    for (const command of commands) {
        const steps = command instanceof MacroCommand ? command.steps() : [command];
        for (const step of steps) {
            if (game.isTerminal() || game.currentSide !== side) return;
            yield step;
        }
    }
}
