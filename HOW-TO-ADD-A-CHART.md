# How to add a chart

A chart is one call to `Lab.view`. It draws with D3 version 7 (or anything else) into `ctx.el`. The lab
redraws it whenever the person, the colours, an option, the window or the light and dark theme changes,
so `draw` always starts from an empty stage.

To try one, paste it under "Add a chart" in the page. To keep it for good, save it as `views/<id>.js`
and add `<id>` to `views/list.js`.

```js
Lab.view({
  id: "ages",                 // small letters, digits and hyphens; must be unique
  name: "Age at death",       // in the list and as the title
  about: "One sentence on what it shows.",
  icon: "M4 19V9M10 19V4",    // optional, a path for a 24 by 24 line icon
  bleed: false,               // optional, true lets a map or the like reach the edges of the page
  options: {                  // optional, the controls above the chart
    depth: { label: "Generations", min: 2, max: 14, value: 8 },            // slider
    names: { label: "Show names", value: true },                           // tick box
    sort: { label: "Sort by", choices: { born: "Birth", name: "Name" }, value: "born" },
    to: { label: "And", person: (tree, focus) => tree.people[0] },          // search for a second person; gives who to start with.
                                                                            // `self: true` lets it be the person whose family is shown
  },
  draw(ctx) { /* ... */ },    // may return a function that cleans up (stops timers and so on)
});
```

## What `ctx` has

| Name | What it is |
|---|---|
| `el`, `width`, `height` | the empty stage and its size in pixels |
| `d3` | D3 version 7 |
| `tree` | the family, see below |
| `focus` | the person whose family is shown |
| `options` | the values of the chart's own controls, such as `options.depth`. A person comes as an id for `tree.get` |
| `setOption(name, value)` | change one and redraw |
| `color(person)` | the colour the reader chose for a person; use it for marks that stand for people |
| `inkOn(colour)` | black or white, whichever reads better on that colour |
| `mix(a, b, 0.3)` | a colour between two others |
| `ink`, `soft`, `line`, `grid`, `surface`, `panel` | text, quieter text, lines, faint lines, background, second background |
| `series` | four colours that stay apart for colour-blind readers, for marks that do not stand for people |
| `proofColor(code)`, `proofWords[code]` | colour and words for how sure a fact is |
| `canvas({ max, onZoom })` | gives `{ svg, g, fit }`: draw into `g`, then call `fit()`, which is false when it kept the place where the reader had zoomed to. Drag and zoom work by themselves; `onZoom(k)` tells the scale |
| `page(height)` | gives an SVG as wide as the stage, which scrolls when it is taller |
| `hover(marks, text, person)` | adds tooltip, click and keyboard to a D3 selection. `text(d)` gives a person or a list of lines; `person(d)` gives who opens in the side panel |
| `select(person)`, `setFocus(person)` | open the side panel, or show another person's family |
| `chosen()`, `onSelect(f)`, `middle()` | for charts on a canvas: who is open in the side panel, a call `f(person or null)` when that changes, and the middle `[x, y]` of the part of the stage that the panel leaves free |
| `contents([{ label, note, el }])` | a table of contents for a long page: call it last, with the element each entry jumps to. `note` is a small number behind the label. Set `contents: true` on the chart (or a function of its options), so that `width` leaves room for it |
| `wars` | what is known about soldiers in the world wars, from the file that `config.js` names under `wars`, or null. `views/wars.js` then reads the events in the tree |
| `openScan(scan, list)` | open a saved page in the viewer; `list` is what the arrows step through |
| `settle(simulation, ticks, done)` | runs a D3 force simulation and then calls `done`, where the drawing belongs. A long one shows its progress. Leave people out above about 3,000 and say so |
| `make(tag, properties, ...children)` | an HTML element, for charts made of text and pictures |
| `headline(events)` | a few words for an event, such as "Joris Halvorsen marries Femke Brinkhus" |
| `notes` | the research notes, or null for an opened file: `{ updated, searched, leads, ends }`, with people as ids for `tree.get` |
| `climate()` | the seasons in Europe from 1500 to 2002. Null while they load, and the chart is then drawn again. `at(event)` gives `{ season, year, cell, off, mean }` or null: `off` is how many °C the season differed from the average of the 20th century, `mean` that average. `climate("quiet")` shows no message while loading |
| `history()` | curated world-history and record-keeping events from `history/events.js`. Null while they load, and the chart is then drawn again. Each item has `{ year, end?, title, note?, lane, places, source?, weight }`. `history("quiet")` shows no message while loading |
| `weather` | measured weather on days of birth by person id, or null: `{ station, km, min, max, rain, snow }`. Made by `tools/make_weather.py` |
| `legend([[colour, text], ...])` | replaces the colour key above the chart; `[]` hides it |
| `empty(text)` | a sentence when there is nothing to draw |

## The family

`tree.people` and `tree.families` are lists; `tree.get(id)` finds one person.

- Person: `id, name, short, first, given, surname, sex` ("M", "F" or ""), `born, died` (years or null), `birth, death`
  (events or null), `years, dates` (as text), `living, jobs, events, parents, partners, children, siblings`
  (lists of people), `families`, `proof` (code), `parentDoubt` (text when the link to the parents is only probable), `sources`.
- Event: `type` ("Birth", "Baptism", "Death", "Burial", "Home", "Event", "Marriage"), `year, month, day` (numbers or null),
  `exact, text, place` (`{ name, full, lat, lon }` or null; `lat` and `lon` can be null), `proof`.
- Family: `partners, children, marriage` (event or null), `linkDoubt`.
- `tree.ancestry(person, depth)`: ancestors as nested nodes `{ person, gen, key, children }`, ready for `d3.hierarchy`.
  Someone who is an ancestor twice appears twice.
- `tree.ancestors(person, depth)`: each ancestor once, as `[{ person, gen }]`.
- `tree.events()`: every dated or placed event, each with `person`, and `other` for a marriage.
- `tree.scans()`: saved pictures of source pages, oldest first: `{ file, small, title, year, headline, main, facts, people, sources }`.
  `small` is a preview, `main` the events the page is about, `facts` everything taken from it. A scan can fail to load.
- `tree.paths(person, ancestor)`: every line of descent between two people.

Proof codes: `r` read in a church book, `i` found in an index, `k` found in another record,
`p` published but not checked, `t` from the tree with no record yet, `q` only probable.

## Rules

- Keep 16 px free at the left and right of the stage: that lines the chart up with the title and the controls.
- Many dates and places are missing. Leave those people out and say how many, never guess a value.
- Show probable people and links as probable: a dashed line, or the proof colours.
- Living people have only a birth year. Do not work out more about them.
- Use the colours above, so that the light and the dark theme both work.
- Nothing can be loaded from the internet, except libraries from cdnjs.cloudflare.com or cdn.jsdelivr.net/npm.

## Measured weather

`python3 tools/make_weather.py family.ged weather.json` looks up the weather on each day of birth in NOAA's archive of
weather stations. It downloads whole station files and searches them on your computer, so no date, place or name is
sent. Put the result beside the page and name it in `config.js` as `weather: "weather.json"`. It holds family data,
so keep it private.
