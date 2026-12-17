import { hex_to_pixel, Point } from "../lib/hexlib.js";
import {
    BattleBackEvent,
    DamageEvent,
    BlockedRetreatEvent,
    LeaderKilledEvent,
    RampageEvent,
    RetreatLossEvent,
    SideSwitchedTo,
    UnitKilledEvent,
} from "../model/events.js";
import { attackAnimationMs, drawAttack } from "./combat_feedback.js";
import { layout } from "./map.js";

/*
    Decorations are the marks drawn on the map to show what the last commands did: attacks with
    their dice and damage, killed units and leaders.  They are made from the game events, and
    cleared when the turn passes to the other side.  An attack is animated: it remembers when
    it was shown, and redraw() draws it as it is at that moment.
 */

/**
 * One attack: an arrow from the attacker, its dice, then the damage on the target
 */
export class AttackDecoration {
    /**
     * @param {DamageEvent} event
     * @param {number} shownAt the time in milliseconds when its animation starts
     */
    constructor(event, shownAt) {
        this.event = event;
        this.shownAt = shownAt;
    }

    /** @returns {number} the time in milliseconds when its animation ends */
    get endsAt() {
        return this.shownAt + attackAnimationMs(this.event.diceResults.length);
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

/**
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations changed in place
 * @param {GameEvent} event
 * @param {number} now the time in milliseconds, as performance.now()
 */
export function addDecoration(decorations, event, now = 0) {
    if (event instanceof DamageEvent) {
        addDamage(decorations, event, now);
    } else if (event instanceof BattleBackEvent) {
        decorations.unshift(event);
    } else if (event instanceof RampageEvent) {
        decorations.push(new RampageDecoration(event, Math.max(now, animationsEndAt(decorations))));
    } else if (event instanceof BlockedRetreatEvent || event instanceof RetreatLossEvent) {
        decorations.push(event);
    } else if (event instanceof UnitKilledEvent || event instanceof LeaderKilledEvent) {
        decorations.push(event);
    } else if (event instanceof SideSwitchedTo) {
        decorations.length = 0;
    }
}

function isAttack(decoration) {
    return decoration instanceof AttackDecoration || decoration instanceof MutualDamageDecoration;
}

/**
 * A close combat with battle back makes the events DamageEvent, BattleBackEvent, DamageEvent
 * (see CloseCombatCommand): the two attacks are merged into one decoration.  Otherwise a
 * new attack replaces the previous one.
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations
 * @param {DamageEvent} event
 * @param {number} now
 */
function addDamage(decorations, event, now) {
    if (decorations[0] instanceof BattleBackEvent && decorations[1] instanceof AttackDecoration) {
        const attack = decorations[1];
        const battleBack = new AttackDecoration(event, Math.max(now, attack.endsAt));
        decorations.splice(0, 2, new MutualDamageDecoration(attack, battleBack));
        return;
    }
    const previous = decorations.findIndex(isAttack);
    if (previous >= 0) {
        decorations.splice(previous, 1);
    }
    // the rampage and blocked retreat of the previous attack go with it
    for (let i = decorations.length - 1; i >= 0; i--) {
        if (isPartOfRampage(decorations[i])) decorations.splice(i, 1);
    }
    decorations.unshift(new AttackDecoration(event, now));
}

function isPartOfRampage(decoration) {
    return decoration instanceof RampageDecoration || decoration instanceof BlockedRetreatEvent ||
        decoration instanceof RetreatLossEvent;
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
    if (decoration instanceof AttackDecoration) {
        drawAttackDecoration(graphics, game, decoration, now);
    } else if (decoration instanceof MutualDamageDecoration) {
        drawAttackDecoration(graphics, game, decoration.attack, now);
        drawAttackDecoration(graphics, game, decoration.battleBack, now);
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
    if (attackerHex) {
        const ranged = attackerHex.distance(event.hex) > 1;
        drawAttack(graphics, hex_to_pixel(layout, attackerHex), hex_to_pixel(layout, event.hex),
            event.diceResults, ranged, now - decoration.shownAt);
    }
    if (now >= decoration.endsAt) {
        drawDamage(graphics, game, event.defendingUnit, event.damage);
    }
}
/**
 * The arrow from the elephant and the 2 dice, then the damage on the unit
 */
function drawRampageDecoration(graphics, game, decoration, now) {
    const event = decoration.event;
    drawAttack(graphics, hex_to_pixel(layout, event.elephantHex), hex_to_pixel(layout, event.hex),
        event.diceResults, false, now - decoration.shownAt);
    if (now >= decoration.endsAt && !event.target.isLeader) {
        drawDamage(graphics, game, event.target, event.damage);
    }
}

function drawDamage(graphics, game, unit, damage) {
    const hex = game.hexOfUnit(unit);
    if (hex) {
        const pixel = hex_to_pixel(layout, hex);
        graphics.drawCircle(pixel, 20, 'blue');
        graphics.writeText(damage, pixel.add(new Point(-12, 18)), '30pt Arial', 'white');
    }
}
