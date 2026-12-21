/*
    The cards are HTML buttons, not drawings on the canvas, so that they can be reached with
    the keyboard and read by a screen reader: the image's alt text names the card, and the
    rules text of the card is the button's description.  The canvas shows only the map.
 */

/**
 * @typedef {Object} CardView
 * @property {string} name the alt text of the image
 * @property {string} url
 * @property {string} text the rules text, read as the button's description
 * @property {boolean} clickable
 * @property {string} [caption] shown under the card: the order that Counter Attack copies
 */

/**
 * @param {InteractiveGame} game
 * @returns {{hand: CardView[], current: CardView|undefined}}
 */
export function cardViews(game) {
    const clickable = game.clickableCards;
    const view = card => cardView(card, clickable.includes(card));
    const hand = [...game.toGame().handSouth].map(view);
    const currentCard = game.currentCard;
    if (!currentCard) {
        return { hand, current: undefined };
    }
    const current = view(currentCard);
    const playedCard = game.toGame().playedCard;
    // a Leadership card copies itself to remember the designated leader: same name
    if (playedCard && playedCard.name !== currentCard.name) {
        current.caption = `${playedCard.name}: ${currentCard.name}`;
    }
    return { hand, current };
}

/**
 * @param {Card} card
 * @param {boolean} clickable
 * @returns {CardView}
 */
function cardView(card, clickable) {
    return { name: card.name, url: card.url, text: card.text || "", clickable };
}

/**
 * The hand of the AI, which always plays North: only the review of a past game shows it
 * @param {InteractiveGame} game
 * @returns {CardView[]}
 */
export function aiHandViews(game) {
    return [...game.toGame().handNorth].map(card => cardView(card, false));
}

/** what was last put in the page, so that the animation frames do not rebuild the buttons */
const rendered = new WeakMap();

/**
 * Puts the human's hand and the card in play in the page, as buttons with data-card set to
 * "current" or to the index of the card in the hand.
 * @param {InteractiveGame} game
 * @param {HTMLElement} handElement
 * @param {HTMLElement} currentCardElement
 */
export function renderCards(game, handElement, currentCardElement) {
    const { hand, current } = cardViews(game);
    renderOnce(handElement, hand, () =>
        hand.map((card, i) => cardButton(card, String(i), `hand-card-text-${i}`)));
    renderOnce(currentCardElement, current, () =>
        current ? [cardButton(current, "current", "current-card-text")] : [emptySlot()]);
}

/**
 * Puts the AI's hand in the page
 * @param {InteractiveGame} game
 * @param {HTMLElement} handElement
 */
export function renderAiHand(game, handElement) {
    const hand = aiHandViews(game);
    renderOnce(handElement, hand, () =>
        hand.map((card, i) => cardButton(card, `ai-${i}`, `ai-hand-card-text-${i}`)));
}

function renderOnce(element, view, build) {
    const key = JSON.stringify(view ?? null);
    if (rendered.get(element) === key) return;
    rendered.set(element, key);
    element.replaceChildren(...build());
}

/**
 * @param {CardView} card
 * @param {string} where "current", the index in the human's hand, or "ai-" and the index in the AI's
 * @param {string} textId
 * @returns {HTMLElement}
 */
function cardButton(card, where, textId) {
    const item = document.createElement("div");
    item.className = "card";
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.card = where;
    // not disabled: a card that cannot be clicked now can still be reached and read
    button.setAttribute("aria-disabled", String(!card.clickable));
    button.setAttribute("aria-describedby", textId);
    const img = document.createElement("img");
    img.src = card.url;
    img.alt = card.name;
    button.appendChild(img);
    const text = document.createElement("p");
    text.id = textId;
    text.hidden = true;
    text.textContent = card.text;
    item.append(button, text);
    if (card.caption) {
        const caption = document.createElement("p");
        caption.className = "card-caption";
        caption.textContent = card.caption;
        item.appendChild(caption);
    }
    return item;
}

function emptySlot() {
    const slot = document.createElement("p");
    slot.className = "no-card";
    slot.textContent = "No card in play";
    return slot;
}
