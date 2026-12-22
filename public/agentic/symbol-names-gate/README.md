# Symbol names gate

A one-file check you can copy into another site. It allows a short list of names you pass in, and refuses a sentence.

Licence: Apache-2.0. See the SPDX line in `symbol-names-gate.js`. Copy that file on its own. It does not import an app, and it does not contain a name list.

## Use

```js
import { checkSymbolNames } from "./symbol-names-gate.js";

const names = checkSymbolNames("one, two", { allowed: ["one", "two"] });
if (!names.ok) {
  // Do not send the text.
}
```

`names.symbols` is the list that passed. A failed check returns a short reason and does not echo the text you passed in.

`allowed` is required. The default maximum is 8 names. Pass `{ allowed, max }` to change the maximum.

The check allows words made of the letters a to z, separated by commas. A hyphen does not pass. The dictionary peer in this kit uses ids such as `snakes` and `water`. The peer's own check reads that file and also accepts a few aliases, such as `snake`. This gate stays on letter-only words, which is what keeps a sentence out.

Run this check before you send text to another site. The visitor still agrees on the consent card. The card shows the start of the request, so send only the names that passed.

## Test

From the root of this kit, run `npm test`. The tests use Node's built-in test runner.
