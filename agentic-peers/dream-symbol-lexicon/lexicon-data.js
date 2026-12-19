// SPDX-License-Identifier: Apache-2.0
// Grounded amaphupho dream-symbol entries for this peer.
// Names come from the public pages at https://www.amaphupho.co.za/dream-meaning/
// A language name is included only when that page lists it.
// Readings are short reflections for this kit. They are not predictions.
// Do not put a person's dream in this file.

export const LEXICON = {
  snakes: {
    reading: "In Zulu, Xhosa and Sotho accounts, a snake is often read as an ancestor making contact. A calm visit and a frightening snake are not the same, and one dream is not a calling.",
    related: ["ancestors", "water"],
    curatedReading: "Public amaphupho page: https://www.amaphupho.co.za/dream-meaning/snakes. Repeated snake dreams are a well-known sign of a healer calling in those accounts. Diviners still ask whether the snake felt ancestral or threatening. This is context for reflection, not a prediction.",
    names: {
      isiZulu: "inyoka",
      isiXhosa: "inyoka",
      Sesotho: "noha",
    },
    aliases: ["snake"],
  },
  water: {
    reading: "Zulu and Xhosa accounts tie repeated water and river dreams to the calling to train as a healer. Dreams differ from one person to the next, so water is a prompt to reflect, not a verdict.",
    related: ["river", "snakes"],
    curatedReading: "Public amaphupho page: https://www.amaphupho.co.za/dream-meaning/water. The page lists the isiZulu name and does not list an isiXhosa or Sesotho name.",
    names: {
      isiZulu: "amanzi",
    },
  },
  ancestors: {
    reading: "In Zulu thought, dreams are a main way the amadlozi reach the living with wishes, advice, warnings or news. Not every dream is read as coming from the ancestors.",
    related: ["snakes", "cattle"],
    curatedReading: "Public amaphupho page: https://www.amaphupho.co.za/dream-meaning/ancestors. The page lists the isiZulu name and does not list an isiXhosa or Sesotho name.",
    names: {
      isiZulu: "amadlozi",
    },
    aliases: ["ancestor"],
  },
  cattle: {
    reading: "In Zulu and Xhosa accounts, a cow, ox or bull in a dream is often read as a message from the ancestors, sometimes about a ritual debt. Colour readings are not given here.",
    related: ["ancestors", "house"],
    curatedReading: "Public amaphupho page: https://www.amaphupho.co.za/dream-meaning/cattle. Sesotho dream evidence on that page is thin, so the Sesotho word is a name only.",
    names: {
      isiZulu: "inkomo",
      isiXhosa: "inkomo",
      Sesotho: "kgomo",
    },
    aliases: ["cow", "cows"],
  },
  house: {
    reading: "Published accounts on the amaphupho house page record houses mainly in calling dreams, or in one dream about repairing an ancestral house. They do not give a general meaning for a new, burning or falling house.",
    related: ["cattle", "river"],
    curatedReading: "Public amaphupho page: https://www.amaphupho.co.za/dream-meaning/house. The page lists the isiZulu name and does not list an isiXhosa or Sesotho name.",
    names: {
      isiZulu: "indlu",
    },
    aliases: ["houses"],
  },
  river: {
    reading: "Xhosa accounts link being under a river with diviner training for people already in a calling. Other Zulu-related accounts record different readings. No single meaning is established.",
    related: ["water", "house"],
    curatedReading: "Public amaphupho page: https://www.amaphupho.co.za/dream-meaning/river. The page lists the isiZulu name and does not list an isiXhosa or Sesotho name.",
    names: {
      isiZulu: "umfula",
    },
    aliases: ["rivers"],
  },
};

export const SYMBOL_IDS = Object.keys(LEXICON);
