/* Not a chart: where the ideas came from, and other tools worth a look. */
Lab.view({
  id: "links",
  name: "Inspiration and tools",
  about: "Where the ideas in this lab came from, and other tools worth a look.",
  icon: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  extra: true,
  draw({ el, make, legend }) {
    legend([]);
    const groups = [
      ["Where the ideas came from", [
        ["Kindred", "https://github.com/abullard1/kindred", "The start of this lab. The layouts of the fan chart and the pedigree are ported from it, and the timeline by decades follows it."],
        ["Topola Viewer", "https://pewu.github.io/topola-viewer/", "Classic family tree charts from a GEDCOM file, by Przemek Więch. The idea for All relatives."],
        ["Storigin", "https://github.com/etienne0101/storigin", "Turns a GEDCOM file into an illustrated site, by etienne0101. The ideas for Weather at birth, River of trades, In numbers, Every life and Booklet, and the climate data."],
        ["Ancestella", "https://ancestella.com/sky/", "Turns a GEDCOM file into a picture of a starry sky. The idea for Night sky."],
        ["Kinship Bloom", "https://createwithhao.github.io/app-kinship-bloom/?lang=en", "Pick two people and the path between them lights up. The idea for Connection."],
        ["Tyler Beauchamp's family tree video", "https://x.com/TylerJBeauchamp/status/2135126507156906114", "The ideas for Scans, Chronicle and the fuller panel about a person."],
        ["Found", "https://github.com/0xBreadguy/found", "A family archive that shows how strong its proof is. The idea for the least proven person in Connection."],
        ["Proeger family", "https://proegerfamily.com/", "A fan chart that hatches what is only probable, leaves places for unknown parents and counts each generation. Our fan chart now does the same."],
        ["Family Folio", "https://family-folio-83e74.heshiebee.chatgpt.site/?view=tree", "The idea for brothers and sisters inside the fan chart."],
        ["Samuel Spike's family tree video", "https://x.com/samspike_/status/2135941034236621101", "One set of dots that travels between the views. The idea for Moving dots."],
        ["Family History Starter", "https://github.com/IsaacGemal/family-history-starter", "A blank kit for researching a family, with a plan and a place to track sources. The idea for Research by branch."],
        ["Tracery Genealogy Toolkit", "https://github.com/Tracery-Genealogy/genealogy-toolkit", "A plain-text genealogy vault and static site for AI-assisted research. The ideas for World history, Lifespans and Given names, and the curated world-history events."],
      ]],
      ["Other tools that open a GEDCOM file", [
        ["Life Threads", "https://anttiluode.github.io/LifeThreads/", "The family in 3D, by Antti Luode. Every life is a thread and height is time."],
        ["gedcom-tools", "https://github.com/thememorypalace/gedcom-tools", "Checks GEDCOM files and converts between versions 5.5.1 and 7, on your own computer."],
        ["family-chart", "https://github.com/donatso/family-chart", "A D3 library for family trees made of cards, to build into a page of your own."],
        ["Gramps", "https://github.com/gramps-project/gramps", "A full genealogy program for the desktop, free and open source."],
        ["webtrees", "https://github.com/fisharebest/webtrees", "A family tree website to run on your own server and work on together."],
      ]],
      ["For old handwriting, and for more", [
        ["SchriftLotse", "https://github.com/lukaskreibig/schriftlotse", "Reads old German handwriting and print on a Mac, and searches your scans."],
        ["awesome-gedcom", "https://github.com/todrobbins/awesome-gedcom", "A long list of tools and libraries for GEDCOM files."],
      ]],
      ["What this lab is built with", [
        ["D3", "https://d3js.org", "Draws the charts."],
        ["Natural Earth", "https://www.naturalearthdata.com", "The coastlines, rivers and towns on the map."],
        ["Schibsted Grotesk", "https://github.com/schibsted/schibsted-grotesk", "The typeface."],
      ]],
    ];
    el.append(make("div", { className: "links" }, ...groups.map(([title, items]) => make("section", {}, make("h3", { textContent: title }),
      make("ul", {}, ...items.map(([name, href, text]) => make("li", {}, make("a", { href, target: "_blank", rel: "noopener", textContent: name }), make("div", { textContent: text }))))))));
  },
});
