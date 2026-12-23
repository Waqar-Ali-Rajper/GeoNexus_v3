import { Regional } from "./Politics";
import React, { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
export default function Insights({ data, byCode, money, fmt }) {
  const [region, setRegion] = useState(false);
  const inScope = (c) =>
    !region || ["Western Asia", "North Africa"].includes(c.region);
  const [metric, set] = useState("gdp");
  const values = data.countries
    .filter(inScope)
    .map((c) => ({
      ...c,
      orgs: data.members.filter((m) => m.country === c.code).length,
    }))
    .filter((c) => c[metric] != null)
    .sort((a, b) => b[metric] - a[metric]);
  const show = metric === "gdp" ? money : fmt;
  return (
    <div className="split">
      <section className="card">
        <h2>Country rankings</h2>
        <div className="segments">
          <button
            className={!region ? "active" : ""}
            onClick={() => setRegion(false)}
          >
            All countries
          </button>
          <button
            className={region ? "active" : ""}
            onClick={() => setRegion(true)}
          >
            Middle East
          </button>
        </div>
        <select
          aria-label="Ranking indicator"
          value={metric}
          onChange={(e) => set(e.target.value)}
        >
          <option value="gdp">GDP · current USD</option>
          <option value="population">Population</option>
          <option value="orgs">Memberships</option>
        </select>
        {values.length ? (
          <ResponsiveContainer
            width="100%"
            height={Math.max(430, values.length * 25 + 32)}
          >
            <BarChart
              data={values}
              layout="vertical"
              margin={{ right: 32, top: 20 }}
            >
              <XAxis
                type="number"
                tickFormatter={show}
                tick={{ fill: "#b6cbda", fontSize: 11 }}
              />
              <YAxis
                dataKey="code"
                interval={0}
                type="category"
                tick={{ fill: "#ccdde8", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "#233d51" }}
                contentStyle={{
                  background: "#0c1d2c",
                  border: "1px solid #314a60",
                }}
                formatter={(v) => show(v)}
              />
              <Bar dataKey={metric} fill="#5cdbb7" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p>No records for the selected indicator.</p>
        )}
      </section>
      <Regional data={data} byCode={byCode} />
      <section className="card cabinets">
        <h2>Governments at year-end · {data.year}</h2>
        {data.governments.map((g) => (
          <a
            key={g.country}
            className="cabinrow"
            href={g.url}
            target="_blank"
            rel="noreferrer"
          >
            <strong>{byCode[g.country].name}</strong>
            <span>
              {g.leader}
              <small>{g.office}</small>
            </span>
            <span>{g.bloc} ↗</span>
          </a>
        ))}
      </section>
    </div>
  );
}
