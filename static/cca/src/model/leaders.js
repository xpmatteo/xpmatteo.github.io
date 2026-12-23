import { destinations, leaderFooting, movementFooting, walk } from "./paths.js";

/*
    A leader is not a unit.  It is either attached to a friendly unit (it shares the unit's hex)
    or alone in a hex.  Leaders live in a layer of the board separate from the units, so that
    the board still holds at most one unit per hex.

    Like units, leaders are shared between clones of a game: all their state (position, ordered,
    moved) is kept in the Board and in the Game.
*/
export class Leader {
    /** @type {Side} */
    side;
    acronym = "Ldr";
    /** a leader moving alone may move up to this many hexes */
    movement = 3;
    /** a leader evades 1 to this many hexes */
    evadeHexes = 3;
    isLeader = true;
    /** an elephant attacking a lone leader rolls 1 die */
    diceAgainstElephant = 1;

    /** @param {Side} side */
    constructor(side) {
        this.side = side;
    }

    toString() {
        return `${this.side.name} leader`;
    }

    /**
     * Where the leader can move by himself: up to 3 hexes, through friendly units and leaders
     * but not through enemy ones; he cannot end in a hex with another leader.
     * Ending on a friendly unit attaches the leader to it.  A ford stops him.
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {Hex[]}
     */
    validDestinations(fromHex, game) {
        const footing = movementFooting(game, leaderFooting(game, this.side));
        return destinations(walk(fromHex, this.movement, hex => game.neighbors(hex), footing));
    }

    /**
     * Where the leader can evade: 1 to 3 hexes back towards his own side, through friendly
     * units and leaders, not ending on another leader.  Leader Escape through enemy units is
     * not implemented: enemy units and leaders block the evasion path.
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {{hexes: Hex[], canLeaveMap: boolean}} canLeaveMap: a path leads off the map on his own side
     */
    evadeDestinations(fromHex, game) {
        let canLeaveMap = false;
        // the walk asks for the neighbors of each hex from which the leader can still take a step
        const neighbors = hex => {
            canLeaveMap ||= game.isOnHomeEdge(hex, this.side);
            return game.homewardNeighbors(hex, this.side);
        };
        const hexes = destinations(walk(fromHex, this.evadeHexes, neighbors, leaderFooting(game, this.side)));
        return { hexes, canLeaveMap };
    }

    toJSON() {
        return this.toString();
    }
}
