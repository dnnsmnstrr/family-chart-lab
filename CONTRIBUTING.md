# Contributing

New charts, fixes and ideas are welcome. You don't have to write code: a link or a picture of a chart you like
is enough to [suggest one](https://github.com/dnnsmnstrr/family-chart-lab/issues/new/choose).

## Keep real families out

Everything here is public, and a family tree names living people. Please don't put your own GEDCOM file,
screenshots of your tree or real names into issues, pull requests or commits. Use the invented sample family
that the lab opens with, or make something up.

## Add a chart

1. Try it first: open [the lab](https://dnnsmnstrr.github.io/family-chart-lab/), choose "Add a chart" and paste your
   code. [HOW-TO-ADD-A-CHART.md](HOW-TO-ADD-A-CHART.md) lists everything a chart can use. You can also give that
   page to an AI assistant together with a picture of the chart you want.
2. Fork the repository, save the chart as `views/<id>.js` and add its id to `views/list.js`.
3. Look at it on your computer. There is nothing to install or build:

   ```
   python3 -m http.server
   ```

   Then open http://localhost:8000 and check the light and the dark theme, a narrow window, and a person without
   parents or dates.
4. Commit, run `python3 tools/check.py`, and open a pull request with a picture of the chart.

`tools/check.py` refuses any file that is not on its list. If you need a new kind of file, add it to `ALLOWED`
there and say why in the pull request.

## Ideas and code by others

Credit where an idea came from in `views/links.js` and the README. Only copy code if its license allows it, and
keep its license text in `lib/`.

Your contribution is published under this repository's [MIT License](LICENSE).
