import { CavalryMomentumAdvanceScenario } from "./rule_scenarios/CavalryMomentumAdvanceScenario.js";
import { WarriorChargeScenario } from "./rule_scenarios/WarriorChargeScenario.js";
import { ElephantChargeScenario } from "./rule_scenarios/ElephantChargeScenario.js";
import { ElephantRampageScenario } from "./rule_scenarios/ElephantRampageScenario.js";
import {
    AkragasScenario, BagradasScenario, CannaeScenario, CrimissosRiverScenario, DertosaScenario, FlippedScenario,
    GreatPlainsScenario, HeavyVersusLightScenario, IlipaScenario, MeleeScenario, OneToOneMeleeScenario,
    TicinusRiverScenario, TwoOnTwoMeleeScenario, ZamaScenario,
} from "./scenarios.js";

/** The scenarios the page can open with ?scenario=<name>, with their label.  The start screen offers only the numbered ones */
const SCENARIOS = {
    akragas: { label: "001 Akragas", make: () => new AkragasScenario() },
    crimissosRiver: { label: "002 Crimissos River", make: () => new CrimissosRiverScenario() },
    bagradas: { label: "003 Bagradas", make: () => new BagradasScenario() },
    ticinusRiver: { label: "004 Ticinus River", make: () => new TicinusRiverScenario() },
    cannae: { label: "007 Cannae", make: () => new CannaeScenario() },
    dertosa: { label: "008 Dertosa", make: () => new DertosaScenario() },
    ilipa: { label: "013 Ilipa", make: () => new IlipaScenario() },
    greatPlains: { label: "014 Great Plains", make: () => new GreatPlainsScenario() },
    zama: { label: "015 Zama", make: () => new ZamaScenario() },
    melee: { label: "Melee", make: () => new MeleeScenario() },
    oneToOneMelee: { label: "One-to-one melee", make: () => new OneToOneMeleeScenario() },
    twoOnTwoMelee: { label: "Two-on-two melee", make: () => new TwoOnTwoMeleeScenario() },
    heavyVersusLight: { label: "Heavy versus light", make: () => new HeavyVersusLightScenario() },
    // rule scenarios: a fixed position, fixed hands and fixed dice that show one rule at work
    cavalryMomentumAdvance: {
        label: "Rule: cavalry momentum advance", make: () => new CavalryMomentumAdvanceScenario(),
    },
    warriorCharge: { label: "Rule: warrior charge", make: () => new WarriorChargeScenario() },
    elephantCharge: { label: "Rule: elephant charge", make: () => new ElephantChargeScenario() },
    elephantRampage: { label: "Rule: elephant rampage", make: () => new ElephantRampageScenario() },
};

export const SCENARIO_NAMES = Object.keys(SCENARIOS);

/** The scenarios of the base game, whose label starts with their number: the ones the start screen offers */
export const NUMBERED_SCENARIO_NAMES = SCENARIO_NAMES.filter(name => /^\d{3} /.test(SCENARIOS[name].label));

export const DEFAULT_SCENARIO_NAME = "akragas";

/**
 * @param {string} name
 * @returns {string} what the page calls the scenario
 */
export function scenarioLabel(name) {
    return (SCENARIOS[name] || SCENARIOS[DEFAULT_SCENARIO_NAME]).label;
}

/**
 * The human always plays South: to play the scenario's North side, the board is turned around.
 * @param {string} name
 * @param {string|null} sideName the name of the side the human plays, case ignored; South if missing
 * @returns {Scenario}
 */
export function makeScenario(name, sideName = null) {
    const scenario = (SCENARIOS[name] || SCENARIOS[DEFAULT_SCENARIO_NAME]).make();
    if (sideName && sideName.toLowerCase() === scenario.sideNorth.name.toLowerCase()) {
        return new FlippedScenario(scenario);
    }
    return scenario;
}
