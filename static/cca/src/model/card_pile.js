/**
 * Some cards in one place: the discards or, as a Hand, the cards of a player.
 * During play, use moveCard to take a card from a pile and put it in another.
 */
export class CardPile {
    /** @param {Card[]} cards */
    constructor(cards = []) {
        this.cards = cards.slice();
    }

    *[Symbol.iterator]() {
        yield* this.cards;
    }

    /** @param {Card} card */
    add(card) {
        this.cards.push(card);
    }

    /**
     * Removes the copy of the card that was added last
     * @param {Card} card
     * @throws {Error} if the card is not in the pile
     */
    remove(card) {
        const index = this.cards.lastIndexOf(card);
        if (index === -1) throw new Error(`The card ${card.name} is not in this ${this.constructor.name}`);
        this.cards.splice(index, 1);
    }

    get length() {
        return this.cards.length;
    }
}

/**
 * A card is in one place at any time: it leaves a pile when it enters another
 * @param {Card} card
 * @param {CardPile} from
 * @param {CardPile} to
 * @returns {void}
 * @throws {Error} if the card is not in the pile it should leave; then nothing moves
 */
export function moveCard(card, from, to) {
    from.remove(card);
    to.add(card);
}
