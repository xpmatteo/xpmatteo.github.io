/**
 * What happened in the game shown in the browser: every click of the human player and every
 * command executed by anyone, with the events it produced.  Only the InteractiveGame writes to
 * it, so the games the AI simulates while it thinks are never recorded.
 *
 * Read it in the browser console with cca.log() or cca.logText().
 */
export class GameLog {
    /** @type {Object[]} */
    #entries = [];

    /**
     * @param {Object} entry kind ("click" or "command"), who, and what happened
     * @param {Game} game the game after the action
     * @param {{turn:number, side:string, phase:string}} before
     */
    record(entry, game, before) {
        this.#entries.push({
            n: this.#entries.length + 1,
            time: new Date().toISOString(),
            turn: before.turn,
            side: before.side,
            phase: before.phase,
            ...entry,
            phaseAfter: game.describeCurrentPhase(),
        });
    }

    /** @returns {Object[]} a copy of the entries, oldest first */
    get entries() {
        return this.#entries.map(e => ({ ...e, events: e.events && [...e.events] }));
    }

    /** @returns {string} one line per entry, then one indented line per event */
    toText() {
        return this.#entries.map(e => {
            const what = e.kind === "click"
                ? `click ${e.card ? `card ${e.card}` : e.hex}${e.command ? ` -> ${e.command}` : ""}`
                : `${e.who} ${e.command}`;
            const change = e.phaseAfter !== e.phase ? ` => ${e.phaseAfter}` : "";
            const head = `#${e.n} turn ${e.turn} ${e.side} [${e.phase}] ${what}${change}`;
            return [head, ...(e.events || []).map(ev => `    ${ev}`)].join("\n");
        }).join("\n");
    }
}

/**
 * @param {Game} game
 * @returns {{turn:number, side:string, phase:string}}
 */
export function snapshotBefore(game) {
    return {
        turn: game.turnCount,
        side: game.currentSide.name,
        phase: game.describeCurrentPhase(),
    };
}
