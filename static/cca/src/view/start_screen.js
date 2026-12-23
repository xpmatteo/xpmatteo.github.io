import {
    DEFAULT_SCENARIO_NAME, makeScenario, NUMBERED_SCENARIO_NAMES, scenarioLabel,
} from "../model/scenario_registry.js";

/**
 * The sides the human may play in a scenario, South first.  The human always plays South: to play
 * North, the board is turned around.  A rule scenario explains itself with the hexes of its
 * position, so it is played only as it is laid out.
 * @param {string} scenarioName
 * @returns {Side[]}
 */
export function playableSides(scenarioName) {
    const scenario = makeScenario(scenarioName);
    if (scenario.description) return [scenario.sideSouth];
    return [scenario.sideSouth, scenario.sideNorth];
}

/**
 * @param {string} scenarioName
 * @param {Side} side
 * @returns {string} the query string that opens the game
 */
export function gameQuery(scenarioName, side) {
    const params = new URLSearchParams({ scenario: scenarioName, side: side.name.toLowerCase() });
    return "?" + params.toString();
}

/**
 * Fills the start screen and shows it: the player picks a scenario and a side, and Start opens
 * the game with them in the URL.
 * @param {HTMLElement} screen
 */
export function showStartScreen(screen) {
    const scenarioSelect = /** @type {HTMLSelectElement} */ (screen.querySelector("#scenario-select"));
    const sides = screen.querySelector("#side-choice");

    for (const name of NUMBERED_SCENARIO_NAMES) {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = scenarioLabel(name);
        option.selected = name === DEFAULT_SCENARIO_NAME;
        scenarioSelect.appendChild(option);
    }

    function showSides() {
        const scenario = makeScenario(scenarioSelect.value);
        sides.replaceChildren();
        playableSides(scenarioSelect.value).forEach((side, index) => {
            const label = document.createElement("label");
            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = "side";
            radio.value = side.name;
            radio.checked = index === 0;
            const first = side === scenario.firstSide ? ", moves first" : "";
            label.append(radio, ` ${side.name}${first}`);
            sides.appendChild(label);
        });
    }

    scenarioSelect.addEventListener("change", showSides);
    showSides();

    screen.querySelector("form").addEventListener("submit", event => {
        event.preventDefault();
        const checked = /** @type {HTMLInputElement} */ (sides.querySelector("input:checked"));
        const side = playableSides(scenarioSelect.value).find(s => s.name === checked.value);
        document.location.search = gameQuery(scenarioSelect.value, side);
    });
    screen.hidden = false;
}
