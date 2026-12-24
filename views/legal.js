/* Not a chart: who runs this site and what happens to visitors' data. Only listed where config.js asks for it.
   Keep it true: a new outside request, stored value or tracker has to be named here. */
Lab.view({
  id: "legal",
  name: "Legal notice",
  about: "What this site is, and what happens to your data.",
  icon: "M12 3v18M7 21h10M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z",
  extra: true,
  draw({ el, make, legend }) {
    legend([]);
    const link = (text, href) => make("a", { href, target: "_blank", rel: "noopener", textContent: text });
    const parts = [
      ["About this site", ["A private hobby project. It is free to use, has no advertising and sells nothing. The project's page on GitHub has a Buy Me a Coffee link for voluntary support, and nothing here depends on it. The code is open under the ", link("MIT License", "https://github.com/dnnsmnstrr/family-chart-lab/blob/main/LICENSE"), "."]],
      ["Contact", ["Questions, mistakes and requests: ", link("open an issue on GitHub", "https://github.com/dnnsmnstrr/family-chart-lab/issues"), ". Issues are public, so leave out private details."]],
      ["Your family tree file", ["A file you open is read in your browser. It is not uploaded, and it is gone when you close or reload the page. Family trees name living people, so take care with screenshots and with who can see your screen."]],
      ["What your browser keeps", ["The page remembers your settings and the charts you add in your browser's own storage. That includes the chart you last looked at and the file's internal number for a person shown, but no names or dates. Nobody else can read it, and clearing the site data in your browser removes it. The site sets no cookies and counts no visits."]],
      ["Hosting", ["The site is hosted on GitHub Pages. GitHub logs the IP addresses of visitors for security, also of those without a GitHub account. More in the ", link("GitHub Privacy Statement", "https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement"), ". The page itself loads nothing from anywhere else."]],
      ["Charts you add yourself", ["The code of a chart you paste in runs in this page. It can see the family tree you have open and could load things from other sites, so only run code you trust."]],
      ["The sample family", ["Every person, date, source and record page in the sample is made up. Any likeness to real people is a coincidence."]],
      ["No warranty", ["The charts are made with care, but may be wrong or stop working. Check anything important against the original records. Links lead to sites run by others, who are responsible for what is there."]],
    ];
    el.append(make("div", { className: "links" }, ...parts.map(([title, text]) => make("section", {}, make("h3", { textContent: title }), make("div", {}, ...text)))));
  },
});
