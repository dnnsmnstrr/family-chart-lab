# For agents

A page of family tree charts in plain JavaScript with D3. No build step, no packages, no framework. It opens with an invented sample family.
The site at https://dnnsmnstrr.github.io/family-chart-lab/ is published from `main`.

## Rules

1. **No real family data, ever.** Everything here is public, and so is every commit. No GEDCOM files, names, places or screenshots of a real
   tree in files, commit messages, issues or pull requests. If you were given a real tree to test with, keep it outside this folder.
2. **Never push to `main` yourself.** A push publishes the site. Open a pull request; the maintainer checks it once more before it goes out.
3. **Never edit `sample/` by hand.** Change `tools/make_sample.py` and run `python3 tools/make_sample.py`.
4. **The page never sends a visitor's file anywhere.** If you add an outside request, a stored value or a tracker, say so in `views/legal.js`, and expect to be asked why.
5. Copy code by others only if its license allows it. Keep the license in `lib/`, and credit ideas in `views/links.js` and the README.

## Where things are

| File | What it is |
|---|---|
| `HOW-TO-ADD-A-CHART.md` | everything a chart can use, and the rules for charts. Read it before writing one |
| `views/<id>.js` | one chart each; `views/list.js` lists them in order |
| `lab.js` | the page around the charts: controls, side panel, colours, `Lab.view` |
| `gedcom.js` | reads GEDCOM 5.5.1 and 7 into people, families and events |
| `config.js` | which tree the page opens with |
| `tools/check.py` | lists the files that may be published. A new kind of file has to be added to `ALLOWED`, or publishing stops |
| `tools/make_card.cjs` | draws the icons, the preview card and the README pictures |

## Try it and check it

```sh
python3 -m http.server                                               # then open http://localhost:8000
python3 tools/check.py                                               # reads what git tracks, so git add new files first
for f in *.js views/*.js tools/*.cjs; do node --check "$f"; done
```

There are no other tests, so look at the page: light and dark theme, phone width, and a person without parents or dates.

## What makes a good chart here

- It can be explored. A still picture is not worth adding.
- It shows gaps and doubt honestly: say how many people were left out for a missing date, and draw probable links as probable.
- It works out nothing about living people beyond a birth year.
