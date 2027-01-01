# Agent instructions

A fork of [spsneo/ha-picturebook-card](https://github.com/spsneo/ha-picturebook-card):
a Home Assistant dashboard card. It runs with the rights of the signed-in user.

## This repository is public

No real names, entity IDs, addresses, URLs, calendars or floor plans, in code, tests,
pictures, commits or pull requests. Test homes are invented. Keep features generic; a
particular home is set up in the dashboard's YAML, not here.

Issues for this fork are tracked in the owner's private operations repository,
`GokhanOzdamar/GoozHome`. Refer to them by number only.

## Code

- `src/` is the source. `dist/ha-picturebook-card.js` is built from it and committed;
  never edit it by hand.
- No packages at run time and no browser storage. No network calls except to Home Assistant
  through `hass`, and those only read, apart from the commands below.
- Anything that sends a command must ignore unavailable entities, and a touch must never
  send a command by accident.
- Keep LF line endings (`.gitattributes` does this). With CRLF the build leaves `import`
  lines in `dist/`.

## Build and test

- `node build.mjs` writes `dist/`.
- `node --test test/*.test.mjs` runs the tests after a build. The browser tests are
  skipped without Playwright: `npm i --no-save playwright && npx playwright install chromium`.
  A skipped test is not a pass.
- The upstream test `an AC with the modes auto and heat_cool gives each button its own
  name` fails now and then. Run again before you trust or dismiss it.
- For a change you can see, check `demo/index.html?home=8&layout=wall` and `&layout=phone`
  in a browser.

## Change and release

1. Branch from `main` and have someone other than the author review the diff.
2. Set `version` in `package.json` to the next `<upstream>-gooz.<n>` and build.
3. Merge to `main`, then create a GitHub release `v<version>`. Home Assistant installs
   from releases.
4. Installing a release into Home Assistant is a live change. It is made and recorded
   from `GoozHome`, not from here.

To take upstream changes, merge `spsneo/ha-picturebook-card` `main`, rebuild, test and
review the whole upstream diff before releasing.
