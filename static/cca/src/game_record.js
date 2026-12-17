import { GameLog } from "./game_log.js";
import { InteractiveGame } from "./interactive_game.js";
import { hexOf } from "./lib/hexlib.js";
import { Dice } from "./model/dice.js";
import { makeSeededGame } from "./model/game.js";
import { seededRandom } from "./lib/random.js";
import { loadPosition } from "./model/position.js";
import { makeScenario } from "./model/scenario_registry.js";

/*
 * A game as it can be replayed: the scenario, the side the human played, the seed of the dice
 * and every action in order (see GameAction in interactive_game.js).  The dice and the deck
 * shuffles all come from the seed, and the AI's commands are recorded, not decided again, so
 * replaying the actions gives the same game every time.
 *
 * A replay needs the rules of the code that recorded the game: a later change to the rules
 * (a new die rolled somewhere, a command that changes its name) makes the replay stop with a
 * ReplayError.  The record keeps the text log too, which needs no replay.
 */

export const RECORD_FORMAT = 1;

/**
 * @typedef {Object} GameRecord
 * @property {number} format
 * @property {string} id
 * @property {string} startedAt ISO time
 * @property {string} scenario the name in the URL, e.g. "akragas"
 * @property {string|null} side the side the human played, as in the URL; null for South
 * @property {number} seed
 * @property {Object} ai the settings of the AI player
 * @property {Object} [position] where the game started, if not at the scenario's setup (see model/position.js)
 * @property {import("./interactive_game.js").GameAction[]} actions
 */

/**
 * @param {{scenario: string, side: string|null, seed: number, ai?: Object, position?: Object, now?: Date}} args
 * @returns {GameRecord}
 */
export function newGameRecord({ scenario, side, seed, ai = {}, position = undefined, now = new Date() }) {
    const startedAt = now.toISOString();
    return {
        format: RECORD_FORMAT,
        id: `${startedAt.replace(/[:.]/g, "-")}-${scenario}`,
        startedAt,
        scenario,
        side,
        seed,
        ai,
        ...(position ? { position } : {}),
        actions: [],
    };
}

/** A replay could not apply an action: the game was recorded with other rules */
export class ReplayError extends Error {
    /**
     * @param {number} index the index of the action that failed
     * @param {string} message
     */
    constructor(index, message) {
        super(`Replay stopped at action ${index}: ${message}`);
        this.index = index;
    }
}

/**
 * @param {{scenario: string, side: string|null, seed: number, position?: Object}} record
 * @param {(action: Object) => void} onAction
 * @returns {InteractiveGame} the game before its first action
 */
export function startGame(record, onAction = () => {}) {
    const game = record.position
        ? loadPosition(record.position, new Dice(seededRandom(record.seed)))
        : makeSeededGame(makeScenario(record.scenario, record.side), record.seed);
    return new InteractiveGame(game, new GameLog(), onAction);
}

/**
 * Plays the first actions of a record
 * @param {{scenario: string, side: string|null, seed: number, actions: Object[]}} record
 * @param {number} count how many actions to replay
 * @returns {InteractiveGame} the game after them
 * @throws {ReplayError}
 */
export function replayGame(record, count = record.actions.length) {
    const game = startGame(record);
    for (let i = 0; i < Math.min(count, record.actions.length); i++) {
        applyAction(game, record.actions[i], i);
    }
    return game;
}

/**
 * @param {InteractiveGame} game
 * @param {Object} action
 * @param {number} index the index of the action, for the error message
 * @throws {ReplayError}
 */
export function applyAction(game, action, index) {
    if (action.hex !== undefined) {
        const [q, r] = action.hex.split(",").map(Number);
        game.onClick(hexOf(q, r));
    } else if (action.card !== undefined) {
        // clicking a card does the same wherever it is: cards with the same name are the same object,
        // except the copy that Counter Attack puts in play, which only the clickable cards include
        const candidates = [...game.clickableCards, ...game.handSouth, game.currentCard];
        const card = candidates.find(c => c && c.name === action.card);
        if (!card) throw new ReplayError(index, `no card ${action.card} to click`);
        game.onCardClick(card);
    } else if (action.command !== undefined) {
        if (game.isTerminal()) throw new ReplayError(index, `the game is over before ${action.command}`);
        const command = game.validCommands().find(c => c.key() === action.command);
        if (!command) {
            throw new ReplayError(index, `${action.command} is not a valid command in ${game.currentPhaseName}`);
        }
        game.executeCommand(command, action.who);
    } else if (action.undo) {
        game.undo();
    } else {
        throw new ReplayError(index, `unknown action ${JSON.stringify(action)}`);
    }
}

/**
 * @typedef {Object} TimelineStep
 * @property {number} turn
 * @property {string} side the side to move before the action
 * @property {string} phase
 */

/**
 * Replays the whole game once, noting where it was before each action
 * @param {{scenario: string, side: string|null, seed: number, actions: Object[]}} record
 * @returns {{steps: TimelineStep[], error: ReplayError|null}} steps[i] is the game before action i,
 *   and steps[actions.length] the game at the end; if the replay stopped, steps ends there
 */
export function replayTimeline(record) {
    const game = startGame(record);
    const steps = [];
    const note = () => {
        const g = game.toGame();
        steps.push({ turn: g.turnCount, side: g.currentSide.name, phase: g.describeCurrentPhase() });
    };
    note();
    for (let i = 0; i < record.actions.length; i++) {
        try {
            applyAction(game, record.actions[i], i);
        } catch (error) {
            if (error instanceof ReplayError) return { steps, error };
            return { steps, error: new ReplayError(i, error.message) };
        }
        note();
    }
    return { steps, error: null };
}
