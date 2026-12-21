/**
 * Read-only access to the game shown in the browser, from the browser console or from a test
 * harness: type cca.help() in the console.  Nothing here changes the game.
 */

const HELP = `cca.state()    the game now: turn, side, phase, cards, units, leaders, graveyard;
               south.handOrders: the units each card of the hand could order now
cca.log()      every human click and every command so far, with its events (array)
cca.logText()  the same log as text, one line per action; copy it with copy(cca.logText())
cca.aiThinking(true)  print the AI search tree of every decision; false turns it off again
The log restarts when Playout starts a new game.`;

/**
 * @param {InteractiveGame} interactiveGame
 * @returns {Object} a plain, JSON-ready summary of the game
 */
export function describeGame(interactiveGame) {
    const game = interactiveGame.toGame();
    const hexName = hex => `${hex.q},${hex.r}`;
    const cardName = card => card ? card.name : null;
    const units = [];
    game.foreachUnit((unit, hex) => {
        units.push({
            hex: hexName(hex),
            side: unit.side.name,
            unit: unit.toString(),
            acronym: unit.acronym,
            strength: game.unitStrength(unit),
            ordered: game.isOrdered(unit),
            spent: game.isSpent(unit),
        });
    });
    const leaders = [];
    game.foreachLeader((leader, hex) => {
        leaders.push({
            hex: hexName(hex),
            side: leader.side.name,
            attached: game.unitAt(hex) !== undefined,
            ordered: game.isLeaderOrdered(leader),
            spent: game.isLeaderSpent(leader),
        });
    });
    const sideNorth = game.scenario.sideNorth;
    const sideSouth = game.scenario.sideSouth;
    const lost = side => ({
        banners: game.bannersLostBy(side),
        units: game.killedUnitsOfSide(side).map(u => u.toString()),
        leaders: game.killedLeadersOfSide(side).length,
    });
    // Building an order phase is free of side effects: Rally and I Am Spartacus roll only
    // when the card is played.  First Strike is no order, and throws.
    const unitHexesOrderedBy = card => {
        try {
            return card.eligibleUnits(game).map(unit => hexName(game.hexOfUnit(unit)));
        } catch (e) {
            return null;
        }
    };
    const southToPlay = game.currentSide === sideSouth;
    return {
        scenario: game.scenario.constructor.name,
        turn: game.turnCount,
        side: game.currentSide.name,
        phase: game.currentPhaseName,
        info: game.describeCurrentPhase(),
        gameOver: game.isTerminal(),
        pointsToWin: game.pointsToWin,
        currentCard: cardName(game.currentCard),
        playedCard: cardName(game.playedCard),
        south: {
            side: sideSouth.name, hand: [...game.handSouth].map(cardName), lost: lost(sideSouth),
            // for each card of the hand, the hexes of the units it could order now
            handOrders: southToPlay ? [...game.handSouth].map(unitHexesOrderedBy) : null,
        },
        north: { side: sideNorth.name, hand: [...game.handNorth].map(cardName), lost: lost(sideNorth) },
        selectedUnitHex: interactiveGame.selectedUnit() ? hexName(interactiveGame.selectedHex()) : null,
        hilightedHexes: [...interactiveGame.hilightedHexes].map(hexName),
        // the dice the selected unit would roll against each target
        expectedAttacks: interactiveGame.expectedAttacks.map(a => ({ hex: hexName(a.toHex), dice: a.diceCount })),
        units,
        leaders,
    };
}

/**
 * Puts the cca object on window.
 * @param {function(): InteractiveGame} currentGame returns the game on screen now
 * @param {function(boolean)} setAiThinking turns the printing of the AI search on or off
 */
export function installDebugConsole(currentGame, setAiThinking = () => {}) {
    window.cca = {
        state: () => describeGame(currentGame()),
        log: () => currentGame().log.entries,
        logText: () => currentGame().log.toText(),
        aiThinking: (on = true) => { setAiThinking(on); return on; },
        help: () => { console.log(HELP); return HELP; },
    };
}
