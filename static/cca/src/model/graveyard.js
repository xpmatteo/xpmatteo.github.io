"use strict";

export class Graveyard {
    units = [];
    leaders = [];

    bury(unit) {
        this.units.push(unit);
    }

    buryLeader(leader) {
        this.leaders.push(leader);
    }

    unitsOf(side) {
        return this.units.filter(unit => unit.side === side);
    }

    leadersOf(side) {
        return this.leaders.filter(leader => leader.side === side);
    }

    /** Each unit or leader eliminated is a victory banner for the opponent */
    bannersLostBy(side) {
        return this.unitsOf(side).length + this.leadersOf(side).length;
    }

    clone() {
        const clone = new Graveyard();
        clone.units = this.units.slice();
        clone.leaders = this.leaders.slice();
        return clone;
    }

    toString() {
        if (this.leaders.length === 0) {
            return JSON.stringify(this.units);
        }
        return JSON.stringify(this.units) + JSON.stringify(this.leaders);
    }
}
