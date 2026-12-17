import { scenarioLabel } from "./model/scenario_registry.js";

/*
 * The games played in this browser, kept in localStorage: an index of short summaries, and one
 * entry per game with its record (see game_record.js) and its text log.  When the storage is
 * full, the oldest games are dropped to make room for the newest.
 */

const INDEX_KEY = "cca.history";
const GAME_KEY_PREFIX = "cca.game.";

/**
 * @typedef {Object} GameSummary
 * @property {string} id
 * @property {string} startedAt
 * @property {string} updatedAt
 * @property {string} scenario the scenario's label
 * @property {string} played the side the human played
 * @property {string} opponent the side the AI played
 * @property {number} turn
 * @property {string} outcome e.g. "Roman victory", or "unfinished"
 * @property {number} actions
 * @property {number} reports how many times the human reported an AI move
 */

/**
 * @typedef {import("./game_record.js").GameRecord & {
 *   summary: GameSummary, log: string, reports: {atAction: number, note: string, createdAt: string}[]
 * }} SavedGame
 */

export class GameHistory {
    #storage;

    /** @param {Storage} storage localStorage, or anything with the same methods */
    constructor(storage) {
        this.#storage = storage;
    }

    /** @returns {GameSummary[]} newest first */
    list() {
        try {
            const index = JSON.parse(this.#storage.getItem(INDEX_KEY) || "[]");
            return Array.isArray(index) ? index : [];
        } catch (e) {
            return [];
        }
    }

    /**
     * @param {string} id
     * @returns {SavedGame|null}
     */
    load(id) {
        const text = this.#storage.getItem(GAME_KEY_PREFIX + id);
        return text ? JSON.parse(text) : null;
    }

    /**
     * Writes the game, and puts it first in the index
     * @param {SavedGame} game
     * @returns {boolean} false if even dropping every other game left no room for it
     */
    save(game) {
        const text = JSON.stringify(game);
        for (;;) {
            const others = this.list().filter(summary => summary.id !== game.id);
            try {
                this.#storage.setItem(GAME_KEY_PREFIX + game.id, text);
                this.#storage.setItem(INDEX_KEY, JSON.stringify([game.summary, ...others]));
                return true;
            } catch (e) {
                if (others.length === 0) {
                    this.#storage.removeItem(GAME_KEY_PREFIX + game.id);
                    return false;
                }
                this.delete(others.at(-1).id);
            }
        }
    }

    /** @param {string} id */
    delete(id) {
        this.#storage.removeItem(GAME_KEY_PREFIX + id);
        this.#storage.setItem(INDEX_KEY, JSON.stringify(this.list().filter(summary => summary.id !== id)));
    }
}

/**
 * What the history keeps of a game: its record, its text log and the reports of AI moves
 * @param {import("./game_record.js").GameRecord} record
 * @param {InteractiveGame} interactiveGame the game played from the record
 * @param {{atAction: number, note: string, createdAt: string}[]} reports
 * @param {Date} now
 * @returns {SavedGame}
 */
export function savedGame(record, interactiveGame, reports, now = new Date()) {
    const game = interactiveGame.toGame();
    const actions = interactiveGame.actions;
    return {
        ...record,
        actions,
        log: interactiveGame.log.toText(),
        reports,
        summary: {
            id: record.id,
            startedAt: record.startedAt,
            updatedAt: now.toISOString(),
            scenario: scenarioLabel(record.scenario),
            played: game.scenario.sideSouth.name,
            opponent: game.scenario.sideNorth.name,
            turn: game.turnCount,
            outcome: game.isTerminal() ? String(game.gameStatus) : "unfinished",
            actions: actions.length,
            reports: reports.length,
        },
    };
}
