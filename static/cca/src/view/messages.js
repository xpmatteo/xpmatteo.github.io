import { BattleBackEvent, DamageEvent } from "../model/events.js";

/**
 * A line of the log panel, the event it tells, and which of the event's rolls it tells (0 unless
 * it is a re-roll of an elephant)
 * @typedef {{text: string, event: GameEvent|string, roll: number}} MessageLine
 */

/**
 * The lines the log panel shows for some events.  An attack has a line for each roll: the first
 * one, then every re-roll of an elephant.  A battle back is followed by the damage it makes: the
 * two are told together, since the dice it rolls are in the damage event.
 * @param {(GameEvent|string)[]} events
 * @returns {MessageLine[]}
 */
export function messageLines(events) {
    const lines = [];
    const addAttack = (event, verb) =>
        event.describeRolls(verb).forEach((text, roll) => lines.push({ text, event, roll }));
    for (let i = 0; i < events.length; i++) {
        const event = events[i];
        const next = events[i + 1];
        if (event instanceof BattleBackEvent && next instanceof DamageEvent) {
            addAttack(next, "battles back against");
            i++;
        } else if (event instanceof DamageEvent) {
            addAttack(event, "attacks");
        } else {
            lines.push({ text: event.toString(), event, roll: 0 });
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
