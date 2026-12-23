import React, { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Globe2,
  Map as MapIcon,
  GitCompareArrows,
  Network as NetworkIcon,
  ChartNoAxesCombined,
  Search,
  Layers3,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  ArrowRight,
  Info,
  X,
  ArrowLeftRight,
  MapPin,
  Database,
} from "lucide-react";
import { Government, Events, RecordPanel, isConflict } from "./Politics";
import MapView from "./Map";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles.css";
const Network = lazy(() => import("./Network")),
  Insights = lazy(() => import("./Insights"));
const flags = import.meta.glob(
  "/node_modules/flag-icons/flags/4x3/{pk,cn,in,th,vn,bd,jp,kr,id,my,kz,ir,sa,ae,qa,kw,bh,om,iq,sy,lb,jo,ps,il,ye,tr,eg}.svg",
  { eager: true, query: "?url", import: "default" },
);
const fmt = (n) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(n);
const money = (n) => (n == null ? "—" : "$" + fmt(n));
function Flag({ c }) {
  return (
    <img
      alt=""
      className="flag"
      src={
        flags[
          "/node_modules/flag-icons/flags/4x3/" + c.iso2.toLowerCase() + ".svg"
        ]
      }
    />
  );
}
async function request(path, opt = {}) {
  const r = await fetch("/api/" + path, opt);
  if (r.status === 204) return;
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Could not load data.");
  return d;
}
function Picker({ value, select, options, label }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => select(e.target.value)}
    >
      {options.map((c) => (
        <option key={c.code} value={c.code}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
function Compare({ a, b, data, common, byCode, swap }) {
  const trade = (x, y) =>
    data.trade.find((t) => t.exporter === x.code && t.destination === y.code)
      ?.usd;
  const orgs = (c) =>
    data.members.filter((m) => m.country === c.code).map((m) => m.org);
  const shared = orgs(a).filter((o) => orgs(b).includes(o));
  return (
    <div className="split">
      <section className="card">
        <div className="pair">
          <div>
            <Flag c={a} />
            {a.name}
          </div>
          <button aria-label="Swap countries" onClick={swap}>
            <ArrowLeftRight />
          </button>
          <div>
            <Flag c={b} />
            {b.name}
          </div>
        </div>
        {[
          [a.capital, "Capital", b.capital],
          [a.currency, "Currency", b.currency],
          [fmt(a.population), "Population", fmt(b.population)],
          [money(a.gdp), "GDP", money(b.gdp)],
          [money(trade(a, b)), "Exports to the other", money(trade(b, a))],
          [orgs(a).length, "Memberships", orgs(b).length],
        ].map(([x, t, y]) => (
          <div className="row pair-value" key={t}>
            <b>{x}</b>
            <span>{t}</span>
            <b>{y}</b>
          </div>
        ))}
        <div className="govpair">
          {[a, b].map((c) => (
            <Government
              key={c.code}
              compact
              gov={data.governments.find((g) => g.country === c.code)}
            />
          ))}
        </div>
        {[a.code, b.code].some((c) => ["SYR", "YEM"].includes(c)) && (
          <p className="note">
            Syria and Yemen use UN National Accounts GDP estimates.
          </p>
        )}
        <h3>Shared organizations</h3>
        <p>{shared.join(" · ") || "None in this dataset."}</p>
        <h3>
          Joint events · {data.year === 2020 ? "2020" : "2020–" + data.year}
        </h3>
        <Events
          items={data.politics.filter(
            (e) => e.actors.includes(a.code) && e.actors.includes(b.code),
          )}
          byCode={byCode}
          empty="No shared event in the selected records. A missing entry does not indicate an absence of relations."
        />
      </section>
      <section className="card">
        <h2>Shared export markets</h2>
        <p>Ranked by combined annual exports in current US dollars.</p>
        <div className="row thirds">
          <span>Destination</span>
          <span>{a.code}</span>
          <span>{b.code}</span>
        </div>
        {common.map((t) => (
          <div className="row thirds" key={t.market}>
            <span>
              <Flag c={byCode[t.market]} />
              {byCode[t.market].name}
            </span>
            <b>{money(t.a)}</b>
            <b>{money(t.b)}</b>
          </div>
        ))}
        {!common.length && (
          <p>
            No shared flows recorded for {data.year}. Export data covers
            2020–2024.
          </p>
        )}
      </section>
    </div>
  );
}
const west = (c) => ["Western Asia", "North Africa"].includes(c.region);
const fold = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "");
const alias = {
  TUR: "Turkey Turkiye",
  ARE: "UAE Emirates Dubai",
  SAU: "KSA",
  PSE: "West Bank Gaza Palestine",
  YEM: "Sanaa",
  SYR: "Syrian Arab Republic",
};
function App() {
  const [focus, setFocus] = useState(false);
  const [view, setView] = useState("Atlas"),
    [code, setCode] = useState("PAK"),
    [other, setOther] = useState("IND"),
    [year, setYear] = useState(2024),
    [data, setData] = useState(null),
    [list, setList] = useState([]),
    [mode, setMode] = useState("politics"),
    [org, setOrg] = useState(""),
    [q, setQ] = useState(""),
    [searching, setSearching] = useState(false),
    [modal, setModal] = useState(""),
    [error, setError] = useState("");
  function comparePair(actors) {
    const peer = actors.find((x) => x !== code);
    if (peer) {
      setOther(peer);
      setView("Compare");
    }
  }
  function choose(c, fromSearch = false) {
    if (!west(data.countries.find((x) => x.code === c))) setFocus(false);
    else if (fromSearch === true) setFocus(true);
    if (c === other) setOther(code);
    setCode(c);
    setOrg("");
    setSearching(false);
    setQ("");
    setModal("");
  }
  function show(m) {
    setModal(m);
  }
  useEffect(() => {
    let live = true;
    setError("");
    request("atlas/" + year)
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [year]);
  useEffect(() => {
    let live = true;
    setList([]);
    const url =
      view === "Compare"
        ? "compare/" + code + "/" + other + "/" + year
        : view === "Network"
          ? "paths/" + code + "/" + year
          : null;
    if (url)
      request(url)
        .then((d) => {
          if (live) setList(d);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [view, year, code, other]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") {
        show("");
        setSearching(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  if (error)
    return (
      <main className="loading">
        <Database />
        <h2>Connection issue</h2>
        <p>{error}</p>
        <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  if (!data)
    return (
      <main className="loading">
        <Globe2 />
        Opening the atlas…
      </main>
    );
  const { countries, members, trade, organizations } = data,
    byCode = Object.fromEntries(countries.map((c) => [c.code, c])),
    active = byCode[code];
  const myOrgs = members.filter((m) => m.country === code).map((m) => m.org);
  const exports = trade.filter((t) => t.exporter === code);
  const top = exports.slice(0, 5);
  const political = mode === "politics" || mode === "conflicts";
  const chosenEvents = data.politics.filter(
    (e) => e.year === data.year && isConflict(e) === (mode === "conflicts"),
  );
  const peers = [
    ...new Set(
      chosenEvents
        .filter((e) => e.actors.includes(code))
        .flatMap((e) => e.actors),
    ),
  ].filter((c) => c !== code);
  const related = political
    ? mode === "conflicts"
      ? [...new Set(chosenEvents.flatMap((e) => e.actors))].filter(
          (c) => c !== code,
        )
      : peers
    : mode === "exports"
      ? top.map((t) => t.destination)
      : [
          ...new Set(
            members
              .filter(
                (m) =>
                  m.country !== code &&
                  myOrgs.includes(m.org) &&
                  (!org || m.org === org),
              )
              .map((m) => m.country),
          ),
        ];
  const term = fold(q.trim());
  const hits = countries
    .filter((c) =>
      fold([c.name, c.code, c.capital, alias[c.code] || ""].join(" ")).includes(
        term,
      ),
    )
    .sort(
      (a, b) =>
        Number(fold(b.code) === term || fold(b.name) === term) -
        Number(fold(a.code) === term || fold(a.name) === term),
    );
  const jump = (y) => {
    setYear(y);
    if (
      org &&
      !members.some((m) => m.country === code && m.org === org && m.since <= y)
    )
      setOrg("");
  };
  return (
    <div className="shell">
      <header>
        <div className="brand">
          <Globe2 />
          Geo<span>Nexus</span>
        </div>
        <nav>
          {[
            ["Atlas", MapIcon],
            ["Compare", GitCompareArrows],
            ["Network", NetworkIcon],
            ["Insights", ChartNoAxesCombined],
          ].map(([t, I]) => (
            <button
              key={t}
              className={view === t ? "current" : ""}
              onClick={() => setView(t)}
            >
              <I />
              {t}
            </button>
          ))}
        </nav>
        <div className="actions">
          <button
            title="Data sources"
            aria-label="Data sources"
            onClick={() => show("sources")}
          >
            <Info /> Sources
          </button>
        </div>
      </header>
      {view === "Atlas" ? (
        <main className="atlas">
          <div className="stage">
            <MapView
              focus={focus}
              setFocus={(next) => {
                if (next && !west(active)) choose("SAU");
                setFocus(next);
              }}
              active={active}
              countries={countries}
              choose={choose}
              related={related}
              lines={(political ? peers : related).map((c) => byCode[c])}
              mode={mode}
            />
            <div className="tools">
              <div className="search">
                <Search />
                <input
                  aria-label="Search countries"
                  placeholder="Search countries or capitals"
                  value={q}
                  onFocus={() => setSearching(true)}
                  onBlur={() => setTimeout(() => setSearching(false), 160)}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setSearching(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && hits.length)
                      choose(hits[0].code, true);
                  }}
                />
                {searching && (
                  <div className="dropdown">
                    {hits.map((c) => (
                      <button
                        key={c.code}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => choose(c.code, true)}
                      >
                        <Flag c={c} />
                        {c.name}
                        <small>{c.code}</small>
                      </button>
                    ))}
                    {!hits.length && <p>No pilot country found.</p>}
                  </div>
                )}
              </div>
              <label className="layer">
                <Layers3 />
                <select
                  aria-label="Map layer"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setOrg("");
                  }}
                >
                  <option value="politics">Politics</option>
                  <option value="conflicts">Conflicts</option>
                  <option value="exports">Exports</option>
                  <option value="members">Memberships</option>
                </select>
              </label>
            </div>
            <div className="timeline">
              <div>
                <CalendarDays />
                {year}
              </div>
              <button
                aria-label="Previous year"
                disabled={year === 2020}
                onClick={() => jump(year - 1)}
              >
                <ChevronLeft />
              </button>
              <div className="yeartrack">
                <input
                  aria-label="Year"
                  type="range"
                  min="2020"
                  max="2024"
                  value={year}
                  style={{ "--pct": ((year - 2020) / 4) * 100 + "%" }}
                  onChange={(e) => jump(+e.target.value)}
                />
                <div className="yearmarks">
                  {[2020, 2021, 2022, 2023, 2024].map((y) => (
                    <button
                      key={y}
                      className={year === y ? "active" : ""}
                      onClick={() => jump(y)}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              </div>
              <button
                aria-label="Next year"
                disabled={year === 2024}
                onClick={() => jump(year + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          <aside key={code + mode}>
            <div className="eyebrow">
              <span>
                <i /> COUNTRY PROFILE
              </span>
              <span>{data.year}</span>
            </div>
            <div className="country">
              <Flag c={active} />
              <div>
                <h1 className={active.name.length > 15 ? "long-name" : ""}>
                  {active.name}
                </h1>
                <p>
                  <MapPin />
                  {active.region} <span>·</span> {active.code}
                </p>
              </div>
            </div>
            <div className="segments">
              {[
                ["politics", "Politics"],
                ["conflicts", "Conflicts"],
                ["exports", "Trade"],
                ["members", "Groups"],
              ].map(([id, name]) => (
                <button
                  key={id}
                  className={mode === id ? "active" : ""}
                  onClick={() => {
                    setMode(id);
                    setOrg("");
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            {political ? (
              <RecordPanel
                mode={mode}
                code={code}
                data={data}
                byCode={byCode}
                compare={comparePair}
              />
            ) : (
              <>
                <div className="metrics">
                  {[
                    ["Capital", active.capital],
                    ["Currency", active.currency],
                    ["Population", fmt(active.population)],
                    ["GDP (USD)", money(active.gdp)],
                  ].map(([t, v]) => (
                    <div key={t}>
                      <small>{t}</small>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
                {["SYR", "YEM"].includes(code) && (
                  <p className="note">GDP source · UN National Accounts</p>
                )}
                {code === "PSE" && (
                  <p className="note">Economic coverage · West Bank and Gaza</p>
                )}
                <h3>
                  Organizations <small>{myOrgs.length}</small>
                </h3>
                <div className="chips">
                  {myOrgs.map((o) => (
                    <button
                      key={o}
                      title={organizations.find((s) => s.code === o).name}
                      className={org === o ? "chosen" : ""}
                      onClick={() => {
                        setMode("members");
                        setOrg(o === org ? "" : o);
                      }}
                    >
                      {o}
                      <ArrowUpRight />
                    </button>
                  ))}
                  {!myOrgs.length && <p>None recorded in {year}.</p>}
                </div>
                {mode === "exports" ? (
                  <>
                    <h3>
                      Top export markets <small>USD</small>
                    </h3>
                    {top.map((t) => {
                      const c = byCode[t.destination];
                      return (
                        <button
                          key={c.code}
                          className="partner"
                          onClick={() => choose(c.code)}
                        >
                          <Flag c={c} />
                          <div>
                            <span>
                              {c.name}
                              <b>{money(t.usd)}</b>
                            </span>
                            <div>
                              <i
                                style={{
                                  width: (100 * t.usd) / top[0].usd + "%",
                                }}
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    <p className="note">
                      Among {countries.length} countries · IMF DOTS, {year}
                    </p>
                  </>
                ) : (
                  <>
                    <h3>{org || "Shared memberships"}</h3>
                    {org && (
                      <p className="note">
                        {organizations.find((o) => o.code === org)?.name}
                      </p>
                    )}
                    {related.map((id) => (
                      <button
                        className="partner"
                        key={id}
                        onClick={() => choose(id)}
                      >
                        <Flag c={byCode[id]} />
                        {byCode[id].name}
                      </button>
                    ))}
                    {!related.length && <p>No shared memberships recorded.</p>}
                    <p className="note">
                      Year-end membership among pilot countries. Economic
                      indicators cover 2020–2024.
                    </p>
                  </>
                )}
              </>
            )}
            <button className="primary" onClick={() => setView("Compare")}>
              Compare countries <ArrowRight />
            </button>
          </aside>
        </main>
      ) : (
        <main className="page">
          <div className="pagehead">
            <h1>{view}</h1>
            <div>
              {view !== "Insights" && (
                <Picker
                  label="Country"
                  options={countries}
                  value={code}
                  select={choose}
                />
              )}
              {view === "Compare" && (
                <Picker
                  label="Second country"
                  options={countries.filter((c) => c.code !== code)}
                  value={other}
                  select={setOther}
                />
              )}
              <select
                aria-label="Year"
                value={year}
                onChange={(e) => jump(+e.target.value)}
              >
                {Array.from({ length: 5 }, (_, i) => (
                  <option key={i}>{2024 - i}</option>
                ))}
              </select>
            </div>
          </div>
          <Suspense fallback={<p>Loading view…</p>}>
            {view === "Compare" ? (
              <Compare
                a={active}
                b={byCode[other]}
                data={data}
                byCode={byCode}
                common={list}
                swap={() => choose(other)}
              />
            ) : view === "Network" ? (
              <Network
                key={code + year}
                active={active}
                data={data}
                byCode={byCode}
                choose={choose}
                paths={list}
                money={money}
              />
            ) : (
              <Insights data={data} byCode={byCode} money={money} fmt={fmt} />
            )}
          </Suspense>
          <p className="note">
            Asia & Middle East · {countries.length} countries · {year} · A dash
            indicates unavailable data.{" "}
            <button onClick={() => show("sources")}>View sources</button>
          </p>
        </main>
      )}
      {modal && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <section role="dialog" aria-modal="true" className="dialog card">
            <button
              aria-label="Close"
              className="close"
              onClick={() => show("")}
            >
              <X />
            </button>
            {modal === "sources" ? (
              <>
                <h2>Data & coverage</h2>
                <p>
                  {countries.length} countries. Memberships are shown at
                  year-end for {organizations.length}
                  organizations. GDP, population and merchandise exports cover
                  2020–2024 where available. Exports are FOB in current US
                  dollars and can include IMF estimates. Missing pairs are
                  omitted. Syria and Yemen use UN current-price GDP throughout.
                  Palestine uses West Bank and Gaza economic data. A country
                  link can denote the location, a mediator or an armed group
                  based there. Read the event description for its role. Map
                  boundaries are illustrative and imply no position on
                  sovereignty. Capital names and regions use a fixed reference
                  list. Government profiles show the officeholder at year-end
                  and the governing party, coalition or political camp. Each
                  record links to its source. Conflict classifications use
                  UCDP/PRIO 25.1. Event coverage is selective. A shared
                  agreement alone does not establish an alliance.
                </p>
                {data.sources.map((s) => (
                  <a
                    key={s.id}
                    className="row"
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {s.title}
                    <ArrowUpRight />
                  </a>
                ))}
              </>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
