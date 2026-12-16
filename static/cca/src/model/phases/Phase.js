/*
    A step of a turn: it knows the rules of the step, as the commands that are valid in it.
    How a human chooses among them, with clicks, is up to the view: see src/view/controllers.
 */
export class Phase {
    temporarySide;
    #name;
    constructor(name) {
        this.#name = name;
        if (new.target === Phase) {
            throw new TypeError("Cannot construct Abstract instances directly");
        }
    }

    toString() {
        return this.#name;
    }

    /**
     * @param {Game} game
     */
    validCommands(game) {
        return [];
    }

    requiresDeepThought() {
        return false;
    }

    /**
     * @param {Game} game
     * @returns {void}
     */
    executePreliminaryOperations(game) {
        // do nothing
    }
}
