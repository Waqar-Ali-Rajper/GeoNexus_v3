import React, { useEffect, useRef, useState } from "react";
import { Events, isConflict } from "./Politics";
import cytoscape from "cytoscape";
export default function Network({
  active,
  data,
  paths,
  byCode,
  choose,
  money,
}) {
  const [group, setGroup] = useState("");
  const [eventMode, setEvents] = useState(false);
  const current = data.politics.filter(
    (e) => e.actors.includes(active.code) && e.year === data.year,
  );
  const node = useRef(),
    [picked, setPicked] = useState("");
  const allOrgs = data.members
    .filter((x) => x.country === active.code)
    .map((x) => x.org);
  const orgs = allOrgs.filter((o) => !group || o === group);
  const filtered = paths.filter((p) => !group || p.org === group);
  const partners = data.members.filter(
    (x) => orgs.includes(x.org) && x.country !== active.code,
  );
  const subset = filtered
    .filter((r) => !picked || r.destination === picked)
    .slice(0, 10);
  useEffect(() => {
    const elements = new Map();
    function add(id, kind) {
      if (!elements.has(id))
        elements.set(id, {
          data: {
            id,
            label:
              !eventMode && partners.length > 9 ? id : byCode[id]?.name || id,
            kind,
          },
        });
    }
    function edge(a, b, label) {
      elements.set([a, b, label].join(":"), {
        data: { id: [a, b, label].join(":"), source: a, target: b, label },
      });
    }
    add(active.code, "active");
    if (eventMode) {
      current.forEach((e, index) => {
        const kind = isConflict(e) ? "conflict" : "diplomacy";
        elements.set(e.key, {
          data: { id: e.key, label: index + 1 + " · " + e.kind, kind },
        });
        e.actors.forEach((c) => {
          add(c, "country");
          edge(c, e.key, "event");
        });
      });
    } else {
      orgs.forEach((o) => {
        add(o, "org");
        edge(active.code, o, "member");
      });
      partners.forEach((p) => {
        add(p.country, "country");
        edge(p.country, p.org, "member");
      });
      if (picked)
        subset.forEach((s) => {
          add(s.destination, "market");
          edge(s.partner, s.destination, "exports");
        });
    }
    const cy = cytoscape({
      container: node.current,
      elements: [...elements.values()],
      layout: { name: "circle", padding: 38, avoidOverlap: true },
      maxZoom: 2,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "#74adff",
            width: 25,
            height: 25,
            color: "#eefaff",
            label: "data(label)",
            "font-size": 12,
            "text-margin-y": -8,
          },
        },
        {
          selector: 'node[kind="org"]',
          style: {
            shape: "round-rectangle",
            "background-color": "#f6b75e",
            width: 40,
          },
        },
        {
          selector: 'node[kind="active"]',
          style: { "background-color": "#52edbd", width: 38, height: 38 },
        },
        {
          selector: 'node[kind="conflict"]',
          style: {
            shape: "diamond",
            "background-color": "#ff988a",
            width: 32,
            height: 32,
          },
        },
        {
          selector: 'node[kind="diplomacy"]',
          style: {
            shape: "round-rectangle",
            "background-color": "#b3a1fe",
            width: 32,
          },
        },
        {
          selector: "edge",
          style: {
            "curve-style": "bezier",
            "target-arrow-shape": "triangle",
            "line-color": "#42607b",
            "target-arrow-color": "#7996ac",
            width: 1.6,
          },
        },
        {
          selector: 'edge[label="exports"]',
          style: {
            "line-color": "#55e5bf",
            "target-arrow-color": "#55e5bf",
            "line-style": "dashed",
          },
        },
      ],
    });
    cy.on("tap", "node", (e) => {
      if (byCode[e.target.id()]) choose(e.target.id());
    });
    return () => cy.destroy();
  }, [active, data, paths, picked, eventMode, group]);
  return (
    <div className="network split">
      <section className="card">
        <div className="segments">
          <button
            className={!eventMode ? "active" : ""}
            onClick={() => setEvents(false)}
          >
            Membership network
          </button>
          <button
            className={eventMode ? "active" : ""}
            onClick={() => setEvents(true)}
          >
            Event network
          </button>
        </div>
        {eventMode ? (
          <p>
            Arrows point to a recorded event. Red diamonds show conflict records
            and purple squares show diplomacy and agreements. Select a country
            to refocus.
          </p>
        ) : (
          <p>
            Solid arrows point to organizations. Dashed arrows show exports to a
            selected market. Select a country to refocus.
          </p>
        )}
        <div ref={node} className="cy" />
      </section>
      <section className="card">
        {eventMode ? (
          <>
            <h2>
              {active.name} · {data.year}
            </h2>
            {current.map((e, i) => (
              <Events
                key={e.key}
                items={[{ ...e, title: i + 1 + ". " + e.title }]}
                byCode={byCode}
              />
            ))}
            {!current.length && (
              <p>
                No recorded events for this selection. Try another year or
                choose the membership network.
              </p>
            )}
          </>
        ) : (
          <>
            <h2>Three-link paths</h2>
            <div className="chips">
              {["", ...allOrgs].map((g) => (
                <button
                  key={g}
                  className={g === group ? "chosen" : ""}
                  onClick={() => {
                    setGroup(g);
                    setPicked("");
                  }}
                >
                  {g || "All groups"}
                </button>
              ))}
            </div>
            <select
              aria-label="Export destination"
              value={picked}
              onChange={(e) => setPicked(e.target.value)}
            >
              <option value="">Top routes by export value</option>
              {data.countries
                .filter((c) => filtered.some((p) => p.destination === c.code))
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
            </select>
            {subset.map((r) => (
              <div
                key={[r.org, r.partner, r.destination].join("-")}
                className="row"
              >
                <span>
                  {active.code} → {r.org} ← {r.partner} → {r.destination}
                </span>
                <b>{money(r.usd)}</b>
              </div>
            ))}
            {!subset.length && (
              <p>
                No three-link paths in this selection. A path needs a shared
                membership and an observed export.
              </p>
            )}
            <p>
              The value belongs to the final export link. A shared membership
              does not establish a transit route.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
