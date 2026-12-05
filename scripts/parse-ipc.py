#!/usr/bin/env python3
"""
Extrae la variación mensual y anual del IPC desde los anexos oficiales del DANE.

Uso:
    python scripts/parse-ipc.py <variacion.xlsx> <indices.xlsx>

Imprime un JSON con:
    { "year", "month", "monthName", "updatedLabel",
      "monthlyVariation", "annualVariation",
      "indexCurrent", "indexPreviousYear" }

La variación anual se calcula con los números índice oficiales (mes actual del
año N frente al mismo mes del año N-1), porque el anexo de variaciones solo
publica la variación mensual y el acumulado del año corrido.
"""
import json
import sys
import re

from openpyxl import load_workbook

MONTHS = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
]


def fold(value):
    return (
        str(value)
        .strip()
        .lower()
        .replace("í", "i")
        .replace("á", "a")
        .replace("é", "e")
        .replace("ó", "o")
        .replace("ú", "u")
    )


def find_year_column(row_values, year):
    for index, value in enumerate(row_values):
        if value is None:
            continue
        try:
            if int(float(value)) == year:
                return index
        except (TypeError, ValueError):
            continue
    return None


def find_row(rows, label, start=0):
    target = fold(label)
    for offset in range(start, len(rows)):
        row = rows[offset]
        if row and row[0] is not None and fold(row[0]) == target:
            return offset
    return None


def parse_variation(path):
    workbook = load_workbook(path, data_only=True)
    sheet = workbook[workbook.sheetnames[0]]
    rows = [list(row) for row in sheet.iter_rows(values_only=True)]

    # Fila de encabezado de años (contiene "Mes" y los años).
    header_index = None
    for offset, row in enumerate(rows):
        if row and row[0] is not None and fold(row[0]) == "mes":
            header_index = offset
            break
    if header_index is None:
        raise RuntimeError("No se encontró la fila de encabezado «Mes» en el anexo de variaciones")

    # Metadatos: "AÑO 2026, MES 10".
    year = None
    month_number = None
    updated_label = None
    for row in rows:
        if not row or row[0] is None:
            continue
        text = str(row[0])
        match = re.search(r"AÑO\s+(\d{4})\s*,\s*MES\s+(\d{1,2})", text, re.IGNORECASE)
        if match:
            year = int(match.group(1))
            month_number = int(match.group(2))
        if text.lower().startswith("actualizado el"):
            updated_label = text.strip()

    if year is None or month_number is None:
        raise RuntimeError("No se pudo leer el periodo (AÑO/MES) del anexo de variaciones")

    column = find_year_column(rows[header_index], year)
    if column is None:
        raise RuntimeError(f"No se encontró la columna del año {year}")

    month_name = MONTHS[month_number - 1]
    month_row = find_row(rows, month_name, header_index)
    if month_row is None:
        raise RuntimeError(f"No se encontró la fila del mes {month_name}")

    monthly = rows[month_row][column]
    if monthly is None:
        raise RuntimeError(f"Sin variación mensual para {month_name} {year}")

    return {
        "year": year,
        "month": month_number,
        "monthName": month_name,
        "updatedLabel": updated_label,
        "monthlyVariation": round(float(monthly), 4),
    }


def parse_annual(path, year, month_number):
    workbook = load_workbook(path, data_only=True)
    sheet = workbook[workbook.sheetnames[0]]
    rows = [list(row) for row in sheet.iter_rows(values_only=True)]

    header_index = None
    for offset, row in enumerate(rows):
        if row and row[0] is not None and fold(row[0]) == "mes":
            header_index = offset
            break
    if header_index is None:
        raise RuntimeError("No se encontró la fila de encabezado «Mes» en el anexo de índices")

    current_column = find_year_column(rows[header_index], year)
    previous_column = find_year_column(rows[header_index], year - 1)
    if current_column is None or previous_column is None:
        raise RuntimeError(f"Sin columnas de índices para {year} o {year - 1}")

    month_name = MONTHS[month_number - 1]
    month_row = find_row(rows, month_name, header_index)
    if month_row is None:
        raise RuntimeError(f"No se encontró la fila del mes {month_name} (índices)")

    current_index = rows[month_row][current_column]
    previous_index = rows[month_row][previous_column]
    if current_index is None or previous_index is None:
        raise RuntimeError(f"Índices incompletos para {month_name} {year}/{year - 1}")

    annual = (float(current_index) / float(previous_index) - 1) * 100

    return {
        "indexCurrent": round(float(current_index), 4),
        "indexPreviousYear": round(float(previous_index), 4),
        "annualVariation": round(annual, 4),
    }


def main():
    if len(sys.argv) < 3:
        print("Uso: python scripts/parse-ipc.py <variacion.xlsx> <indices.xlsx>", file=sys.stderr)
        return 2

    variation = parse_variation(sys.argv[1])
    annual = parse_annual(sys.argv[2], variation["year"], variation["month"])

    result = {**variation, **annual}
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
