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
 *    included) with probability `deviation`, using a random generator seeded with i.  A
 *    unit moves away from the enemy only if it has a reason to: see mayFallBack.
 *    With `moveSomeone`, a plan that would waste the turn does what plan 0 does: see playPlan.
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
import { seededRandom } from "../lib/random.js";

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
 * @param {Game} game
 * @param {Unit} unit
 * @param {Hex} hex
 * @returns {number} the distance to the nearest enemy unit; Infinity if there is none
 */
function distanceToEnemy(game, unit, hex) {
    let nearest = Infinity;
    game.foreachUnit((other, otherHex) => {
        if (other.side !== unit.side) nearest = Math.min(nearest, hex.distance(otherHex));
    });
    return nearest;
}

/**
 * A unit has a reason to move away from the enemy if it has lost blocks, or if an enemy unit
 * could move next to it in one turn.  Otherwise it only loses time and breaks the line.
 * @param {Game} game
 * @param {Unit} unit
 * @param {Hex} hex where the unit is
 * @returns {boolean}
 */
export function mayFallBack(game, unit, hex) {
    if (game.unitStrength(unit) < unit.initialStrength) return true;
    let threatened = false;
    game.foreachUnit((other, otherHex) => {
        if (other.side !== unit.side &&
            hex.distance(otherHex) <= other.movement + other.chargeMovement + 1) threatened = true;
    });
    return threatened;
}

/** @returns {boolean} true if an ordered unit has a target from where it is */
function someoneCanAttack(game) {
    let found = false;
    game.foreachUnitOfSide(game.currentSide, (unit, hex) => {
        found ||= game.isOrdered(unit) && (unit.validCloseCombatTargets(hex, game).length > 0
            || unit.validRangedCombatTargets(hex, game).length > 0);
    });
    return found;
}

/**
 * Plays plan `index` on the game, one move at a time, then ends the phase.
 * @param {Game} game
 * @param {number} index
 * @param {number} deviation
 * @param {boolean} holdGround units do not fall back without a reason
 * @param {boolean} moveSomeone if the plan moves nobody, and nobody can attack from where he is, play plan 0
 * @returns {MoveCommand[]} the moves that were played
 */
export function playPlan(game, index, deviation, holdGround = true, moveSomeone = false) {
    // the multiplier spreads the seeds of neighboring plans apart
    const random = seededRandom(index * 0x9E3779B1);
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
            let options = moves;
            if (holdGround && !mayFallBack(game, unit, fromHex)) {
                const distance = distanceToEnemy(game, unit, fromHex);
                options = moves.filter(m => distanceToEnemy(game, unit, m.toHex) <= distance);
            }
            const choice = Math.floor(random() * (options.length + 1));
            move = choice < options.length ? options[choice] : null;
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
    if (moveSomeone && index > 0 && played.length === 0 && !someoneCanAttack(game)) {
        return playPlan(game, 0, deviation, holdGround);
    }
    game.endPhase();
    return played;
}

export class PlanCommand extends Command {
    /**
     * @param {number} index
     * @param {number} deviation
     * @param {boolean} holdGround
     * @param {boolean} moveSomeone
     */
    constructor(index, deviation, holdGround = true, moveSomeone = false) {
        super();
        this.index = index;
        this.deviation = deviation;
        this.holdGround = holdGround;
        this.moveSomeone = moveSomeone;
    }

    toString() {
        return `Plan ${this.index}`;
    }

    play(game) {
        playPlan(game, this.index, this.deviation, this.holdGround, this.moveSomeone);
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
        return new MacroCommand(playPlan(game.clone(), this.index, this.deviation, this.holdGround, this.moveSomeone));
    }
}

/**
 * @param {number} count
 * @param {number} deviation
 * @param {boolean} [holdGround]
 * @param {boolean} [moveSomeone]
 * @returns {PlanCommand[]}
 */
export function makePlans(count, deviation, holdGround = true, moveSomeone = false) {
    const plans = [];
    for (let i = 0; i < count; i++) {
        plans.push(new PlanCommand(i, deviation, holdGround, moveSomeone));
    }
    return plans;
}
