/*
    Controllers for the phases where the human orders units: each click on the map orders or
    unorders a unit or a leader, directly in the game; the End phase button ends the phase.
    A click on the current card takes it back into the hand.  See index.js.
 */

/**
 * The hilighted hexes are those that the phase may order next
 */
class OrderController {
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        return this.phase.orderableHexes(interactiveGame.toGame());
    }

    /**
     * @param {Hex} hex
     * @param {InteractiveGame|Game} interactiveGame
     * @returns {undefined} ordering is not a command
     */
    onClick(hex, interactiveGame) {
        this.onClickOnMap(hex, interactiveGame.toGame());
        return undefined;
    }

    /**
     * The human may take back the card they played, while ordering
     * @param {InteractiveGame} interactiveGame
     * @returns {Card[]}
     */
    clickableCards(interactiveGame) {
        const game = interactiveGame.toGame();
        return game.currentSide === game.scenario.sideSouth && game.currentCard ? [game.currentCard] : [];
    }

    /**
     * @param {Card} card
     * @param {InteractiveGame} interactiveGame
     * @returns {undefined} taking back the card is not a command
     */
    onCardClick(card, interactiveGame) {
        if (this.clickableCards(interactiveGame).includes(card)) {
            interactiveGame.undoPlayCard();
        }
        return undefined;
    }

    /**
     * @param {Hex} hex
     * @param {Game} game
     */
    onClickOnMap(hex, game) {
        throw new Error("abstract method");
    }
}

/**
 * Each click on a hex moves to the next feasible state among:
 * nothing ordered, unit ordered, unit and its leader ordered, leader only ordered.
 * @param {OrderUnitsPhase} phase
 * @param {Hex} hex
 * @param {Game} game
 */
function toggleOrders(phase, hex, game) {
    const unit = game.unitAt(hex);
    const leader = game.leaderAt(hex);
    const unitOrdered = unit !== undefined && game.isOrdered(unit);
    const leaderOrdered = leader !== undefined && game.isLeaderOrdered(leader);
    const canOrderUnit = unitOrdered || phase.isUnitEligibleAt(game, hex);
    const canOrderLeader = leaderOrdered || phase.isLeaderEligibleAt(game, hex);
    const freeOrders = phase.remainingOrders(game) + (unitOrdered ? 1 : 0) + (leaderOrdered ? 1 : 0);
    const STATES = [[false, false], [true, false], [true, true], [false, true]];
    const current = STATES.findIndex(([u, l]) => u === unitOrdered && l === leaderOrdered);
    for (let i = 1; i <= STATES.length; i++) {
        const [u, l] = STATES[(current + i) % STATES.length];
        if ((u && !canOrderUnit) || (l && !canOrderLeader) || (u ? 1 : 0) + (l ? 1 : 0) > freeOrders) {
            continue;
        }
        if (u !== unitOrdered) u ? game.orderUnit(hex) : game.unorderUnit(hex);
        if (l !== leaderOrdered) l ? game.orderLeader(hex) : game.unorderLeader(hex);
        return;
    }
}

export class OrderUnitsController extends OrderController {
    onClickOnMap(hex, game) {
        toggleOrders(this.phase, hex, game);
    }
}

/** Out Flanked: the click goes to the sub-phase that may order the unit or leader */
export class DoubleOrderUnitsController extends OrderController {
    onClickOnMap(hex, game) {
        const subPhase = this.phase.subPhaseAt(game, hex);
        if (subPhase) {
            toggleOrders(subPhase, hex, game);
        }
    }
}

/**
 * Coordinated Attack: click to order the unit; on a hex with an orderable leader, click
 * again to order the leader instead, and again to order neither.
 */
export class OneUnitInEachController extends OrderController {
    onClickOnMap(hex, game) {
        const unit = game.unitAt(hex);
        const leader = game.leaderAt(hex);
        if (unit && game.isOrdered(unit)) {
            game.unorderUnit(hex);
            if (this.phase.orderableAt(game, hex).leader) game.orderLeader(hex);
        } else if (leader && game.isLeaderOrdered(leader)) {
            game.unorderLeader(hex);
        } else {
            const orderable = this.phase.orderableAt(game, hex);
            if (orderable.unit) game.orderUnit(hex);
            else if (orderable.leader) game.orderLeader(hex);
        }
    }
}

/** Line Command, Double Time: click units adjacent to those already ordered */
export class GroupOrderUnitsController extends OrderController {
    onClickOnMap(hex, game) {
        const unit = game.unitAt(hex);
        if (unit && game.isOrdered(unit)) {
            if (this.phase.canUnorder(game, hex)) {
                game.unorderUnit(hex);
            }
        } else if (this.phase.orderableHexes(game).has(hex)) {
            game.orderUnit(hex);
        }
    }
}

/**
 * Leadership cards.  First click: on a leader's hex designates him; on a unit without a
 * leader orders it as the unit of your choice.  Then click the hexes to add to the leader's
 * group; click an ordered hex to remove it, the leader's hex to start again.
 */
export class LeadershipOrderController extends OrderController {
    onClickOnMap(hex, game) {
        const phase = this.phase;
        const leaderHex = phase.designatedLeaderHex(game);
        if (leaderHex === null) {
            const unit = game.unitAt(hex);
            if (unit && game.isOrdered(unit)) {
                game.unorderUnit(hex);
            } else if (!phase.hasOrdered(game)) {
                if (phase.leaderHexes(game).includes(hex)) {
                    phase.designateLeader(game, hex);
                } else if (unit && unit.side === game.currentSide) {
                    game.orderUnit(hex);
                }
            }
            return;
        }
        if (hex === leaderHex) {
            phase.undesignateLeader(game);
        } else if (phase.isHexOrdered(game, hex)) {
            phase.unorderLinked(game, hex);
        } else if (phase.orderableHexes(game).has(hex)) {
            phase.orderLinked(game, hex);
        }
    }
}

/**
 * Rally, I Am Spartacus: click a hilighted hex to assign it the first die left.  Playing the
 * card cannot be undone after the roll.
 */
export class DiceOrderController {
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        return this.phase.orderableHexes(interactiveGame.toGame());
    }

    onClick(hex, interactiveGame) {
        return this.phase.assignDieCommandAt(interactiveGame.toGame(), hex);
    }
}
