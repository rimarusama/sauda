# Sauda

A 3D buyout game set on Mumbai's Marine Drive. *Sauda* means a deal.

![The title screen: Marine Drive at night, with company towers lit up along the bay](screenshot.jpg)

You run a fund with ₹500 crore and 24 quarters. Win live bidding wars for companies with borrowed money, fix them, survive a credit crunch, and sell. Finish richer than three rival funds.

All companies, funds and people in the game are made up.

## Run it

There is nothing to install or build, but the page has to come from a web server (opening `index.html` directly won't work):

```sh
python3 -m http.server
```

Then open http://localhost:8000. It needs a browser with WebGL 2. Your game is saved in that browser.

## Test the rules

```sh
node test/sim.test.mjs
```

Bots play many funds in different styles. The test prints how each style does and reports any money or save errors.

## Where things are

| File | What it does |
| --- | --- |
| `js/sim.js` | The rules: prices, loans, auctions, rivals, the economy. No graphics |
| `js/data.js`, `js/events.js` | Companies, rivals, partners and events |
| `js/main.js` | Screens and the flow of the game |
| `js/world.js`, `js/city.js`, `js/towers.js`, `js/glsl.js` | The 3D bay, seasons and towers |
| `js/sound.js` | Music and sounds, all generated in the browser |

## Credits

[three.js](https://threejs.org) 0.187 (MIT), trimmed and minified in `vendor/`. Fonts are under the SIL Open Font License. Licence texts sit next to the files.
