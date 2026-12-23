import React, { useState } from "react";
import { ArrowUpRight, Landmark, ShieldAlert } from "lucide-react";
export const isConflict = (e) =>
  ["War", "Armed conflict", "Border strikes"].includes(e.kind);
export function Government({ gov, compact = false }) {
  if (!gov) return null;
  return (
    <section className={"government " + (compact ? "compact" : "")}>
      <div className="gov-meta">
        <Landmark size={15} /> {gov.office} · Dec {gov.year}
      </div>
      <strong>{gov.leader}</strong>
      <div className="bloc">{gov.bloc}</div>
      {!compact && gov.note && <p>{gov.note}</p>}
      <a className="citation" href={gov.url} target="_blank" rel="noreferrer">
        Source <ArrowUpRight size={13} />
      </a>
      {gov.reference !== gov.url && (
        <a
          className="citation"
          href={gov.reference}
          target="_blank"
          rel="noreferrer"
        >
          Country report <ArrowUpRight size={13} />
        </a>
      )}
    </section>
  );
}
export function Events({
  items,
  empty = "No event in this selection.",
  byCode,
  compare,
}) {
  return (
    <div className="events">
      {!items.length && <p>{empty}</p>}
      {items.map((e) => (
        <article key={e.key} className={isConflict(e) ? "clash" : "accord"}>
          <div className="eventkind">
            <span>{e.year}</span> {e.kind}
          </div>
          <h4>{e.title}</h4>
          {e.actors.length > 1 && (
            <div className="participants">
              {e.actors.map((c) => (
                <span key={c}>{byCode[c].name}</span>
              ))}
            </div>
          )}
          <p>{e.detail}</p>
          <div className="links">
            <a
              target="_blank"
              rel="noreferrer"
              className="citation"
              href={e.url}
            >
              {e.source}
              <ArrowUpRight size={13} />
            </a>
            {compare && e.actors.length === 2 && (
              <button onClick={() => compare(e.actors)}>Compare pair</button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
export function ConflictKey() {
  return (
    <p className="explain">
      <ShieldAlert size={14} /> UCDP counts battle-related deaths per conflict
      per calendar year. It classifies 25–999 as minor armed conflict and 1,000
      or more as war. Border strikes are listed separately.{" "}
      <a
        className="citation"
        href="https://ucdp.uu.se/downloads/replication_data/2025_ucdp-prio-acd-251.pdf"
        target="_blank"
        rel="noreferrer"
      >
        Codebook
      </a>
    </p>
  );
}
export function RecordPanel({ data, code, mode, byCode, compare }) {
  const war = mode === "conflicts";
  const items = data.politics.filter(
    (e) =>
      e.actors.includes(code) && e.year === data.year && isConflict(e) === war,
  );
  return (
    <>
      {!war && (
        <Government gov={data.governments.find((g) => g.country === code)} />
      )}
      <h3>
        {war ? "Wars & conflicts" : "Diplomacy & agreements"}{" "}
        <small>{data.year}</small>
      </h3>
      {war && (
        <p className="note">
          Lines show a shared record. A country can be the location of fighting
          involving an armed group. See each description for the parties.
        </p>
      )}
      <Events
        items={items}
        empty={
          "No matching record for " +
          byCode[code].name +
          " in " +
          data.year +
          ". Coverage is selective."
        }
        byCode={byCode}
        compare={compare}
      />
      {war && <ConflictKey />}
    </>
  );
}
export function Regional({ data, byCode }) {
  const [filter, setFilter] = useState("Wars");
  const all = data.politics.filter((e) => e.year === data.year);
  const filtered = all.filter((e) =>
    filter === "Wars"
      ? e.kind === "War"
      : filter === "Conflicts"
        ? isConflict(e)
        : !isConflict(e),
  );
  return (
    <section className="card region">
      <h2>Regional events · {data.year}</h2>
      <div className="segments">
        {["Wars", "Conflicts", "Diplomacy"].map((k) => (
          <button
            key={k}
            className={filter === k ? "active" : ""}
            onClick={() => setFilter(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {filter !== "Diplomacy" ? (
        <>
          <p>
            Includes selected regional wars outside the 27 countries. Conflicts
            also includes lower-intensity fighting and separately sourced
            strikes.
          </p>
          <ConflictKey />
        </>
      ) : (
        <p>
          Selected agreements, visits and negotiations involving pilot
          countries.
        </p>
      )}
      <Events items={filtered} byCode={byCode} />
    </section>
  );
}
