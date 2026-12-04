"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ChartSpec } from "@/calculators/types";
import { formatByType } from "../format";

/**
 * Gráficos de resultado. Se carga de forma diferida (`next/dynamic`) para no
 * enviar Recharts a las páginas que no muestran gráficos.
 */

const COLORS = ["#2563EB", "#16A34A", "#F59E0B", "#DC2626", "#0F172A"];

const NUMBER_FMT = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

function formatAxisValue(value: number, valueFormat?: ChartSpec["valueFormat"]): string {
  if (valueFormat === "currency") {
    return `$${NUMBER_FMT.format(Math.round(value))}`;
  }
  if (valueFormat === "percent") return `${value} %`;
  return NUMBER_FMT.format(value);
}

function toRows(chart: ChartSpec) {
  return chart.labels.map((label, index) => {
    const row: Record<string, string | number> = { label };
    for (const series of chart.series) {
      row[series.name] = series.data[index] ?? 0;
    }
    return row;
  });
}

export default function ResultChart({ chart }: { chart: ChartSpec }) {
  const rows = toRows(chart);
  const tooltipFormatter = (value: unknown): string => {
    const numeric = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(numeric)) return String(value ?? "");
    const format =
      chart.valueFormat === "currency"
        ? "currency"
        : chart.valueFormat === "percent"
          ? "percent"
          : "number";
    return formatByType(numeric, format);
  };

  if (chart.type === "pie") {
    const firstSeries = chart.series[0];
    const data = chart.labels.map((label, index) => ({
      name: label,
      value: firstSeries?.data[index] ?? 0,
    }));

    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius="80%">
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={tooltipFormatter} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (chart.type === "bar") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
          <YAxis
            tick={{ fontSize: 12 }}
            tickFormatter={(value: number) => formatAxisValue(value, chart.valueFormat)}
            width={72}
          />
          <Tooltip formatter={tooltipFormatter} />
          {chart.series.length > 1 && <Legend />}
          {chart.series.map((series, index) => (
            <Bar
              key={series.name}
              dataKey={series.name}
              fill={COLORS[index % COLORS.length]}
              radius={[4, 4, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (chart.type === "area") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
          <YAxis
            tick={{ fontSize: 12 }}
            tickFormatter={(value: number) => formatAxisValue(value, chart.valueFormat)}
            width={72}
          />
          <Tooltip formatter={tooltipFormatter} />
          {chart.series.length > 1 && <Legend />}
          {chart.series.map((series, index) => (
            <Area
              key={series.name}
              dataKey={series.name}
              stroke={COLORS[index % COLORS.length]}
              fill={COLORS[index % COLORS.length]}
              fillOpacity={0.18}
              strokeWidth={2}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
        <YAxis
          tick={{ fontSize: 12 }}
          tickFormatter={(value: number) => formatAxisValue(value, chart.valueFormat)}
          width={72}
        />
        <Tooltip formatter={tooltipFormatter} />
        {chart.series.length > 1 && <Legend />}
        {chart.series.map((series, index) => (
          <Line
            key={series.name}
            type="monotone"
            dataKey={series.name}
            stroke={COLORS[index % COLORS.length]}
            strokeWidth={2}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
