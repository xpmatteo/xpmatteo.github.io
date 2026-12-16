import { endPhaseCommand } from "../commands/EndPhaseCommand.js";
import { makeMoveCommand } from "../commands/move_command.js";
import { makeLeaderMoveCommand } from "../commands/leader_move_command.js";
import { Phase } from "./Phase.js";


export class MovementPhase extends Phase {
    constructor(name = "movement") {
        super(name);
    }

    validCommands(game) {
        let commands = [];
        game.foreachUnit((unit, hex) => {
            commands.push(...this.validMovesOfUnitAt(game, hex, unit));
        });
        game.foreachLeader((leader, hex) => {
            commands.push(...this.validMovesOfLeaderAt(game, hex, leader));
        });
        commands.push(endPhaseCommand());
        return commands;
    }

    /**
     * The moves of a single unit, without computing those of the others
     * @param {Game} game
     * @param {Hex} hex
     * @param {Unit} unit
     * @returns {MoveCommand[]}
     */
    validMovesOfUnitAt(game, hex, unit = game.unitAt(hex)) {
        if (!unit || !game.isOrdered(unit) || game.spentUnits.includes(unit)) {
            return [];
        }
        return unit.validDestinations(hex, game).map(to => makeMoveCommand(to, hex));
    }

    /**
     * The moves of a leader by himself.  An ordered leader alone in a hex may move; an ordered
     * leader attached to a unit may detach and move only if the card allows it.  A leader
     * moves once per turn, and not by himself after moving with his unit.
     * @param {Game} game
     * @param {Hex} hex
     * @param {Leader} leader
     * @returns {LeaderMoveCommand[]}
     */
    validMovesOfLeaderAt(game, hex, leader = game.leaderAt(hex)) {
        if (!leader || !game.isLeaderOrdered(leader) || game.isLeaderSpent(leader)) {
            return [];
        }
        if (game.unitAt(hex) && !(game.currentCard && game.currentCard.allowsLeaderDetach)) {
            return [];
        }
        return leader.validDestinations(hex, game).map(to => makeLeaderMoveCommand(to, hex));
    }

    requiresDeepThought() {
        return true;
    }
}
