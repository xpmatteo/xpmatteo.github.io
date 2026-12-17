import { MAP_CENTER, MAP_EAST, MAP_WEST } from "./board.js";
import { RESULT_HEAVY, RESULT_LIGHT, RESULT_MEDIUM } from "./dice.js";
import { BattlePhase } from "./phases/BattlePhase.js";
import { FirePhase } from "./phases/fire_phase.js";
import { GroupOrderUnitsPhase, spansAtMostTwoSections } from "./phases/group_order_units_phase.js";
import { LeadershipOrderPhase } from "./phases/leadership_order_phase.js";
import { DiceOrderPhase, RALLY_RULES, SPARTACUS_RULES } from "./phases/dice_order_phase.js";
import { MovementPhase } from "./phases/MovementPhase.js";
import { DoubleOrderUnitsPhase, OneUnitInEachOrderPhase, OrderUnitsPhase } from "./phases/order_units_phase.js";

/*
    Cards are used to order units during the order phase.
    They determine the structure of the turn.
    Most turns will have a MovementPhase followed by a BattlePhase, but some cards
    have different turn structures.

    Cards are stateless and immutable.
*/

/** The rules text of each card, from the rulebook, by card name */
const CARD_TEXTS = {
    "Order Two Units Left": "Issue an order to two units and/or leaders in the left section.",
    "Order Two Units Center": "Issue an order to two units and/or leaders in the center section.",
    "Order Two Units Right": "Issue an order to two units and/or leaders in the right section.",
    "Order Three Units Left": "Issue an order to three units and/or leaders in the left section.",
    "Order Three Units Center": "Issue an order to three units and/or leaders in the center section.",
    "Order Three Units Right": "Issue an order to three units and/or leaders in the right section.",
    "Order Four Units Left": "Issue an order to four units and/or leaders in the left section.",
    "Order Four Units Center": "Issue an order to four units and/or leaders in the center section.",
    "Order Four Units Right": "Issue an order to four units and/or leaders in the right section.",
    "Coordinated Attack": "Issue orders to one unit and/or leader in each section.",
    "Out Flanked": "Issue an order to two units and/or leaders in the left section and two units or leaders " +
        "in the right section.",
    "Order Light Troops": "Issue orders to a number of light foot and light mounted units less than or equal " +
        "to your Command. Light foot units, including auxilia, may move through a friendly unit. " +
        "If you do not have any light units, you may order 1 unit of your choice.",
    "Order Medium Troops": "Issue orders to a number of medium foot and medium mounted units less than or " +
        "equal to your Command. If you do not have any medium units, you may order 1 unit of your choice.",
    "Order Heavy Troops": "Issue orders to a number of heavy foot and heavy mounted units less than or equal " +
        "to your Command. If you do not have any heavy units, you may order 1 unit of your choice.",
    "Order Mounted": "Issue orders to a number of mounted units and/or leaders less than or equal to your " +
        "Command. If you do not have any mounted units, you may order 1 unit of your choice.",
    "Leadership Any Section": "Issue orders to units under one leader's command (leader's hex and 3 adjacent " +
        "linked hexes) or order one unit of your choice.",
    "Inspired Left Leadership": "Issue orders to units under one leader's command in the left section " +
        "(leader's hex and 4 adjacent linked hexes) or order one unit of your choice.",
    "Inspired Center Leadership": "Issue orders to units under one leader's command in the center section " +
        "(leader's hex and 4 adjacent linked hexes) or order one unit of your choice.",
    "Inspired Right Leadership": "Issue orders to units under one leader's command in the right section " +
        "(leader's hex and 4 adjacent linked hexes) or order one unit of your choice.",
    "Clash of Shields": "Order all units adjacent to the enemy. Units battle with 2 additional dice in Close " +
        "Combat. Units may not move before Close Combat but may Momentum Advance after successful Close " +
        "Combat. If eligible for bonus Close Combat, units battle with normal number of battle dice. " +
        "Ordered units may not have Ranged Combat.",
    "Double Time": "Order 4 or fewer foot units in a group (units in adjacent linked hexes that may span two " +
        "sections). Each ordered unit (except war machines) may move two hexes and still engage in Close " +
        "Combat. Warrior units may move 2 or 3 hexes, but must engage in Close Combat after doing so. " +
        "Ordered units may not have Ranged Combat. If you do not have any foot units, order 1 unit of " +
        "your choice.",
    "First Strike": "Play this card after opponent declares a Close Combat, but before the dice roll. " +
        "Your defending unit will battle first. If opponent's unit is neither eliminated nor retreats, it " +
        "may Battle as originally ordered. At the end of the turn, you draw your new Command card first. " +
        "Regardless of the outcome of your First Strike, your unit is not eligible to Battle Back.",
    "Counter Attack": "Issue the same order that your opponent just played. When countering Section cards " +
        "and Inspired Leadership cards, the right section becomes left, the left section becomes right. " +
        "When countering Leadership Any Section, your orders must be in the same section your opponent " +
        "chose. You cannot use Counter Attack on a First Strike card.",
    "Darken the Sky": "All ranged weapon units may fire twice. No movement, only fire. Each Ranged Combat " +
        "is resolved separately. If you do not have any units with ranged weapons, order 1 unit of your " +
        "choice.",
    "I Am Spartacus": "Roll dice equal to Command. For each unit symbol rolled, one unit of this type is " +
        "ordered. A leader symbol orders any unit or leader. Units may be ordered in any section. Ordered " +
        "units battle with 1 additional die this turn. Reshuffle Deck & Discards!",
    "Line Command": "Order a group of foot units. The group must be in adjacent linked hexes (which may span " +
        "two or three sections). Each unit may move no more than one hex and then engage in Ranged Fire or " +
        "Close Combat if eligible. Units may Momentum Advance after successful Close Combat and may be " +
        "eligible for bonus Close Combat. If you do not have any foot units, order 1 unit of your choice. " +
        "Ordered units do not have to move to engage in combat.",
    "Move Fire Move": "Order light foot and light mounted units equal to Command. Units may move, fire and " +
        "move again. All units moving first must do so before any fire. After all Ranged Combat, units may " +
        "move again. Ordered units may not Close Combat. No Ranged Combat after second move. Light foot " +
        "units, including auxilia, may move through a friendly unit when moving two hexes. If you do not " +
        "have any light units, order 1 unit of your choice.",
    "Mounted Charge": "Order mounted units equal to Command. Units battle with 1 additional die in Close " +
        "Combat, including any bonus Close Combat. Heavy units may move three hexes and still battle. " +
        "Ordered units may not have ranged combat. If you do not have any mounted units, order 1 unit of " +
        "your choice.",
    "Rally": "Roll dice equal to Command. For each unit type or leader symbol rolled, one unit of the " +
        "appropriate type in or adjacent to a leader's hex is rallied (replace a block in the under strength " +
        "unit). Rallied units are ordered and may move and battle. Elephant and chariot units may not be " +
        "rallied. If you do not have any leaders, issue an order to 1 unit of your choice.",
};

export class Card {
    /** @type {string} */
    name;

    /**
     * The rules text, looked up by name so that copies of a card keep it
     * @returns {string|undefined}
     */
    get text() {
        return CARD_TEXTS[this.name];
    }

    /**
     * 100 - 199: left cards
     * 200 - 299: center cards
     * 300 - 399: right cards
     * 400 - 449: troop cards
     * 450 - 499: leadership cards
     * 500 - 599: tactic cards
     * @type {number}
     */
    order= 0;

    /**
     * The phases that follow the order phase.  Most cards move then battle;
     * cards that forbid movement before combat only battle.
     * @param {Game} game
     * @returns {Phase[]}
     */
    phases(game) {
        if (this.usesFallbackOrder(game)) {
            return basicPhases();
        }
        return this.regularPhases(game);
    }

    /**
     * The phases when the card is not reduced to its fallback order
     * @param {Game} game
     * @returns {Phase[]}
     */
    regularPhases(game) {
        if (!this.allowsMovementBeforeCombat) {
            return [new BattlePhase()];
        }
        return basicPhases();
    }

    /**
     * Cards that read "If you do not have any X units, you may order 1 unit of your choice"
     * return here the test for X units; the others return null.
     * @returns {((unit: Unit, game: Game, hex: Hex) => boolean)|null}
     */
    get fallbackEligibility() {
        return null;
    }

    /**
     * @param {Game} game
     * @returns {boolean} true if the current side has no X units (see fallbackEligibility),
     *   so the card orders 1 unit of the player's choice, with a basic order
     */
    usesFallbackOrder(game) {
        const isEligible = this.fallbackEligibility;
        if (!isEligible) {
            return false;
        }
        let found = false;
        game.foreachUnit((unit, hex) => {
            if (!found && unit.side === game.currentSide && isEligible(unit, game, hex)) {
                found = true;
            }
        });
        return !found;
    }

    // ---- Hooks read by the movement and combat rules, for ordered units ----
    // Defaults are the basic rules; tactic cards override them.
    // Getters, rather than fields, so that the cards defined as object literals inherit them.

    /** @returns {boolean} false if the ordered units may not move before close combat */
    get allowsMovementBeforeCombat() {
        return true;
    }

    /** @returns {boolean} true if light foot units may move through friendly units */
    get allowsLightFootMovementThroughFriendlies() {
        return false;
    }

    /**
     * @param {Unit} unit an ordered unit
     * @param {Game} game
     * @returns {number} the maximum number of hexes the unit may move
     */
    movementAllowance(unit, game) {
        return unit.movement;
    }

    /**
     * @param {Unit} unit an ordered unit
     * @param {Game} game
     * @returns {number} the maximum number of hexes the unit may move and still battle, not
     *   counting a charge (the unit adds its chargeAllowance)
     */
    battleMovementAllowance(unit, game) {
        return unit.battleMovement;
    }

    /**
     * Warriors may move further than their movement allowance if the last hex takes them
     * adjacent to an enemy unit.  The charge adds to the movement the card allows: a card that
     * changes the movement of foot units changes the charge too.
     * @param {Unit} unit an ordered unit
     * @param {Game} game
     * @returns {number} the hexes the unit may add to its movement allowance to charge
     */
    chargeAllowance(unit, game) {
        return unit.chargeMovement;
    }

    /**
     * @param {Unit} unit an ordered unit attacking in close combat
     * @param {Game} game
     * @param {boolean} isBonusCloseCombat true for a bonus close combat after a momentum advance
     * @returns {number} the dice the unit rolls in addition to its normal dice
     */
    closeCombatBonusDice(unit, game, isBonusCloseCombat) {
        return 0;
    }

    /**
     * @param {Unit} unit an ordered unit
     * @param {Game} game
     * @returns {boolean} false if the unit may not have ranged combat
     */
    allowsRangedCombat(unit, game) {
        return true;
    }

    toString() {
        return this.name;
    }

    /**
     * @param {Game} game
     * @returns {Phase} the phase where the player chooses the units to order
     */
    orderPhase(game) {
        if (this.usesFallbackOrder(game)) {
            return new OrderUnitsPhase(1, eligibleAnyUnit);
        }
        return this.regularOrderPhase(game);
    }

    /**
     * The order phase when the card is not reduced to its fallback order
     * @param {Game} game
     * @returns {Phase}
     */
    regularOrderPhase(game) {
        throw new Error("Must be implemented by subclass");
    }

    eligibleUnits(game) {
        return this.orderPhase(game).__eligibleUnits(game);
    }

    /**
     * The card whose order is executed when this card is played; game.playCard puts it in
     * game.currentCard, so the card hooks see it.  Only Counter Attack differs from this.
     * @param {Game} game
     * @returns {Card}
     */
    resolvedCard(game) {
        return this;
    }

    /**
     * The card the opponent executes when it plays Counter Attack against this one, or
     * null if this card cannot be countered.  Section cards swap left and right, because
     * the two players face each other.  The card is taken from game.currentCard at the end
     * of the turn, so a card whose counter depends on choices made during the turn (e.g.
     * the section chosen with Leadership Any Section) should put in game.currentCard a card
     * object that remembers those choices, and return it (or its mirror) from here.
     * @param {Game} game
     * @returns {Card|null}
     */
    counterAttackVersion(game) {
        return this;
    }

    /**
     * True for the cards that roll dice when played (Rally, I Am Spartacus, and Counter
     * Attack, which may copy them): playing them is not deterministic
     * @returns {boolean}
     */
    get rollsDice() {
        return false;
    }

    /**
     * True for I Am Spartacus: the deck and the discards are reshuffled before drawing
     * @returns {boolean}
     */
    get reshufflesDeck() {
        return false;
    }

    /**
     * @param {Unit} unit an ordered unit in ranged combat
     * @param {Game} game
     * @returns {number} the dice the unit rolls in addition to its normal dice
     */
    rangedCombatBonusDice(unit, game) {
        return 0;
    }

    /** Reactive cards like First Strike are played in the opponent's turn only */
    canBePlayedInOwnTurn() {
        return true;
    }

    /**
     * True for the cards with the helmet symbol (section cards, Order Mounted, I Am Spartacus):
     * an attached leader may be ordered to detach from his unit and move by himself, for one order.
     * The order phase of a card decides which leaders may be ordered (see OrderUnitsPhase).
     * @returns {boolean}
     */
    get allowsLeaderDetach() {
        return false;
    }
}

function anyLeader(leader, game, hex) {
    return true;
}

function basicPhases() {
    return [
        new MovementPhase(),
        new BattlePhase(),
    ];
}

function eligibleAnyUnit(unit, game) {
    return true;
}

function eligibleByWeight(weight) {
    return (unit, game) => unit.weight === weight;
}

class OrderHeavyTroopsCard extends Card {
    name = "Order Heavy Troops";
    url = "images/cards/Order Heavy Troops.gif";
    order = 400;
    get fallbackEligibility() { return eligibleByWeight(RESULT_HEAVY); }
    regularOrderPhase(game) { return new OrderUnitsPhase(game.commandSize(), eligibleByWeight(RESULT_HEAVY)); }
}
export const ORDER_HEAVY_TROOPS_CARD = new OrderHeavyTroopsCard();

class OrderMediumTroopsCard extends Card {
    name = "Order Medium Troops";
    url = "images/cards/Order Medium Troops.gif";
    order = 401;
    get fallbackEligibility() { return eligibleByWeight(RESULT_MEDIUM); }
    regularOrderPhase(game) { return new OrderUnitsPhase(game.commandSize(), eligibleByWeight(RESULT_MEDIUM)); }
}
export const ORDER_MEDIUM_TROOPS_CARD = new OrderMediumTroopsCard();

class OrderLightTroopsCard extends Card {
    name = "Order Light Troops";
    url = "images/cards/Order Light Troops.gif";
    allowsLightFootMovementThroughFriendlies = true;
    order = 402;
    get fallbackEligibility() { return eligibleByWeight(RESULT_LIGHT); }
    regularOrderPhase(game) { return new OrderUnitsPhase(game.commandSize(), eligibleByWeight(RESULT_LIGHT)); }
}
export const ORDER_LIGHT_TROOPS_CARD = new OrderLightTroopsCard();

export const ORDER_MOUNTED_CARD = {
    name: "Order Mounted",
    url: "images/cards/Order Mounted.gif",
    order: 403,
    allowsLeaderDetach: true,
    get fallbackEligibility() { return eligibleIfMounted; },
    regularOrderPhase(game) { return new OrderUnitsPhase(game.commandSize(), eligibleIfMounted, anyLeader); },
    __proto__: Card.prototype,
}

/**
 * @param {Unit} unit
 * @param {Game} game
 */
function eligibleIfLeft(unit, game, hex = game.hexOfUnit(unit)) {
    if (unit.side === game.sideNorth) {
        return MAP_EAST.has(hex);
    }
    return MAP_WEST.has(hex);
}

/**
 * @param {Unit} unit
 * @param {Game} game
 */
function eligibleIfRight(unit, game, hex = game.hexOfUnit(unit)) {
    if (unit.side === game.sideNorth) {
        return MAP_WEST.has(hex);
    }
    return MAP_EAST.has(hex);
}

/**
 * @param {Unit} unit
 * @param {Game} game
 */
function eligibleIfCenter(unit, game, hex = game.hexOfUnit(unit)) {
    return MAP_CENTER.has(hex);
}

/**
 * @param {Unit} unit
 * @param {Game} game
 */
function eligibleIfRanged(unit, game) {
    return unit.isRanged();
}

/**
 * @param {Unit} unit
 * @param {Game} game
 */
function eligibleIfMounted(unit, game) {
    return unit.isMountedUnit();
}

export const ORDER_4_LEFT_CARD = {
    name: "Order Four Units Left",
    url: "images/cards/Order 4 Left.gif",
    order: 100,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(4, eligibleIfLeft, eligibleIfLeft); },
    counterAttackVersion(game) { return ORDER_4_RIGHT_CARD; },
    __proto__: Card.prototype,
};

export const ORDER_3_LEFT_CARD = {
    name: "Order Three Units Left",
    url: "images/cards/Order 3 Left.gif",
    order: 101,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(3, eligibleIfLeft, eligibleIfLeft); },
    counterAttackVersion(game) { return ORDER_3_RIGHT_CARD; },
    __proto__: Card.prototype,
};

export const ORDER_2_LEFT_CARD = {
    name: "Order Two Units Left",
    url: "images/cards/Order 2 Left.gif",
    order: 102,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(2, eligibleIfLeft, eligibleIfLeft); },
    counterAttackVersion(game) { return ORDER_2_RIGHT_CARD; },
    __proto__: Card.prototype,
};

export const ORDER_4_RIGHT_CARD = {
    name: "Order Four Units Right",
    url: "images/cards/Order 4 Right.gif",
    order: 300,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(4, eligibleIfRight, eligibleIfRight); },
    counterAttackVersion(game) { return ORDER_4_LEFT_CARD; },
    __proto__: Card.prototype,
};

export const ORDER_3_RIGHT_CARD = {
    name: "Order Three Units Right",
    url: "images/cards/Order 3 Right.gif",
    order: 301,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(3, eligibleIfRight, eligibleIfRight); },
    counterAttackVersion(game) { return ORDER_3_LEFT_CARD; },
    __proto__: Card.prototype,
};

export const ORDER_2_RIGHT_CARD = {
    name: "Order Two Units Right",
    url: "images/cards/Order 2 Right.gif",
    order: 302,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(2, eligibleIfRight, eligibleIfRight); },
    counterAttackVersion(game) { return ORDER_2_LEFT_CARD; },
    __proto__: Card.prototype,
};

export const ORDER_4_CENTER_CARD = {
    name: "Order Four Units Center",
    url: "images/cards/Order 4 Center.gif",
    order: 200,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(4, eligibleIfCenter, eligibleIfCenter); },
    __proto__: Card.prototype,
};

export const ORDER_3_CENTER_CARD = {
    name: "Order Three Units Center",
    url: "images/cards/Order 3 Center.gif",
    order: 201,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(3, eligibleIfCenter, eligibleIfCenter); },
    __proto__: Card.prototype,
};

export const ORDER_2_CENTER_CARD = {
    name: "Order Two Units Center",
    url: "images/cards/Order 2 Center.gif",
    order: 202,
    allowsLeaderDetach: true,
    orderPhase(game) { return new OrderUnitsPhase(2, eligibleIfCenter, eligibleIfCenter); },
    __proto__: Card.prototype,
};

export const OUT_FLANKED_CARD = {
    name: "Out Flanked",
    url: "images/cards/Out Flanked.gif",
    order: 350,
    allowsLeaderDetach: true,
    orderPhase(game) {
        return new DoubleOrderUnitsPhase(
            new OrderUnitsPhase(2, eligibleIfLeft, eligibleIfLeft),
            new OrderUnitsPhase(2, eligibleIfRight, eligibleIfRight)
        );
    },
    __proto__: Card.prototype,
};

export const COORDINATED_ATTACK_CARD = {
    name: "Coordinated Attack",
    url: "images/cards/Coordinated Attack.gif",
    order: 351,
    allowsLeaderDetach: true,
    orderPhase(game) {
        return new OneUnitInEachOrderPhase([eligibleIfLeft, eligibleIfCenter, eligibleIfRight], true);
    },
    __proto__: Card.prototype,
};

class MoveFireMoveCard extends Card {
    name = "Move Fire Move";
    url = "images/cards/Move-Fire-Move.gif";
    allowsLightFootMovementThroughFriendlies = true;
    order = 510;
    get fallbackEligibility() { return eligibleByWeight(RESULT_LIGHT); }
    regularOrderPhase(game) { return new OrderUnitsPhase(game.commandSize(), eligibleByWeight(RESULT_LIGHT)); }
    regularPhases(game) {
        return [
            new MovementPhase("1st movement"),
            new FirePhase("fire"),
            new MovementPhase("2nd movement"),
        ];
    }
}
export const MOVE_FIRE_MOVE_CARD = new MoveFireMoveCard();

/**
 * @param {Unit} unit
 * @returns {boolean}
 */
function isHeavyMounted(unit) {
    return unit.isMountedUnit() && unit.weight === RESULT_HEAVY;
}

/**
 * @param {Unit} unit
 * @param {Game} game
 * @param {Hex} hex
 */
function eligibleIfAdjacentToEnemy(unit, game, hex = game.hexOfUnit(unit)) {
    return hex !== undefined && unit.hasAdjacentEnemies(hex, game);
}

class MountedChargeCard extends Card {
    name = "Mounted Charge";
    url = "images/cards/Mounted Charge.gif";
    order = 520;
    get fallbackEligibility() { return eligibleIfMounted; }
    regularOrderPhase(game) { return new OrderUnitsPhase(game.commandSize(), eligibleIfMounted); }

    /** Heavy mounted units may move three hexes and still battle */
    movementAllowance(unit, game) {
        return isHeavyMounted(unit) ? Math.max(3, unit.movement) : unit.movement;
    }

    battleMovementAllowance(unit, game) {
        return isHeavyMounted(unit) ? Math.max(3, unit.battleMovement) : unit.battleMovement;
    }

    /** One additional die in close combat, including any bonus close combat */
    closeCombatBonusDice(unit, game, isBonusCloseCombat) {
        return unit.isMountedUnit() ? 1 : 0;
    }

    allowsRangedCombat(unit, game) {
        return !unit.isMountedUnit();
    }
}
export const MOUNTED_CHARGE_CARD = new MountedChargeCard();

class ClashOfShieldsCard extends Card {
    name = "Clash of Shields";
    url = "images/cards/Clash of Shields.gif";
    order = 521;
    allowsMovementBeforeCombat = false;

    /** All units adjacent to the enemy when the card is played */
    regularOrderPhase(game) { return new OrderUnitsPhase(100, eligibleIfAdjacentToEnemy); }

    /** Two additional dice in close combat; bonus close combat with the normal dice */
    closeCombatBonusDice(unit, game, isBonusCloseCombat) {
        return isBonusCloseCombat ? 0 : 2;
    }

    allowsRangedCombat(unit, game) {
        return false;
    }
}
export const CLASH_OF_SHIELDS_CARD = new ClashOfShieldsCard();

/**
 * @param {Unit} unit
 * @param {Game} game
 */
function eligibleIfFoot(unit, game) {
    return unit.isFootUnit();
}

/*
    Double Time: order 4 or fewer foot units in a group spanning at most two sections.
    Each ordered unit may move two hexes and still close combat; light foot units gain no
    movement (they already move two), but auxilia may now battle after moving two.
    Warriors may move 2 hexes, or charge 3 (the default charge allowance adds one hex to the
    two), and must then close combat, like any unit that can (see BattlePhase).
    Not implemented, as we do not have them yet: war machines gain nothing.
 */
class DoubleTimeCard extends Card {
    name = "Double Time";
    url = "images/cards/Double Time.gif";
    order = 522;
    get fallbackEligibility() { return eligibleIfFoot; }
    regularOrderPhase(game) { return new GroupOrderUnitsPhase(4, eligibleIfFoot, spansAtMostTwoSections); }

    movementAllowance(unit, game) {
        return unit.isFootUnit() ? Math.max(2, unit.movement) : unit.movement;
    }

    battleMovementAllowance(unit, game) {
        return unit.isFootUnit() ? Math.max(2, unit.battleMovement) : unit.battleMovement;
    }

    allowsRangedCombat(unit, game) {
        return !unit.isFootUnit();
    }
}
export const DOUBLE_TIME_CARD = new DoubleTimeCard();

/*
    Line Command: order a group of foot units in adjacent linked hexes, in any sections.
    Each unit may move no more than one hex, then fire or close combat: warriors cannot charge.
 */
class LineCommandCard extends Card {
    name = "Line Command";
    url = "images/cards/Line Command.gif";
    order = 523;
    get fallbackEligibility() { return eligibleIfFoot; }
    regularOrderPhase(game) { return new GroupOrderUnitsPhase(Infinity, eligibleIfFoot); }

    movementAllowance(unit, game) {
        return unit.isFootUnit() ? Math.min(1, unit.movement) : unit.movement;
    }

    chargeAllowance(unit, game) {
        return unit.isFootUnit() ? 0 : unit.chargeMovement;
    }
}
export const LINE_COMMAND_CARD = new LineCommandCard();

export const DARKEN_THE_SKY_CARD = {
    name: "Darken the Sky",
    url: "images/cards/Darken the Sky.gif",
    order: 510,
    get fallbackEligibility() { return eligibleIfRanged; },
    regularOrderPhase(game) { return new OrderUnitsPhase(100, eligibleIfRanged); },
    regularPhases(game) {
        return [
            new FirePhase("1st fire"),
            new FirePhase("2nd fire"),
        ];
    },
    __proto__: Card.prototype
};

/**
 * Counter Attack: issue the same order that the opponent just played (section cards
 * mirrored).  When there is nothing to counter (the opponent has not played yet, or played
 * an unresolved Counter Attack) it orders no unit, so PlayCardPhase offers it only as a
 * last resort.
 */
class CounterAttackCard extends Card {
    name = "Counter Attack";
    url = "images/cards/Counter Attack.gif";
    order = 520;

    /** It may copy Rally or I Am Spartacus */
    get rollsDice() {
        return true;
    }

    resolvedCard(game) {
        const countered = game.lastCardPlayedBy(game.opposingSide(game.currentSide));
        const card = countered ? countered.counterAttackVersion(game) : null;
        return card || this;
    }

    orderPhase(game) {
        const card = this.resolvedCard(game);
        if (card !== this) {
            return card.orderPhase(game);
        }
        return new OrderUnitsPhase(0, () => false);
    }

    phases(game) {
        const card = this.resolvedCard(game);
        return card !== this ? card.phases(game) : super.phases(game);
    }

    /** Only an unresolved Counter Attack, which ordered nothing, gets here */
    counterAttackVersion(game) {
        return null;
    }
}
export const COUNTER_ATTACK_CARD = new CounterAttackCard();

/**
 * First Strike: played by the defender after the opponent declares a Close Combat and
 * before the dice roll.  See FirstStrikePhase and FirstStrikeCommand.
 */
class FirstStrikeCard extends Card {
    name = "First Strike";
    url = "images/cards/First Strike.gif";
    order = 530;

    orderPhase(game) {
        throw new Error("First Strike is not played as an order");
    }

    counterAttackVersion(game) {
        return null;
    }

    canBePlayedInOwnTurn() {
        return false;
    }
}
export const FIRST_STRIKE_CARD = new FirstStrikeCard();

/**
 * @param {Side} side
 * @param {Game} game
 * @returns {Set<Hex>} the hexes of the side's left section
 */
function leftArea(side, game) {
    return side === game.sideNorth ? MAP_EAST : MAP_WEST;
}

/**
 * @param {Side} side
 * @param {Game} game
 * @returns {Set<Hex>} the hexes of the side's right section
 */
function rightArea(side, game) {
    return side === game.sideNorth ? MAP_WEST : MAP_EAST;
}

/*
    Leadership cards: order a leader, the unit he is attached to, and units or leaders in N
    adjacent linked hexes (see LeadershipOrderPhase); or order one unit of your choice.
    A leader may not detach.  The Inspired cards require the leader to be in one section (a
    border hex belongs to both); the linked units may be in any section.

    When a leader is designated, game.currentCard becomes a copy of the card that remembers
    his hex (withLeader).  For Leadership Any Section the copy also remembers the sections of
    the leader's hex: a Counter Attack must designate its leader in the same section, so its
    counterAttackVersion is a Leadership card restricted to that section.
 */
export class LeadershipCard extends Card {
    /**
     * @param {string} name
     * @param {string} url
     * @param {number} order
     * @param {number} linkedHexes
     * @param {"left"|"center"|"right"|null} section the section relative to the player, null for any
     * @param {Set<Hex>[]|null} areas for a countered Leadership Any Section: the areas of the map
     *   the leader must be in, whichever side plays
     * @param {Hex|null} designatedLeaderHex
     * @param {LeadershipCard|null} base the card in the deck this one copies
     * @param {Set<Hex>[]|null} chosenAreas for Leadership Any Section, the sections of the
     *   designated leader's hex, which a Counter Attack must order in
     */
    constructor(name, url, order, linkedHexes, section, areas = null, designatedLeaderHex = null, base = null,
                chosenAreas = null) {
        super();
        this.name = name;
        this.url = url;
        this.order = order;
        this.linkedHexes = linkedHexes;
        this.section = section;
        this.areas = areas;
        this.designatedLeaderHex = designatedLeaderHex;
        this.base = base;
        this.chosenAreas = chosenAreas;
    }

    orderPhase(game) {
        return new LeadershipOrderPhase(this.linkedHexes);
    }

    /**
     * @param {Game} game
     * @returns {Set<Hex>[]|null} the areas the leader must be in, null for anywhere
     */
    sectionAreas(game) {
        if (this.areas) {
            return this.areas;
        }
        switch (this.section) {
            case "left": return [leftArea(game.currentSide, game)];
            case "right": return [rightArea(game.currentSide, game)];
            case "center": return [MAP_CENTER];
            default: return null;
        }
    }

    /**
     * @param {Hex} hex the hex of the designated leader
     * @param {Game} game
     * @returns {LeadershipCard} a copy that remembers the leader and the section chosen
     */
    withLeader(hex, game) {
        const base = this.base || this;
        const chosenAreas = this.section === null
            ? this.areas || [MAP_WEST, MAP_CENTER, MAP_EAST].filter(area => area.has(hex))
            : null;
        return new LeadershipCard(this.name, this.url, this.order, this.linkedHexes, this.section, this.areas, hex, base,
            chosenAreas);
    }

    /** @returns {LeadershipCard} the card before designating a leader */
    withoutLeader() {
        return this.base || this;
    }

    counterAttackVersion(game) {
        switch (this.section) {
            case "left": return INSPIRED_RIGHT_LEADERSHIP_CARD;
            case "right": return INSPIRED_LEFT_LEADERSHIP_CARD;
            case "center": return INSPIRED_CENTER_LEADERSHIP_CARD;
        }
        const areas = this.chosenAreas || this.areas;
        if (areas === null) {
            return LEADERSHIP_ANY_SECTION_CARD;
        }
        return new LeadershipCard(this.name, this.url, this.order, this.linkedHexes, null, areas);
    }
}

export const LEADERSHIP_ANY_SECTION_CARD = new LeadershipCard(
    "Leadership Any Section", "images/cards/Leadership Any Section.gif", 450, 3, null);
export const INSPIRED_LEFT_LEADERSHIP_CARD = new LeadershipCard(
    "Inspired Left Leadership", "images/cards/Inspired Left Leadership.gif", 451, 4, "left");
export const INSPIRED_CENTER_LEADERSHIP_CARD = new LeadershipCard(
    "Inspired Center Leadership", "images/cards/Inspired Center Leadership.gif", 452, 4, "center");
export const INSPIRED_RIGHT_LEADERSHIP_CARD = new LeadershipCard(
    "Inspired Right Leadership", "images/cards/Inspired Right Leadership.gif", 453, 4, "right");

/**
 * @param {Game} game
 * @returns {boolean} true if the current side has a leader on the battlefield
 */
function hasLeaders(game) {
    let found = false;
    game.foreachLeader(leader => {
        if (leader.side === game.currentSide) found = true;
    });
    return found;
}

/**
 * Rally: roll dice equal to command; each unit symbol rallies (restores a block to) an under
 * strength unit of that weight in or adjacent to a leader's hex, each leader symbol any such
 * unit (see DiceOrderPhase).  Rallied units are ordered.  If you do not have any leaders,
 * order 1 unit of your choice.
 */
class RallyCard extends Card {
    name = "Rally";
    url = "images/cards/Rally.png";
    order = 540;

    get rollsDice() {
        return true;
    }

    usesFallbackOrder(game) {
        return !hasLeaders(game);
    }

    regularOrderPhase(game) {
        return new DiceOrderPhase(RALLY_RULES);
    }
}
export const RALLY_CARD = new RallyCard();

/**
 * I Am Spartacus: roll dice equal to command; each unit symbol orders a unit of that weight,
 * each leader symbol any unit or leader (see DiceOrderPhase).  Ordered units battle with one
 * additional die this turn: "battle" covers ranged and close combat, bonus close combat
 * included.  The deck and the discards, this card included, are reshuffled before drawing.
 */
class IAmSpartacusCard extends Card {
    name = "I Am Spartacus";
    url = "images/cards/I Am Spartacus.gif";
    order = 541;

    get allowsLeaderDetach() {
        return true;
    }

    get rollsDice() {
        return true;
    }

    get reshufflesDeck() {
        return true;
    }

    regularOrderPhase(game) {
        return new DiceOrderPhase(SPARTACUS_RULES);
    }

    closeCombatBonusDice(unit, game, isBonusCloseCombat) {
        return 1;
    }

    rangedCombatBonusDice(unit, game) {
        return 1;
    }
}
export const I_AM_SPARTACUS_CARD = new IAmSpartacusCard();
