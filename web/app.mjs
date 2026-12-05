import {communityMap} from './community-map.mjs';
import { by, choices, el, row, csv } from "./common.mjs";
import { counts } from "./model.mjs";
let data, drawMap;
function period() {
  return data.periods.find((p) => p.start === by("week").value);
}
function setTypes() {
  const types = [...new Set(period().rows.map((r) => r[1]))].sort();
  choices(
    "type",
    [["", "All request types"], ...types.map((v) => [v, v])],
    by("type").options.length ? by("type").value : "Street Surface Maintenance",
  );
  setAreas();
}
function matching() {
  return period().rows.filter(
    (r) => !by("type").value || r[1] === by("type").value,
  );
}
function setAreas() {
  const areas = [...new Set(matching().map((r) => r[2]))].sort();
  choices(
    "area",
    [["", "All communities"], ...areas.map((v) => [v, v])],
    by("area").value,
  );
  render();
}
function render() {
  const selected = matching().filter(
      (r) => !by("area").value || r[2] === by("area").value,
    ),
    c = counts(selected);
  const title = el("strong", c.total.toLocaleString("en-CA"));
  const area = by("area").value || "All communities";
  const total = el("p", c.total === 1 ? " request" : " requests");
  total.className = "total";
  total.prepend(title);
  by("report-title").textContent = area;
  const bars = [
    ["Marked closed", c.closed],
    ["Resolution recorded", c.resolution],
    ["Custom details recorded", c.detail],
  ].map(([label, count]) => {
    const share = c.total ? count / c.total : 0;
    const part = el("div");
    part.className = "measure";
    const value = el("b", count + (c.total ? " · " + Math.round(100 * share) + "%" : ""));
    const track = el("div"), fill = el("span");
    track.className = "track";
    fill.style.width = (100 * share) + "%";
    track.append(fill);
    part.append(el("span", label), value, track);
    return part;
  });
  const time = el("p", "Median time to closure");
  time.className = "time";
  const days = c.elapsed === null ? "Unavailable" :
    c.elapsed.toLocaleString("en-CA", { maximumFractionDigits: 2 }) + (c.elapsed === 1 ? " day" : " days");
  const timed = selected.filter(r => r[4] === "CLOSED" && Number.isFinite(r[5])).length;
  time.append(el("strong", days), el("small", timed + " closed " +
    (timed === 1 ? "request" : "requests") + " with valid dates"));
  by("stats").replaceChildren(total, ...bars, time);
  by("coverage").textContent =
    c.resolution +
    " of " +
    c.total +
    " requests include a resolution entry. " +
    c.detail +
    " have at least one custom detail row. Closure is an administrative status.";
  const grouped = new Map();
  for (const r of selected) {
    if (!grouped.has(r[2])) grouped.set(r[2], []);
    grouped.get(r[2]).push(r);
  }
  drawMap(grouped);
  by("all-communities").disabled = !by("area").value;
  by("summary").replaceChildren(
    ...[...grouped]
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([name, records]) => {
        const g = counts(records);
        const tr = row([name, g.total, g.closed, g.resolution, g.detail]);
        if (name && !by("area").value) {
          const button = el("button", name);
          button.type = "button";
          button.setAttribute("aria-label", "Show " + name + " requests");
          button.onclick = () => {
            by("area").value = name;
            render();
            by("area").focus();
          };
          tr.firstChild.replaceChildren(button);
        }
        return tr;
      }),
  );
  const issues = new Map();
  for (const r of selected)
    for (const issue of r[9] ?? [])
      issues.set(issue, (issues.get(issue) ?? 0) + 1);
  by("issue-coverage").textContent =
    selected.filter((r) => r[9]?.length).length +
    " of " +
    c.total +
    " selected requests have a recognized litter issue. A request can list more than one category.";
  by("issues").replaceChildren(
    ...[...issues]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([issue, total]) => row([issue, total])),
  );
  by("issue-table").hidden = issues.size === 0;
  by("rows").replaceChildren(
    ...selected.map((r) =>
      row([
        r[0],
        r[3],
        r[2],
        r[1],
        r[4] || "Unreported",
        r[5] ?? "—",
        r[6] ? "Yes" : "No",
        r[7].join(", ") || "No matching row",
        r[9]?.join(" / ") || "—",
      ]),
    ),
  );
  by("csv").onclick = () =>
    csv("streetwork-" + period().start + ".csv", [
      [
        "request_id",
        "category",
        "community",
        "received_utc",
        "status",
        "days_to_close",
        "resolution_present",
        "custom_fields",
        "work_order_flag",
        "litter_issues",
        "retrieved",
      ],
      ...selected.map((r) => [
        ...r.slice(0, 7),
        r[7].join(" / "),
        r[8],
        (r[9] ?? []).join(" / "),
        data.retrieved,
      ]),
    ]);
}
try {
  const res = await fetch("./data/requests.json");
  if (!res.ok) throw Error();
  data = await res.json();
  by("meta").textContent =
    data.count +
    " requests in " +
    data.periods.length +
    " selected weeks · Retrieved " +
    data.retrieved +
    " UTC · Newest source intake " +
    data.sourceThrough;
  choices(
    "week",
    data.periods.map((p) => [p.start, p.start + " to " + p.end]),
    data.periods[0].start,
  );
  by("week").onchange = setTypes;
  by("type").onchange = setAreas;
  by("area").onchange = render;
  by("work").hidden = false;
  const selectCommunity = name => { by("area").value = name; render(); };
  drawMap = communityMap(data.communities || {}, selectCommunity);
  by("all-communities").onclick = () => {
    selectCommunity("");
    by("area").focus();
  };
  by("inspect").onclick = (event) => {
    event.preventDefault();
    const details = by("records").querySelector("details");
    details.open = true;
    details.querySelector("summary").focus();
    details.scrollIntoView({block:"start"});
  };
  setTypes();
} catch {
  by("meta").textContent =
    "The request snapshot could not load. Open the source below or reload.";
}
