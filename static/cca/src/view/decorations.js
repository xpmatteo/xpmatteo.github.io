import { hex_to_pixel, Point } from "../lib/hexlib.js";
import {
    BattleBackEvent,
    DamageEvent,
    DefenderEvasionEvent,
    BlockedRetreatEvent,
    RampageStartEvent,
    LeaderKilledEvent,
    RampageEvent,
    RetreatLossEvent,
    SideSwitchedTo,
    UnitKilledEvent,
} from "../model/events.js";
import {
    attackAnimationMs, clamp, diceRowBesideTarget, drawAttack, drawRampageIcon, RAMPAGE_ICON_MS, ROLL_PAUSE_MS,
    rollLandingTimes,
} from "./combat_feedback.js";
import { drawEvadeIcon } from "./evade_icon.js";
import { layout } from "./map.js";

/*
    Decorations are the marks drawn on the map to show what the last commands did: attacks with
    their dice and damage, killed units and leaders.  They are made from the game events, and
    cleared when the turn passes to the other side.  An attack is animated: it remembers when
    it was shown, and redraw() draws it as it is at that moment.
 */

/**
 * One attack: an arrow from the attacker, its dice, the re-rolls one after the other, then the
 * damage on the target
 */
export class AttackDecoration {
    /**
     * @param {DamageEvent} event
     * @param {number} shownAt the time in milliseconds when its animation starts
     */
    constructor(event, shownAt) {
        this.event = event;
        this.shownAt = shownAt;
        /** when the arrow and the dice make room for the rampage of the target, an elephant */
        this.diceHiddenAt = undefined;
    }

    /** @returns {number} the time in milliseconds when its animation ends */
    get endsAt() {
        return this.landsAt(this.event.rerollRounds.length);
    }

    /**
     * @param {number} roll 0 for the first roll, then the rounds of re-rolls
     * @returns {number} the time in milliseconds when all the dice of the roll are shown
     */
    landsAt(roll) {
        return this.shownAt + rollLandingTimes(this.event.rolls)[roll];
    }
}

/**
 * A close combat and its battle back, shown together; the battle back starts when the attack ends
 */
export class MutualDamageDecoration {
    /**
     * @param {AttackDecoration} attack
     * @param {AttackDecoration} battleBack
     */
    constructor(attack, battleBack) {
        this.attack = attack;
        this.battleBack = battleBack;
    }

    get endsAt() {
        return this.battleBack.endsAt;
    }
}

/**
 * The icon on an elephant that goes on a rampage, before the dice
 */
export class RampageStartDecoration {
    /**
     * @param {RampageStartEvent} event
     * @param {number} shownAt
     */
    constructor(event, shownAt) {
        this.event = event;
        this.shownAt = shownAt;
    }

    get endsAt() {
        return this.shownAt + RAMPAGE_ICON_MS;
    }
}

/**
 * The 2 dice an elephant rolls for a unit or leader next to it when it rampages: like an
 * attack, but several are shown at once, one after the other
 */
export class RampageDecoration {
    /**
     * @param {RampageEvent} event
     * @param {number} shownAt
     */
    constructor(event, shownAt) {
        this.event = event;
        this.shownAt = shownAt;
    }

    get endsAt() {
        return this.shownAt + attackAnimationMs(this.event.diceResults.length);
    }
}

/** the evade icon alone, before the attacker's arrow and dice */
export const EVADE_ICON_MS = 600;
/** the damage on the evading unit, before it moves or is removed */
export const EVADE_DAMAGE_MS = 600;
export const EVADE_MOVE_MS = 700;

/**
 * A unit that evades: an icon on the unit, then the attack with its dice and damage, then the unit
 * moves, or is removed if it was eliminated.  The game has already played all of this, so until
 * the animation ends drawBoard() asks the decoration where the unit is, and how strong.
 */
export class EvasionDecoration {
    /** @type {AttackDecoration|undefined} */
    attack = undefined;
    leaderKilled = false;

    /**
     * @param {DefenderEvasionEvent} event
     * @param {number} shownAt
     */
    constructor(event, shownAt) {
        this.event = event;
        this.shownAt = shownAt;
    }

    /** @param {DamageEvent} damageEvent the attack on the evading unit */
    addAttack(damageEvent) {
        this.attack = new AttackDecoration(damageEvent, this.shownAt + EVADE_ICON_MS);
    }

    get #survives() {
        return !this.attack || this.attack.event.damage < this.event.strength;
    }

    /** @returns {number} when the unit starts to move, or is removed from the map */
    get outcomeAt() {
        return this.attack ? this.attack.endsAt + EVADE_DAMAGE_MS : this.shownAt + EVADE_ICON_MS;
    }

    get endsAt() {
        return this.outcomeAt + (this.#survives ? EVADE_MOVE_MS : 0);
    }

    /**
     * @param {number} now
     * @returns {Point} the center of the evading unit
     */
    pixelAt(now) {
        const from = hex_to_pixel(layout, this.event.fromHex);
        if (!this.#survives) return from;
        const to = hex_to_pixel(layout, this.event.toHex);
        const t = clamp((now - this.outcomeAt) / EVADE_MOVE_MS);
        const eased = t * t * (3 - 2 * t);
        return new Point(from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased);
    }

    /** @returns {number} the strength the unit shows: the damage counts once the dice are all shown */
    strengthAt(now) {
        const damaged = this.attack && now >= this.attack.endsAt;
        return this.event.strength - (damaged ? this.attack.event.damage : 0);
    }

    /** @returns {Leader|undefined} the leader still with the unit */
    leaderAt(now) {
        return this.leaderKilled && now >= this.outcomeAt ? undefined : this.event.leader;
    }

    /**
     * @param {Unit|Leader} piece a dead piece
     * @param {number} now
     * @returns {boolean} true if the animation has not come to its death yet
     */
    hidesDeathOf(piece, now) {
        return now < this.outcomeAt && (piece === this.event.unit || piece === this.event.leader);
    }
}

/**
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations
 * @param {number} now
 * @returns {EvasionDecoration|undefined} the evasion being animated
 */
export function evasionInProgress(decorations, now) {
    return decorations.find(d => d instanceof EvasionDecoration && now < d.endsAt);
}

/**
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations
 * @param {number} now
 * @returns {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} those to draw now: the mark of a
 *   death waits until the evasion being animated comes to it
 */
export function visibleDecorations(decorations, now) {
    const evasion = evasionInProgress(decorations, now);
    if (!evasion) return decorations;
    return decorations.filter(d =>
        !(d instanceof UnitKilledEvent && evasion.hidesDeathOf(d.unit, now)) &&
        !(d instanceof LeaderKilledEvent && evasion.hidesDeathOf(d.leader, now)));
}

/**
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations changed in place
 * @param {GameEvent} event
 * @param {number} now the time in milliseconds, as performance.now()
 */
export function addDecoration(decorations, event, now = 0) {
    if (event instanceof DamageEvent) {
        addDamage(decorations, event, now);
    } else if (event instanceof DefenderEvasionEvent) {
        removePreviousAttack(decorations);
        decorations.unshift(new EvasionDecoration(event, now));
    } else if (event instanceof BattleBackEvent) {
        decorations.unshift(event);
    } else if (event instanceof RampageStartEvent) {
        const rampageStart = new RampageStartDecoration(event, afterAnimations(decorations, now));
        attacksIn(decorations).forEach(attack => { attack.diceHiddenAt = rampageStart.shownAt; });
        decorations.push(rampageStart);
    } else if (event instanceof RampageEvent) {
        decorations.push(new RampageDecoration(event, afterAnimations(decorations, now)));
    } else if (event instanceof BlockedRetreatEvent || event instanceof RetreatLossEvent) {
        decorations.push(event);
    } else if (event instanceof UnitKilledEvent || event instanceof LeaderKilledEvent) {
        const evasion = decorations.find(d => d instanceof EvasionDecoration);
        if (evasion && event instanceof LeaderKilledEvent && event.leader === evasion.event.leader) {
            evasion.leaderKilled = true;
        }
        decorations.push(event);
    } else if (event instanceof SideSwitchedTo) {
        decorations.length = 0;
    }
}

/** @returns {number} the time to show what follows the animations so far, once they have been read */
function afterAnimations(decorations, now) {
    return Math.max(now, animationsEndAt(decorations) + ROLL_PAUSE_MS);
}

/** @returns {AttackDecoration[]} the attacks, with those inside a mutual damage or an evasion */
function attacksIn(decorations) {
    return decorations.flatMap(d => d instanceof MutualDamageDecoration ? [d.attack, d.battleBack] :
        d instanceof EvasionDecoration ? [d.attack] : [d])
        .filter(d => d instanceof AttackDecoration);
}

/**
 * When to tell an event in the log: a roll when its dice are shown, so that the log does not
 * give the result away before the animation; the start of a rampage or of an evasion with its icon;
 * the outcome of an evasion when the unit moves, or is removed.
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations
 * @param {GameEvent|string} event
 * @param {number} roll which roll of the event: 0 for the first, then the re-rolls
 * @returns {number} the time in milliseconds; 0, or a time in the past, if the event is not animated
 */
export function toldAt(decorations, event, roll) {
    const attack = attacksIn(decorations).find(d => d.event === event);
    if (attack) return attack.landsAt(roll);
    const decoration = decorations.find(d => d.event === event);
    if (decoration instanceof RampageStartDecoration || decoration instanceof EvasionDecoration) {
        return decoration.shownAt;
    }
    if (decoration) return decoration.endsAt;
    const evasion = decorations.find(d => d instanceof EvasionDecoration);
    return evasion ? evasion.outcomeAt : 0;
}

function isAttack(decoration) {
    return decoration instanceof AttackDecoration || decoration instanceof MutualDamageDecoration ||
        decoration instanceof EvasionDecoration;
}

/**
 * A close combat with battle back makes the events DamageEvent, BattleBackEvent, DamageEvent
 * (see CloseCombatCommand): the two attacks are merged into one decoration.  An elephant that
 * could not retreat battles back after its rampage, which then goes away to make room for the
 * dice.  The attack on a unit that evades is part of the evasion.  Otherwise a new attack replaces
 * the previous one.
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations
 * @param {DamageEvent} event
 * @param {number} now
 */
function addDamage(decorations, event, now) {
    if (decorations[0] instanceof BattleBackEvent && decorations[1] instanceof AttackDecoration) {
        const attack = decorations[1];
        const battleBack = new AttackDecoration(event, Math.max(now, attack.endsAt));
        attack.diceHiddenAt = undefined;
        decorations.splice(0, 2, new MutualDamageDecoration(attack, battleBack));
        removeWhere(decorations, d => d instanceof RampageStartDecoration || d instanceof RampageDecoration);
        return;
    }
    if (decorations[0] instanceof EvasionDecoration && !decorations[0].attack) {
        decorations[0].addAttack(event);
        return;
    }
    removePreviousAttack(decorations);
    decorations.unshift(new AttackDecoration(event, now));
}

function removePreviousAttack(decorations) {
    const previous = decorations.findIndex(isAttack);
    if (previous >= 0) {
        decorations.splice(previous, 1);
    }
    // the rampage and blocked retreat of the previous attack go with it
    removeWhere(decorations, isPartOfRampage);
}

function removeWhere(decorations, condition) {
    for (let i = decorations.length - 1; i >= 0; i--) {
        if (condition(decorations[i])) decorations.splice(i, 1);
    }
}

function isPartOfRampage(decoration) {
    return decoration instanceof RampageStartDecoration || decoration instanceof RampageDecoration ||
        decoration instanceof BlockedRetreatEvent || decoration instanceof RetreatLossEvent;
}

/**
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations
 * @returns {number} the time in milliseconds when the last animation ends; 0 if there is none
 */
export function animationsEndAt(decorations) {
    return Math.max(0, ...decorations.filter(d => d.endsAt !== undefined).map(d => d.endsAt));
}

/**
 * @param {GameEvent|AttackDecoration|MutualDamageDecoration} decoration
 * @returns {boolean} true if the decoration is drawn under the units, false if on top of them
 */
export function isDrawnUnderUnits(decoration) {
    return decoration instanceof UnitKilledEvent;
}

/**
 * @param {GraphicalContext} graphics
 * @param {InteractiveGame} game
 * @param {GameEvent|AttackDecoration|MutualDamageDecoration} decoration
 * @param {number} now the time in milliseconds, as performance.now()
 */
export function drawDecoration(graphics, game, decoration, now) {
    if (decoration instanceof EvasionDecoration) {
        drawEvasionDecoration(graphics, game, decoration, now);
    } else if (decoration instanceof AttackDecoration) {
        drawAttackDecoration(graphics, game, decoration, now);
    } else if (decoration instanceof MutualDamageDecoration) {
        drawAttackDecoration(graphics, game, decoration.attack, now);
        drawAttackDecoration(graphics, game, decoration.battleBack, now);
    } else if (decoration instanceof RampageStartDecoration) {
        // the rampage is over once the elephant has retreated
        if (game.unitAt(decoration.event.hex) === decoration.event.elephant) {
            drawRampageIcon(graphics, hex_to_pixel(layout, decoration.event.hex), now - decoration.shownAt);
        }
    } else if (decoration instanceof RampageDecoration) {
        drawRampageDecoration(graphics, game, decoration, now);
    } else if (decoration instanceof BlockedRetreatEvent || decoration instanceof RetreatLossEvent) {
        drawDamage(graphics, game, decoration.unit, decoration.damage);
    } else if (decoration instanceof UnitKilledEvent) {
        graphics.drawCross(hex_to_pixel(layout, decoration.hex), 20, 'red');
    } else if (decoration instanceof LeaderKilledEvent) {
        graphics.drawCross(hex_to_pixel(layout, decoration.hex).add(new Point(-22, -22)), 10, 'red');
    }
}

/**
 * The arrow and the dice, then the damage on the target once the dice are all shown
 */
function drawAttackDecoration(graphics, game, decoration, now) {
    const event = decoration.event;
    const attackerHex = event.attackerHex || game.hexOfUnit(event.attackingUnit);
    const diceHidden = decoration.diceHiddenAt !== undefined && now >= decoration.diceHiddenAt;
    if (attackerHex && !diceHidden) {
        const ranged = attackerHex.distance(event.hex) > 1;
        drawAttack(graphics, hex_to_pixel(layout, attackerHex), hex_to_pixel(layout, event.hex),
            event.rolls, ranged, now - decoration.shownAt);
    }
    if (now >= decoration.endsAt) {
        drawDamage(graphics, game, event.defendingUnit, event.damage);
    }
}

/**
 * The attack on the evading unit, then the damage and the evade icon, that move with the unit
 */
function drawEvasionDecoration(graphics, game, decoration, now) {
    const { attack, event } = decoration;
    if (attack) {
        const from = hex_to_pixel(layout, attack.event.attackerHex);
        drawAttack(graphics, from, hex_to_pixel(layout, event.fromHex),
            attack.event.rolls, false, now - attack.shownAt, diceRowBesideTarget);
    }
    const hex = game.hexOfUnit(event.unit);
    if (now >= decoration.endsAt && !hex) return;
    const pixel = now < decoration.endsAt ? decoration.pixelAt(now) : hex_to_pixel(layout, hex);
    if (attack && now >= attack.endsAt) {
        drawDamageAt(graphics, pixel, attack.event.damage);
    }
    drawEvadeIcon(graphics.ctx, pixel, now - decoration.shownAt);
}

/**
 * The arrow from the elephant and the 2 dice, then the damage on the unit
 */
function drawRampageDecoration(graphics, game, decoration, now) {
    const event = decoration.event;
    drawAttack(graphics, hex_to_pixel(layout, event.elephantHex), hex_to_pixel(layout, event.hex),
        [event.diceResults], false, now - decoration.shownAt);
    if (now >= decoration.endsAt && !event.target.isLeader) {
        drawDamage(graphics, game, event.target, event.damage);
    }
}

function drawDamage(graphics, game, unit, damage) {
    const hex = game.hexOfUnit(unit);
    if (hex) {
        drawDamageAt(graphics, hex_to_pixel(layout, hex), damage);
    }
}

function drawDamageAt(graphics, pixel, damage) {
    graphics.drawCircle(pixel, 20, 'blue');
    graphics.writeText(damage, pixel.add(new Point(-12, 18)), '30pt Arial', 'white');
}
