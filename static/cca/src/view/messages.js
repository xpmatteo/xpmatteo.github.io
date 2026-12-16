import { BattleBackEvent, DamageEvent } from "../model/events.js";

/**
 * The lines the log panel shows for some events.  A battle back is followed by the damage it
 * makes: the two become one line, since the dice it rolls are in the damage line.
 * @param {(GameEvent|string)[]} events
 * @returns {string[]}
 */
export function messageLines(events) {
    const lines = [];
    for (let i = 0; i < events.length; i++) {
        const event = events[i];
        const next = events[i + 1];
        if (event instanceof BattleBackEvent && next instanceof DamageEvent) {
            lines.push(next.describe("battles back against"));
            i++;
        } else {
            lines.push(event.toString());
        }
    }
    return lines;
}

/**
 * The units and leaders ordered this turn, so that the player sees also those the card
 * ordered by itself, when there was no choice to make.  The side's name is left out.
 * @param {Game} game
 * @returns {string} empty if nothing is ordered
 */
export function orderedPiecesLine(game) {
    const describe = (piece, hex) => `${piece.toString().replace(`${piece.side.name} `, "")} ${hex}`;
    const pieces = [
        ...game.orderedUnits.map(unit => describe(unit, game.hexOfUnit(unit))),
        ...game.orderedLeaders.map(leader => describe(leader, game.hexOfLeader(leader))),
    ];
    if (pieces.length === 0) return "";
    return `Ordered: ${pieces.join(", ")}`;
}
