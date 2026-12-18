
import { randomShuffleArray } from "../lib/random.js";
import { CardPile } from "./card_pile.js";
import {
    Card, CLASH_OF_SHIELDS_CARD, COORDINATED_ATTACK_CARD, COUNTER_ATTACK_CARD, DARKEN_THE_SKY_CARD, DOUBLE_TIME_CARD,
    FIRST_STRIKE_CARD, I_AM_SPARTACUS_CARD, INSPIRED_CENTER_LEADERSHIP_CARD, INSPIRED_LEFT_LEADERSHIP_CARD,
    INSPIRED_RIGHT_LEADERSHIP_CARD, LEADERSHIP_ANY_SECTION_CARD, LINE_COMMAND_CARD, MOUNTED_CHARGE_CARD, MOVE_FIRE_MOVE_CARD,
    ORDER_2_CENTER_CARD,
    ORDER_2_LEFT_CARD,
    ORDER_2_RIGHT_CARD,
    ORDER_3_CENTER_CARD,
    ORDER_3_LEFT_CARD,
    ORDER_3_RIGHT_CARD,
    ORDER_4_CENTER_CARD,
    ORDER_4_LEFT_CARD,
    ORDER_4_RIGHT_CARD, ORDER_HEAVY_TROOPS_CARD,
    ORDER_LIGHT_TROOPS_CARD,
    ORDER_MEDIUM_TROOPS_CARD, ORDER_MOUNTED_CARD, OUT_FLANKED_CARD, RALLY_CARD
} from './cards.js';

function repeat(number, item) {
    return Array(number).fill(item);
}

export function deckSpecToCards(deckSpec) {
    const result = [];
    for (const [number, card] of deckSpec) {
        result.push(...repeat(number, card));
    }
    return result;
}

export class Deck {
    /** @type {Card[]} */
    #talon;
    /** @type {CardPile} the cards played, until the next shuffle; the last one played is the last */
    discardPile;

    /**
     * @param {Card[]} cards
     * @param {Card[]} discards
     */
    constructor(cards, discards = []) {
        this.#talon = cards;
        this.discardPile = new CardPile(discards);
    }

    /** @returns {Card[]} */
    talon() {
        return this.#talon.slice();
    }

    /** @returns {Card[]} */
    discards() {
        return [...this.discardPile];
    }

    /** @returns {number} */
    get talonSize() {
        return this.#talon.length;
    }

    /** @returns {number} */
    get discardsSize() {
        return this.discardPile.length;
    }

    /**
     * @param {(cards: Card[]) => Card[]} shuffle shuffles the array in place
     * @returns {void}
     */
    shuffle(shuffle = randomShuffleArray) {
        this.#talon = shuffle(this.#talon.concat(this.discards()));
        this.discardPile = new CardPile();
    }

    /**
     * @param {number} number
     * @param {(cards: Card[]) => Card[]} shuffle shuffles an array in place: the discards, if the talon runs out
     * @returns {Card[]}
     */
    deal(number, shuffle = randomShuffleArray) {
        if (this.#talon.length < number) {
            const remaining = this.#talon;
            this.#talon = shuffle(this.discards());
            this.discardPile = new CardPile();
            this.#talon = remaining.concat(this.#talon);
        }
        const cards = this.#talon.slice(0, number);
        this.#talon = this.#talon.slice(number);
        return cards;
    }

    /** @returns {Deck} */
    clone() {
        return new Deck(this.#talon.slice(), this.discardPile.cards);
    }

    toString() {
        return `Deck(${this.#talon}, ${this.discards()})`;
    }
}

/** @type {[number,Card][]} */
const DECK_SPEC = [
    [3, ORDER_2_LEFT_CARD],
    [4, ORDER_2_CENTER_CARD],
    [3, ORDER_2_RIGHT_CARD],
    [3, ORDER_3_LEFT_CARD],
    [4, ORDER_3_CENTER_CARD],
    [3, ORDER_3_RIGHT_CARD],
    [1, ORDER_4_LEFT_CARD],
    [1, ORDER_4_CENTER_CARD],
    [1, ORDER_4_RIGHT_CARD],
    [2, OUT_FLANKED_CARD],
    [2, COORDINATED_ATTACK_CARD],

    [4, ORDER_LIGHT_TROOPS_CARD],
    [3, ORDER_MEDIUM_TROOPS_CARD],
    [2, ORDER_HEAVY_TROOPS_CARD],
    [1, ORDER_MOUNTED_CARD],

    [3, LEADERSHIP_ANY_SECTION_CARD],
    [1, INSPIRED_LEFT_LEADERSHIP_CARD],
    [1, INSPIRED_CENTER_LEADERSHIP_CARD],
    [1, INSPIRED_RIGHT_LEADERSHIP_CARD],

    [1, DARKEN_THE_SKY_CARD],
    [2, MOVE_FIRE_MOVE_CARD],
    [1, CLASH_OF_SHIELDS_CARD],
    [2, MOUNTED_CHARGE_CARD],
    [2, DOUBLE_TIME_CARD],
    [4, LINE_COMMAND_CARD],
    [2, COUNTER_ATTACK_CARD],
    [1, FIRST_STRIKE_CARD],
    [1, RALLY_CARD],
    [1, I_AM_SPARTACUS_CARD],
];

export const THE_DECK = new Deck(deckSpecToCards(DECK_SPEC));

