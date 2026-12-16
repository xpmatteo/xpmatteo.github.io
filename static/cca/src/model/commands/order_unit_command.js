import { Hex } from "../../lib/hexlib.js";
import { Command } from "./commands.js";

export class OrderUnitCommand extends Command {
    /**
     * @param {Hex[]} hexes the hexes of the units to order
     * @param {Hex[]} leaderHexes the hexes of the leaders to order: an ordered leader may move by himself
     */
    constructor(hexes, leaderHexes = []) {
        super();
        this.hexes = hexes;
        this.leaderHexes = leaderHexes;
    }

    toString() {
        if (this.leaderHexes.length > 0) {
            return `OrderUnit(${this.hexes}; leaders ${this.leaderHexes})`;
        }
        return `OrderUnit(${this.hexes})`;
    }

    describe(game) {
        const units = this.hexes.map(hex => `${game.unitAt(hex)} at ${hex}`);
        const leaders = this.leaderHexes.map(hex => `leader at ${hex}`);
        return `orders ${[...units, ...leaders].join(", ")}`;
    }

    play(game) {
        this.hexes.forEach(hex => game.orderUnit(hex));
        this.leaderHexes.forEach(hex => game.orderLeader(hex));
        return [];
    }

    isDeterministic() {
        return true;
    }
}

/** @type {Map<Hex, OrderUnitCommand>} */
const ORDER_UNIT_COMMANDS = new Map();
/**
 * @param {Hex[]} hexes
 * @returns {OrderUnitCommand}
 */
export function makeOrderUnitCommand(hexes) {
    return new OrderUnitCommand(hexes);
}
