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
     * Ending on a friendly unit attaches the leader to it.
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {Hex[]}
     */
    validDestinations(fromHex, game) {
        const isPassable = hex => {
            const unit = game.unitAt(hex);
            if (unit && unit.side !== this.side) return false;
            const leader = game.leaderAt(hex);
            return !leader || leader.side === this.side;
        };
        const visited = new Set([fromHex]);
        const result = [];
        let seed = [fromHex];
        for (let i = 0; i < this.movement; i++) {
            const newSeed = [];
            for (const hex of seed) {
                for (const next of game.neighbors(hex)) {
                    if (visited.has(next) || !isPassable(next)) continue;
                    visited.add(next);
                    newSeed.push(next);
                    if (!game.leaderAt(next)) result.push(next);
                }
            }
            seed = newSeed;
        }
        return result;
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
        const back = this.side === game.scenario.sideNorth ?
            hex => hex.northernNeighbors : hex => hex.southernNeighbors;
        const isPassable = hex => {
            const unit = game.unitAt(hex);
            if (unit && unit.side !== this.side) return false;
            const leader = game.leaderAt(hex);
            return !leader || leader.side === this.side;
        };
        const result = new Set();
        let canLeaveMap = false;
        let seed = [fromHex];
        for (let i = 0; i < this.evadeHexes; i++) {
            const newSeed = new Set();
            for (const hex of seed) {
                for (const next of back(hex)) {
                    if (game.subtractOffMap([next]).length === 0) {
                        canLeaveMap = true;
                    } else if (isPassable(next)) {
                        newSeed.add(next);
                        if (!game.leaderAt(next)) result.add(next);
                    }
                }
            }
            seed = Array.from(newSeed);
        }
        return { hexes: Array.from(result), canLeaveMap };
    }

    toJSON() {
        return this.toString();
    }
}
