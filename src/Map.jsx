import React, { useRef, useMemo, useState, useEffect } from "react";
import { geoMercator, geoPath, geoGraticule10 } from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/countries-50m.json";
import { Plus, Minus, LocateFixed } from "lucide-react";
const land = feature(world, world.objects.countries);
const colors = {
  base: "#192e40",
  pilot: "#274c60",
  selected: "#147968",
  related: "#305f75",
  outline: "#3a5365",
};
const home = [84, 22];
const labelNames = { ARE: "UAE" };
const preferences = {
  LBN: "left",
  PSE: "left",
  ISR: "left",
  JOR: "right",
  KWT: "right",
  BHR: "right",
  QAT: "left",
  ARE: "right",
  SYR: "right",
  OMN: "right",
  EGY: "left",
  TUR: "top",
  SAU: "bottom",
  YEM: "bottom",
  IRQ: "top",
  IRN: "top",
};
// Keep nearby Gulf and Levant pins anchored, spreading only their text.
function layoutLabels(
  countries,
  project,
  active,
  hover,
  related,
  w,
  h,
  focus,
  z,
  zoom,
) {
  const points = countries.map((c) => ({ c, pt: project([c.lon, c.lat]) }));
  const occupied = points.map(({ pt: [x, y] }) => [x - 7, y - 7, x + 7, y + 7]);
  const labels = {};
  const compact = w < 690;
  const priority = (c) =>
    c.code === active.code
      ? 5
      : c.code === hover
        ? 4
        : related.includes(c.code)
          ? 3
          : !preferences[c.code] ||
              ["EGY", "SAU", "TUR", "IRN", "IRQ", "YEM"].includes(c.code)
            ? 2
            : 1;
  const inset = w < 840 ? 116 : 84;
  occupied.push(
    [0, 0, w, inset - 8],
    [w - 65, 0, w, 163],
    [0, h - (w < 900 ? 108 : 140), Math.min(w, 410), h],
    [0, h - (w < 900 ? 74 : 90), w, h],
  );
  for (const {
    c,
    pt: [x, y],
  } of points.sort((a, b) => priority(b.c) - priority(a.c))) {
    const key = c.code,
      emphasized = priority(c) > 3;
    if (x < 0 || x > w || y < 0 || y > h) continue;
    if (!focus && preferences[key] && priority(c) < 2 && z < zoom + 0.85)
      continue;
    const name = emphasized
      ? c.name
      : compact
        ? key
        : labelNames[key] || c.name;
    const a = name.length * (compact ? 3.3 : 3.7) + (emphasized ? 13 : 5),
      b = emphasized ? 15 : 10;
    const p = preferences[key],
      sgn = p === "left" ? -1 : 1;
    const shift = a + (key === "PSE" ? 16 : 10);
    const opts = [
      p === "left" || p === "right"
        ? [sgn * shift, 0]
        : [0, p === "bottom" ? 20 : -20],
      [0, 20],
      [0, -20],
      [sgn * shift, -13],
      [sgn * shift, 13],
      [-sgn * shift, 0],
      [sgn * shift, -24],
      [sgn * shift, 24],
      [-sgn * shift, -18],
      [-sgn * shift, 18],
      [sgn * (shift + 10), -5],
      [0, 34],
      [0, -34],
    ];
    if (focus || emphasized || z > zoom + 0.8)
      for (let dist of [18, 34, 52])
        for (let off of [0, -16, 16, -32, 32])
          opts.push([sgn * (shift + dist), off]);
    for (const [dx, dy] of opts) {
      const cx = x + dx,
        cy = y + dy;
      const rect = [cx - a, cy - b, cx + a, cy + b];
      if (
        rect[0] < 2 ||
        rect[2] > w - 2 ||
        occupied.some(
          ([l, t, r, d]) =>
            l < rect[2] && r > rect[0] && t < rect[3] && d > rect[1],
        )
      )
        continue;
      occupied.push(rect);
      labels[key] = { dx, dy, name, x, y, a };
      break;
    }
    if (!labels[key] && emphasized)
      labels[key] = {
        dx: Math.min(w - a - x, Math.max(a - x, 0)),
        dy: -24,
        name,
        x,
        y,
        a,
      };
  }
  return labels;
}
export default function MapView({
  countries,
  active,
  focus,
  setFocus,
  choose,
  lines,
  related,
  mode,
}) {
  const fill =
    mode === "politics"
      ? "#364e78"
      : mode === "conflicts"
        ? "#734350"
        : colors.related;
  const accent = {
    exports: "#fabf79",
    members: "#66f5ce",
    politics: "#a3bbff",
    conflicts: "#ff8d82",
  }[mode];
  const wrap = useRef(),
    base = useRef(),
    gl = useRef(),
    [ready, setReady] = useState(false),
    [box, setBox] = useState([880, 680]),
    [cam, setCam] = useState(null),
    drag = useRef(null),
    [hover, setHover] = useState(null);
  const [w, h] = box;
  const zoom = Math.log2(
    (Math.min(
      w / (focus ? 44 : 135),
      Math.max(150, h - (w < 900 ? 210 : 212)) / (focus ? 36 : 72),
    ) *
      360) /
      512,
  );
  const [lon, lat, z] = cam || [...(focus ? [44, 27.7] : home), zoom];
  useEffect(() => {
    setCam(null);
    setHover(null);
  }, [focus, active.code]);

  const project = useMemo(
    () =>
      geoMercator()
        .center([lon, lat])
        .scale((512 * 2 ** z) / (2 * Math.PI))
        .translate([w / 2, h / 2]),
    [w, h, lon, lat, z],
  );
  const labels = layoutLabels(
    countries,
    project,
    active,
    hover,
    related,
    w,
    h,
    focus,
    z,
    zoom,
  );
  const countriesById = useMemo(
    () => Object.fromEntries(countries.map((c) => [c.map_id, c])),
    [countries],
  );
  const geo = useMemo(
    () => ({
      ...land,
      features: land.features.map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          code: countriesById[+f.id]?.code || "-",
        },
      })),
    }),
    [countriesById],
  );
  const path = useMemo(
    () =>
      geoPath(
        project.clipExtent([
          [-5, -5],
          [w + 5, h + 5],
        ]),
      ),
    [project],
  );
  const fallback = useMemo(
    () => (ready ? [] : geo.features.map((f) => [f.properties.code, path(f)])),
    [ready, geo, path],
  );
  useEffect(() => {
    const ob = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setBox([width, height]);
      setCam(null);
      gl.current?.resize();
    });
    ob.observe(wrap.current);
    return () => ob.disconnect();
  }, []);
  useEffect(() => {
    let gone = false,
      map;
    if (!document.createElement("canvas").getContext("webgl2")) return;
    import("maplibre-gl")
      .then(({ default: lib }) => {
        if (gone) return;
        map = new lib.Map({
          container: base.current,
          attributionControl: false,
          style: {
            version: 8,
            sources: { world: { type: "geojson", data: geo } },
            layers: [
              {
                id: "base",
                type: "background",
                paint: { "background-color": "#091c2b" },
              },
              {
                id: "lands",
                type: "fill",
                source: "world",
                paint: { "fill-color": colors.base },
              },
              {
                id: "edges",
                type: "line",
                source: "world",
                paint: { "line-color": colors.outline, "line-width": 0.8 },
              },
            ],
          },
          interactive: false,
          renderWorldCopies: false,
          center: home,
          zoom,
        });
        gl.current = map;
        map.on("load", () => {
          if (!gone) setReady(true);
        });
      })
      .catch(() => setReady(false));
    return () => {
      gone = true;
      gl.current = null;
      map?.remove();
    };
  }, []);
  useEffect(() => {
    if (ready) gl.current.jumpTo({ center: [lon, lat], zoom: z });
  }, [lon, lat, z, ready]);
  useEffect(() => {
    if (!ready) return;
    gl.current.setPaintProperty("lands", "fill-color", [
      "case",
      ["==", ["get", "code"], active.code],
      colors.selected,
      ["in", ["get", "code"], ["literal", related]],
      fill,
      ["!=", ["get", "code"], "-"],
      colors.pilot,
      colors.base,
    ]);
  }, [ready, active, related, fill]);
  function magnify(by) {
    setCam([lon, lat, Math.max(zoom - 0.25, Math.min(zoom + 3.5, z + by))]);
  }
  function at(e) {
    const r = wrap.current.getBoundingClientRect(),
      pt = [e.clientX - r.left, e.clientY - r.top];
    if (ready)
      return gl.current?.queryRenderedFeatures(pt, { layers: ["lands"] })[0]
        ?.properties.code;
    return e.target.dataset.code;
  }
  function down(e) {
    drag.current = { x: e.clientX, y: e.clientY, start: project, code: at(e) };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d) {
      const under = at(e);
      let c = countries.find((c) => c.code === under);
      setHover(c?.code);
      return;
    }
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.panned = true;
    if (d.panned) {
      let [x, y] = d.start.invert([w / 2 - dx, h / 2 - dy]);
      setCam([
        Math.max(20, Math.min(144, x)),
        Math.max(-10, Math.min(58, y)),
        z,
      ]);
    }
  }
  function up() {
    const d = drag.current;
    drag.current = null;
    if (d && !d.panned && countries.some((c) => c.code === d.code))
      choose(d.code);
  }
  const pt = (c) => project([c.lon, c.lat]),
    [sx, sy] = pt(active);
  return (
    <div className="map" ref={wrap}>
      <div className="tiles" ref={base} />
      <svg
        className="overlay"
        width={w}
        height={h}
        style={{ cursor: hover ? "pointer" : "grab" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => setHover(null)}
        onWheel={(e) => magnify(e.deltaY > 0 ? -0.17 : 0.17)}
      >
        {fallback.map(([code, d], i) => (
          <path
            key={i}
            data-code={code}
            d={d || ""}
            fill={
              code === active.code
                ? colors.selected
                : related.includes(code)
                  ? fill
                  : code === "-"
                    ? colors.base
                    : colors.pilot
            }
            stroke={colors.outline}
            strokeWidth=".8"
          />
        ))}
        <g pointerEvents="none">
          <path
            d={path(geoGraticule10())}
            fill="none"
            stroke="#b2dbff"
            strokeOpacity=".07"
            strokeWidth=".7"
          />
          {geo.features
            .filter(
              (f) =>
                [active.code, hover].includes(f.properties.code) &&
                f.properties.code !== "-",
            )
            .map((f) => (
              <path
                key={f.id}
                d={path(f)}
                fill="#37e2ba"
                fillOpacity=".1"
                stroke="#66f5ce"
                strokeWidth="1.7"
              />
            ))}
          {[
            [66, 10, "ARABIAN SEA"],
            [91, -4, "INDIAN OCEAN"],
            [140, 19, "PACIFIC OCEAN"],
            [103, 48, "MONGOLIA"],
            [65, 36, "AFGHANISTAN"],
          ].map(([x, y, t]) => {
            let [a, b] = project([x, y]);
            return (
              <text key={t} x={a} y={b} textAnchor="middle" className="sea">
                {t}
              </text>
            );
          })}
          {Object.values(labels).map(({ x, y, a, dx, dy, name }) =>
            Math.abs(dx) > a + 14 || Math.abs(dy) > 25 ? (
              <line
                key={name}
                x1={x}
                y1={y}
                x2={x + dx - Math.sign(dx) * a}
                y2={y + dy}
                stroke="#adc8d8"
                opacity=".56"
              />
            ) : null,
          )}
          {lines.map((c, i) => {
            const [x, y] = pt(c);
            let d =
              "M" +
              sx +
              "," +
              sy +
              " Q" +
              (sx + x) / 2 +
              "," +
              (Math.min(sy, y) - Math.min(76, Math.abs(sx - x) * 0.24 + 13)) +
              " " +
              x +
              "," +
              y;
            return (
              <g key={c.code}>
                <path
                  d={d}
                  fill="none"
                  stroke={accent}
                  strokeWidth={i === 0 ? 2.2 : 1.4}
                  strokeOpacity=".85"
                  strokeDasharray={mode === "exports" ? "none" : "5 4"}
                />
              </g>
            );
          })}
        </g>
      </svg>
      {countries.map((c) => {
        let [x, y] = pt(c),
          label = labels[c.code],
          on = c.code === active.code,
          rel = related.includes(c.code);
        return (
          <button
            key={c.code}
            onMouseEnter={() => setHover(c.code)}
            onMouseLeave={() => setHover(null)}
            title={c.name}
            aria-label={"Select " + c.name}
            className={
              "pin " +
              (on ? "on" : rel ? "rel" : "") +
              " " +
              (mode === "exports" ? "gold" : mode)
            }
            style={{
              left: x,
              top: y,
              zIndex: hover === c.code ? 6 : on ? 5 : 2,
            }}
            onClick={() => choose(c.code)}
          >
            <i />
            {label && (
              <span style={{ left: label.dx + 6, top: label.dy + 6 }}>
                {label.name}
              </span>
            )}
          </button>
        );
      })}
      <div className="extent" role="group" aria-label="Map view">
        <button
          aria-pressed={!focus}
          onClick={() => {
            setFocus(false);
            setCam(null);
          }}
        >
          All {countries.length}
        </button>
        <button
          aria-pressed={focus}
          onClick={() => {
            setFocus(true);
            setCam(null);
          }}
        >
          Middle East
        </button>
      </div>
      <div className="zoom">
        <button aria-label="Zoom in" onClick={() => magnify(0.4)}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => magnify(-0.4)}>
          <Minus />
        </button>
        <button aria-label="Reset view" onClick={() => setCam(null)}>
          <LocateFixed />
        </button>
      </div>
      <div className={"legend " + mode}>
        <span>
          <b />
          Selected
        </span>
        <span>
          <b />
          {
            {
              exports: "Top export markets",
              members: "Shared membership",
              conflicts: "Conflict recorded",
              politics: "Shared event",
            }[mode]
          }
        </span>
        <span>
          <b />
          Other countries
        </span>
      </div>
      <a
        className="credit"
        href="https://www.naturalearthdata.com/"
        target="_blank"
        rel="noreferrer"
      >
        Natural Earth · {ready ? "MapLibre" : "SVG"}
      </a>
    </div>
  );
}
