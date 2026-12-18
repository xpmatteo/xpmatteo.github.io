import { DARKEN_THE_SKY_CARD } from "../model/cards.js";

/**
 * Leaves out of the cards to play one that would do nothing: Darken the Sky when the side has
 * ranged units, but none has a target.  It only fires and moves nobody.  The search would like it
 * for that: the other cards also lead to bad moves, which lower their average value.
 * @param {Game} game
 * @param {Command[]} commands
 * @returns {Command[]} the commands worth considering; all of them if none would be left
 */
export function withoutWastedCards(game, commands) {
    const isDarkenTheSky = command => command.card === DARKEN_THE_SKY_CARD;
    if (!commands.some(isDarkenTheSky) || canFire(game)) return commands;
    const others = commands.filter(command => !isDarkenTheSky(command));
    return others.length > 0 ? others : commands;
}

/** @returns {boolean} true if a ranged unit has a target; also if there are no ranged units, when
 * the card orders any unit */
function canFire(game) {
    let rangedUnits = 0;
    let targets = 0;
    game.foreachUnitOfSide(game.currentSide, (unit, hex) => {
        if (unit.isRanged()) {
            rangedUnits++;
            targets += unit.validRangedCombatTargets(hex, game).length
                + unit.validRangedCombatLeaderTargets(hex, game).length;
        }
    });
    return rangedUnits === 0 || targets > 0;
}
