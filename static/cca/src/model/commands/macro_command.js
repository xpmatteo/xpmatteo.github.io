import { Command } from "./commands.js";
import { endPhaseCommand } from "./EndPhaseCommand.js";

export class MacroCommand extends Command {
    /**
     * @param {Command[]} commands
     */
    constructor(commands) {
        super();
        this.commands = commands;
    }

    toString() {
        return `MacroCommand(${this.commands})`;
    }

    describe(game) {
        return this.commands.map(command => command.describe(game)).join("; ");
    }

    play(game) {
        const events = [];
        let deterministic = true;
        for (let i = 0; i < this.commands.length && deterministic; i++) {
            const command = this.commands[i];
            events.push(...command.play(game));
            deterministic = command.isDeterministic();
        }
        if (deterministic) {
            game.endPhase();
        }
        return events;
    }

    /**
     * The single commands that, played one after the other, have the same effect as this
     * macro: used to show the moves one at a time
     * @returns {Command[]}
     */
    steps() {
        const steps = [];
        for (const command of this.commands) {
            steps.push(command);
            if (!command.isDeterministic()) {
                return steps;
            }
        }
        steps.push(endPhaseCommand());
        return steps;
    }

    hasFromHex(hex) {
        return this.commands.some((command) => command.fromHex === hex);
    }

    hasToHex(hex) {
        return this.commands.some((command) => command.toHex === hex);
    }

    indexOfFromHex(hex) {
        return this.commands.findIndex((command) => command.fromHex === hex);
    }
}

