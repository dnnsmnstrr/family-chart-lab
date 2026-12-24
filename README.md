# Family chart lab

A workbench for trying out charts of a family tree: fan chart, pedigree, all relatives, how two people are
connected, lifelines, timeline, map, network, surnames, birthdays, chronicle, scanned records, evidence and
research by branch.

**[Open the lab](https://dnnsmnstrr.github.io/family-chart-lab/)**

It opens with an invented sample family. Choose **Open file** to see your own tree from a GEDCOM file
(5.5.1 or 7). The file is read in your browser and never uploaded.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/lab-dark.png">
  <img src="docs/lab-light.png" alt="The lab showing a fan chart of the invented sample family, with the list of charts on the left">
</picture>

## Add a chart

A chart is one call to `Lab.view`, drawn with [D3](https://d3js.org). Paste one under "Add a chart" in the page
to try it. [HOW-TO-ADD-A-CHART.md](HOW-TO-ADD-A-CHART.md) describes everything a chart can use. To keep a chart,
save it as `views/<id>.js` and add its name to `views/list.js`.

Have an idea, or want to share a chart? See [CONTRIBUTING.md](CONTRIBUTING.md), or
[suggest one](https://github.com/dnnsmnstrr/family-chart-lab/issues/new/choose) without writing any code.

## Run it yourself

There is nothing to build. Serve the folder and open it:

```
python3 -m http.server
```

To have your own copy open with your own family, change `config.js`. Keep that copy private: a family tree
names living people.

## The sample family

`tools/make_sample.py` invents every person, date, source and record page in `sample/`. Before each publish,
`tools/check.py` makes the sample again and compares it, and refuses any file that is not on its list, so that
real family data can't be published by accident. `tools/make_card.cjs` draws the icons and the preview card from it. A push to `main` publishes the site.

## Where the ideas came from

- [Kindred](https://github.com/abullard1/kindred) (MIT): the start of this lab. The fan chart and pedigree layouts
  are ported from it, and the timeline by decades follows it.
- [Topola](https://github.com/PeWu/topola) and its [viewer](https://pewu.github.io/topola-viewer/): the idea for "All relatives".
- [Kinship Bloom](https://createwithhao.github.io/app-kinship-bloom/?lang=en): the idea for "Connection".
- [Tyler Beauchamp's family tree video](https://x.com/TylerJBeauchamp/status/2135126507156906114): the ideas for
  "Scans", "Chronicle" and the fuller panel about a person.
- [Family History Starter](https://github.com/IsaacGemal/family-history-starter): the idea for "Research by branch".

## Other tools worth a look

- [Life Threads](https://anttiluode.github.io/LifeThreads/): the family in 3D, every life a thread.
- [gedcom-tools](https://github.com/thememorypalace/gedcom-tools): checks and converts GEDCOM files on your computer.
- [SchriftLotse](https://github.com/lukaskreibig/schriftlotse): reads old German handwriting and print on a Mac.
- [family-chart](https://github.com/donatso/family-chart): a D3 library for family trees made of cards.
- [Gramps](https://github.com/gramps-project/gramps) and [webtrees](https://github.com/fisharebest/webtrees): full genealogy programs, for the desktop and for a server.
- [awesome-gedcom](https://github.com/todrobbins/awesome-gedcom): a long list of more.

## License

MIT, see [LICENSE](LICENSE). Work by others in this repository keeps its own license:

- Parts of `views/fan.js`, `views/pedigree.js` and `views/timeline.js` come from Kindred, MIT License: `lib/kindred-LICENSE.txt`.
- D3 7, ISC License: `lib/d3-LICENSE.txt`.
- The Schibsted Grotesk typeface, SIL Open Font License: `fonts/schibsted-grotesk-LICENSE.txt`.
- The map is made from [Natural Earth](https://www.naturalearthdata.com), public domain.
