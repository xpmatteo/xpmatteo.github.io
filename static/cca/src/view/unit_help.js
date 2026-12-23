import { battlesTwiceWithoutLeader } from "../model/bonus_close_combat.js";
import { RESULT_HEAVY, RESULT_LIGHT, RESULT_MEDIUM } from "../model/dice.js";
import {
    AuxiliaInfantry, Elephant, HeavyCavalry, HeavyChariot, HeavyInfantry, LightBowsInfantry, LightCavalry,
    LightInfantry, LightSlingInfantry, MediumCavalry, MediumInfantry, SacredBand, WarriorInfantry
} from "../model/units.js";

/*
    What a player needs to know about a type of unit, in words.  It says what this game does,
    so it is read from the units wherever they can tell; only the rules that are code, not
    data (an elephant's rampage, a warrior's charge), are written here by hand.
 */

const NAME_OF_TYPE = new Map([
    [HeavyCavalry, "Heavy cavalry"],
    [MediumCavalry, "Medium cavalry"],
    [LightCavalry, "Light cavalry"],
    [HeavyChariot, "Heavy chariot"],
    [Elephant, "Elephant"],
    [HeavyInfantry, "Heavy infantry"],
    [SacredBand, "Sacred Band"],
    [MediumInfantry, "Medium infantry"],
    [WarriorInfantry, "Warrior infantry"],
    [AuxiliaInfantry, "Auxilia"],
    [LightInfantry, "Light infantry"],
    [LightBowsInfantry, "Light bow infantry"],
    [LightSlingInfantry, "Light sling infantry"],
]);

const CLASS_OF_WEIGHT = new Map([
    [RESULT_LIGHT, { name: "Light", symbol: "green circle" }],
    [RESULT_MEDIUM, { name: "Medium", symbol: "blue triangle" }],
    [RESULT_HEAVY, { name: "Heavy", symbol: "red square" }],
]);

/** The attackers that the rules of evasion tell apart */
const ATTACKERS = [
    ["foot units", [
        HeavyInfantry, MediumInfantry, WarriorInfantry, AuxiliaInfantry, LightInfantry, LightBowsInfantry,
        LightSlingInfantry, SacredBand,
    ]],
    ["light cavalry", [LightCavalry]],
    ["medium cavalry", [MediumCavalry]],
    ["heavy cavalry", [HeavyCavalry]],
    ["chariots", [HeavyChariot]],
    ["elephants", [Elephant]],
];

/**
 * @typedef {Object} UnitHelp
 * @property {string} title
 * @property {[string, string][]} facts label and value of what every unit has
 * @property {string[]} specialRules
 */

/**
 * @param {Unit} unit
 * @returns {UnitHelp}
 */
export function unitHelp(unit) {
    const name = NAME_OF_TYPE.get(unit.constructor);
    if (!name) {
        throw new Error(`No help for ${unit}`);
    }
    const weight = CLASS_OF_WEIGHT.get(unit.weight);
    return {
        title: name,
        facts: [
            ["Class", `${weight.name} ${unit.isFootUnit() ? "foot" : "mounted"} (${weight.symbol})`],
            ["Blocks", `${unit.initialStrength}`],
            ["Move", movement(unit)],
            ["Close combat", closeCombat(unit)],
            ["Ranged combat", unit.isRanged() ? `2 dice, 1 if it moved; range ${unit.range}` : "None"],
            ["Retreat", `${hexes(unit.retreatHexes)} per flag`],
            ["Evades", evasion(unit)],
        ],
        specialRules: specialRules(unit),
    };
}

function hexes(count) {
    return count === 1 ? "1 hex" : `${count} hexes`;
}

function movement(unit) {
    if (unit.chargeMovement > 0) {
        return `${hexes(unit.movement)}, or ${unit.movement + unit.chargeMovement} to charge`;
    }
    if (unit.battleMovement < unit.movement) {
        return `${hexes(unit.movement)}, but only ${unit.battleMovement} to battle`;
    }
    return hexes(unit.movement);
}

function closeCombat(unit) {
    if (unit instanceof Elephant) {
        return "As many dice as the unit it battles";
    }
    if (unit instanceof WarriorInfantry) {
        return `${unit.diceCount} dice, ${unit.diceCount + 1} at full strength`;
    }
    const battlingBack = unit.battleBackDiceAgainst();
    if (battlingBack !== unit.diceCount) {
        return `${unit.diceCount} dice, ${battlingBack} to battle back`;
    }
    return `${unit.diceCount} dice`;
}

function evasion(unit) {
    const evaded = ATTACKERS
        .filter(([, types]) => types.every(type => unit.canEvade(new type(unit.side))))
        .map(([name]) => name);
    if (evaded.length === 0) return "Never";
    if (evaded.length === ATTACKERS.length) return "Any attacker";
    return evaded.join(", ").replace(/^./, first => first.toUpperCase());
}

function specialRules(unit) {
    const rules = [];
    if (unit instanceof WarriorInfantry) {
        rules.push(
            "Charge: it moves the extra hex only to end next to an enemy unit, and must then battle in close combat.",
            "At full strength it may ignore 1 flag. It loses this and the extra die with its first block, from the next combat on.");
    }
    if (unit instanceof SacredBand) {
        rules.push(
            "Its helmets always hit in close combat, even without a leader.",
            "It may ignore 1 flag.");
    }
    if (unit instanceof Elephant) {
        rules.push(
            `It rolls ${unit.diceAgainstElephant} dice against elephants, warriors and chariots, 1 against a leader alone.`,
            "Its swords that hit are rolled again, for more hits.",
            "It ignores all sword hits.",
            "It frightens cavalry and chariots: in close combat with them it ignores 1 red square and 1 flag, and they retreat 1 more hex per flag.",
            "Rampage: before it retreats, it rolls 2 dice against each unit and lone leader next to it, friend or foe.",
            "Leaders and supporting units do not help it.");
    }
    if (!unit.hitsWithSwords) {
        rules.push("Its swords score no hits.");
    }
    if (unit.ignoredSwordHits > 0) {
        rules.push(`It ignores ${unit.ignoredSwordHits} sword hit in each close combat roll.`);
    }
    if (unit.isMountedUnit() && !unit.frightensMounted) {
        rules.push("Frightened by elephants: in close combat with one it retreats 1 more hex per flag.");
    }
    rules.push(battlesTwiceWithoutLeader(unit)
        ? "After it wins a close combat and advances, it may battle again."
        : "After it wins a close combat and advances, it may battle again only with a leader attached.");
    if (!unit.canBeRallied) {
        rules.push("The Rally card cannot restore its blocks.");
    }
    return rules;
}
