// SPDX-License-Identifier: Apache-2.0
// Example readings shared with other agent sites. The example text is public,
// so every caller may use the read. The raw request is not echoed.
import { lookupSymbols } from "../lexicon.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register(BridgeActions.lookupAction());
  }

  static lookupAction() {
    return {
      name: "lookup_symbols",
      description: "Look up a short example reading for symbol ids. Pass a comma-separated list such as example-symbol, example-second. Do not pass a dream. Returns the reading and the attribution, or ok false when an id is not in the example file.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["symbols"],
        properties: {
          symbols: {
            type: "string",
            maxLength: 80,
            description: "Comma-separated symbol ids from the example file. Not a dream.",
          },
        },
      },
      execute: (args) => lookupSymbols(args?.symbols),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
