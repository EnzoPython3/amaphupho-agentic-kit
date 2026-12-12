// SPDX-License-Identifier: Apache-2.0
// EXAMPLE DATA. This file is not a glossary.
// The three entries are made-up stand-ins so the page and the name check
// have something to load. Replace them with your own entries.
// Do not put a person's dream in this file.
//
// Format
// ------
// One object. Each key is a symbol id: lowercase letters, hyphens allowed,
// such as "example-symbol". Each value is an object:
//
//   reading          string   a short sentence you wrote
//   related          array    other ids in this same file
//   curatedReading   string   leave "" until a person has checked a longer text
//   names            object   optional. A label mapped to a word, for example
//                             { "example-language": "example-word" }.
//                             Omit names when you have none.
//
// The page, symbol-gate.js and lexicon.js all read this object.

export const EXAMPLE_LEXICON = {
  "example-symbol": {
    reading: "Example only. A stand-in sentence so the page has something to show.",
    related: ["example-second"],
    curatedReading: "",
  },
  "example-second": {
    reading: "Example only. Another stand-in. This is not a meaning from a glossary.",
    related: ["example-symbol"],
    curatedReading: "",
  },
  "example-third": {
    reading: "Example only. A third stand-in, with no related ids.",
    related: [],
    curatedReading: "",
    names: {
      "example-language": "example-word",
    },
  },
};
