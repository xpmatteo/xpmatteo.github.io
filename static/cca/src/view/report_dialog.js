/**
 * Asks the human what is wrong with the AI's move
 * @param {HTMLDialogElement} dialog
 * @param {string} what the words for what the file will hold, e.g. "The AI's turn 7: 5 decisions"
 * @returns {Promise<string|null>} the note, or null if the human cancelled
 */
export function askForNote(dialog, what) {
    dialog.querySelector("#report-what").textContent = what;
    const note = /** @type {HTMLTextAreaElement} */ (dialog.querySelector("#report-note"));
    note.value = "";
    return new Promise(resolve => {
        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "save" ? note.value : null);
        }, { once: true });
        dialog.returnValue = "";
        dialog.showModal();
        note.focus();
    });
}

/**
 * Makes the browser save an object as a JSON file, in the downloads folder
 * @param {string} fileName
 * @param {Object} object
 */
export function downloadJson(fileName, object) {
    const blob = new Blob([JSON.stringify(object, null, 1)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * E, without modifier keys and outside text fields, asks for a report
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
export function isReportKey(event) {
    const target = /** @type {HTMLInputElement} */ (event.target);
    const typing = target && (target.tagName === "TEXTAREA"
        || (target.tagName === "INPUT" && !["checkbox", "radio", "button"].includes(target.type)));
    return !typing && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "e";
}
