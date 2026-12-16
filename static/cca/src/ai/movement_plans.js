/*
 * Macro-moves for the movement phase, as "plans".
 *
 * Moving units one at a time makes a single turn many levels deep in the search tree,
 * which spreads the iterations too thin.  A plan instead moves every ordered unit and
 * ends the movement phase, in one tree step.
 *
 * A plan is a recipe, not a fixed list of moves: plan i rebuilds a concrete macro-move
 * from whatever position the game is in.  This suits the open-loop tree, where the
 * position at a node differs between iterations because of dice: plan i is always legal,
 * and its statistics are shared by all the positions where it was tried.  In a given
 * position, plan i always produces the same moves, so the plan chosen by the search can
 * be replayed exactly on the real game.
 *
 *  - plan 0 moves each unit to the hex with the best attack proximity score, staying put
 *    when no destination scores better than the current hex;
 *  - plan i > 0 does the same, but for each unit it chooses a random option (staying put
 *    included) with probability `deviation`, using a random generator seeded with i.
 *
 * Units are moved one after the other on the live game, most constrained first, so a
 * unit's options take into account where the previous units went.
 *
 * Leaders that may move by themselves move after the units (an attached leader that did not
 * detach has already moved with his unit).  The heuristic for plan 0: an attached leader
 * stays with his unit; a lone leader attaches to the reachable friendly unit with the best
 * attack proximity score, or else moves as close as he can to a friendly unit without a leader.
 */

import { MacroCommand } from "../model/commands/macro_command.js";
import { MoveCommand } from "../model/commands/move_command.js";
import { LeaderMoveCommand } from "../model/commands/leader_move_command.js";
import { Command } from "../model/commands/commands.js";
import { MovementPhase } from "../model/phases/MovementPhase.js";
import { attackProximityScoreForHex } from "./score.js";

/** Small seedable PRNG, so that plan i is reproducible without touching Math.random */
function seededRandom(seed) {
    let a = (seed * 0x9E3779B1) >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * @param {Game} game
 * @returns {boolean} true if the current phase offers unit moves
 */
export function offersMoves(game, validCommands = game.validCommands()) {
    return validCommands.some(command => command instanceof MoveCommand || command instanceof LeaderMoveCommand);
}

/**
 * The heuristic choice for a leader moving by himself
 * @param {Game} game
 * @param {Hex} fromHex
 * @param {LeaderMoveCommand[]} moves
 * @returns {LeaderMoveCommand|null} null: stay
 */
function bestLeaderMove(game, fromHex, moves) {
    if (game.unitAt(fromHex)) {
        return null;
    }
    const leader = game.leaderAt(fromHex);
    let best = null;
    let bestScore = -Infinity;
    for (const move of moves) {
        const unit = game.unitAt(move.toHex);
        if (unit && unit.side === leader.side) {
            const score = attackProximityScoreForHex(game, unit, move.toHex);
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
        }
    }
    if (best) {
        return best;
    }
    const leaderlessFriends = [];
    game.foreachUnitOfSide(leader.side, (unit, hex) => {
        if (!game.leaderAt(hex)) leaderlessFriends.push(hex);
    });
    if (leaderlessFriends.length === 0) {
        return null;
    }
    const distanceToFriends = hex => Math.min(...leaderlessFriends.map(h => h.distance(hex)));
    let bestDistance = distanceToFriends(fromHex);
    for (const move of moves) {
        const distance = distanceToFriends(move.toHex);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = move;
        }
    }
    return best;
}

/**
 * Plays plan `index` on the game, one move at a time, then ends the phase.
 * @param {Game} game
 * @param {number} index
 * @param {number} deviation
 * @returns {MoveCommand[]} the moves that were played
 */
export function playPlan(game, index, deviation) {
    const random = seededRandom(index);
    const phase = game.currentPhase;
    const movesFrom = phase instanceof MovementPhase ?
        hex => phase.validMovesOfUnitAt(game, hex) :
        hex => game.validCommands().filter(c => c instanceof MoveCommand && c.fromHex === hex);

    const units = [];
    game.foreachUnit((unit, hex) => {
        const count = movesFrom(hex).length;
        if (count > 0) units.push([unit, count]);
    });
    units.sort((a, b) => a[1] - b[1]);

    const played = [];
    for (const [unit] of units) {
        const fromHex = game.hexOfUnit(unit);
        if (fromHex === undefined) continue;
        const moves = movesFrom(fromHex);
        if (moves.length === 0) continue;
        let move = null; // null means: stay
        if (index > 0 && random() < deviation) {
            const choice = Math.floor(random() * (moves.length + 1));
            move = choice < moves.length ? moves[choice] : null;
        } else {
            let bestScore = attackProximityScoreForHex(game, unit, fromHex);
            for (const candidate of moves) {
                const score = attackProximityScoreForHex(game, unit, candidate.toHex);
                if (score > bestScore) {
                    bestScore = score;
                    move = candidate;
                }
            }
        }
        if (move !== null) {
            game.executeCommand(move);
            played.push(move);
        }
    }

    const leaderMovesFrom = phase instanceof MovementPhase ?
        hex => phase.validMovesOfLeaderAt(game, hex) :
        hex => game.validCommands().filter(c => c instanceof LeaderMoveCommand && c.fromHex === hex);
    const leaders = [];
    game.foreachLeader((leader, hex) => {
        if (leaderMovesFrom(hex).length > 0) leaders.push(leader);
    });
    for (const leader of leaders) {
        const fromHex = game.hexOfLeader(leader);
        const moves = leaderMovesFrom(fromHex);
        if (moves.length === 0) continue;
        let move;
        if (index > 0 && random() < deviation) {
            // a leader has many destinations: stay half of the time, so that he does not wander
            move = random() < 0.5 ? null : moves[Math.floor(random() * moves.length)];
        } else {
            move = bestLeaderMove(game, fromHex, moves);
        }
        if (move !== null) {
            game.executeCommand(move);
            played.push(move);
        }
    }
    game.endPhase();
    return played;
}

export class PlanCommand extends Command {
    /**
     * @param {number} index
     * @param {number} deviation
     */
    constructor(index, deviation) {
        super();
        this.index = index;
        this.deviation = deviation;
    }

    toString() {
        return `Plan ${this.index}`;
    }

    play(game) {
        playPlan(game, this.index, this.deviation);
        return [];
    }

    isDeterministic() {
        return true;
    }

    /**
     * The concrete macro-move this plan produces in the given position
     * @param {Game} game not modified
     * @returns {MacroCommand}
     */
    toMacroCommand(game) {
        return new MacroCommand(playPlan(game.clone(), this.index, this.deviation));
    }
}

/**
 * @param {number} count
 * @param {number} deviation
 * @returns {PlanCommand[]}
 */
export function makePlans(count, deviation) {
    const plans = [];
    for (let i = 0; i < count; i++) {
        plans.push(new PlanCommand(i, deviation));
    }
    return plans;
}
