import { CavalryMomentumAdvanceScenario } from "./rule_scenarios/CavalryMomentumAdvanceScenario.js";
import {
    AkragasScenario, FlippedScenario, HeavyVersusLightScenario, MeleeScenario, OneToOneMeleeScenario,
    TwoOnTwoMeleeScenario,
} from "./scenarios.js";

/** The scenarios the page can open with ?scenario=<name>, with the label the start screen shows */
const SCENARIOS = {
    akragas: { label: "Akragas", make: () => new AkragasScenario() },
    melee: { label: "Melee", make: () => new MeleeScenario() },
    oneToOneMelee: { label: "One-to-one melee", make: () => new OneToOneMeleeScenario() },
    twoOnTwoMelee: { label: "Two-on-two melee", make: () => new TwoOnTwoMeleeScenario() },
    heavyVersusLight: { label: "Heavy versus light", make: () => new HeavyVersusLightScenario() },
    // rule scenarios: a fixed position, fixed hands and fixed dice that show one rule at work
    cavalryMomentumAdvance: {
        label: "Rule: cavalry momentum advance", make: () => new CavalryMomentumAdvanceScenario(),
    },
};

export const SCENARIO_NAMES = Object.keys(SCENARIOS);

export const DEFAULT_SCENARIO_NAME = "akragas";

/**
 * @param {string} name
 * @returns {string} what the start screen calls the scenario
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
