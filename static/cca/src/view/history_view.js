import { downloadJson } from "./report_dialog.js";

/**
 * @param {string} iso
 * @returns {string} e.g. "2026-12-17 12:30"
 */
function shortTime(iso) {
    const date = new Date(iso);
    const pad = n => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Fills the table of past games and shows it, if there is any
 * @param {HTMLElement} section
 * @param {import("../game_history.js").GameHistory} history
 */
export function showHistory(section, history) {
    const body = section.querySelector("tbody");
    body.replaceChildren();
    const games = history.list();
    section.hidden = games.length === 0;
    for (const game of games) {
        const row = document.createElement("tr");
        const cells = [shortTime(game.startedAt), game.scenario, game.played, game.outcome, game.turn, game.reports];
        cells.forEach((text, i) => {
            const cell = document.createElement("td");
            cell.textContent = String(text);
            if (i >= 4) cell.className = "number";
            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        const review = document.createElement("a");
        review.href = "?" + new URLSearchParams({ review: game.id }).toString();
        review.textContent = "Review";
        const download = document.createElement("button");
        download.textContent = "Download";
        download.addEventListener("click", () => {
            const saved = history.load(game.id);
            if (saved) downloadJson(`cca-game-${game.id}.json`, saved);
        });
        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.addEventListener("click", () => {
            if (!confirm(`Delete the game of ${shortTime(game.startedAt)}?`)) return;
            history.delete(game.id);
            showHistory(section, history);
        });
        actions.append(review, " ", download, " ", remove);
        row.appendChild(actions);
        body.appendChild(row);
    }
}
