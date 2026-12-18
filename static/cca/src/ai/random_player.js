export class RandomPlayer {
    /**
     * @param {Game|InteractiveGame} game
     * @returns {Command[]}
     */
    decideMove(game) {
        const commands = game.validCommands();
        if (commands.length === 0) {
            throw new Error("No valid commands");
        }
        return [commands[Math.floor(Math.random() * commands.length)]];
    }

    toString() {
        return "RandomPlayer";
    }
}
