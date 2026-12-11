"""
CommerceIQ - Multi-Format Report Generator (CSV, Excel .xlsx, PDF)
Generates downloadable reports from actual calculated analytics results.
"""

import io
from datetime import datetime
from typing import Any, Dict, List

import pandas as pd
from fpdf import FPDF


def dataframe_to_csv_bytes(df: pd.DataFrame) -> bytes:
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return buf.getvalue().encode("utf-8-sig")


def dataframe_to_excel_bytes(df: pd.DataFrame, sheet_name: str = "Report", summary_dict: Dict[str, Any] = None) -> bytes:
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        if summary_dict:
            sum_df = pd.DataFrame([{"Metric": str(k), "Value": str(v)} for k, v in summary_dict.items()])
            sum_df.to_excel(writer, sheet_name="Summary", index=False)
        safe_sheet = sheet_name[:31]
        df.to_excel(writer, sheet_name=safe_sheet, index=False)
    buf.seek(0)
    return buf.getvalue()


def _safe_ascii(text: Any) -> str:
    return str(text).encode("latin-1", "replace").decode("latin-1")


def report_to_pdf_bytes(
    title: str,
    dataset_name: str,
    summary_lines: List[str],
    df: pd.DataFrame,
) -> bytes:
    pdf = FPDF(orientation="L", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(pdf.epw, 10, _safe_ascii(f"CommerceIQ - {title}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(pdf.epw, 6, _safe_ascii(f"Dataset: {dataset_name}   |   Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    if summary_lines:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 11)
        pdf.cell(pdf.epw, 7, "Key Findings & Summary", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9.5)
        for line in summary_lines[:10]:
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(pdf.epw, 5.5, _safe_ascii(f"- {line}"))
        pdf.ln(3)

    if not df.empty:
        cols = list(df.columns)[:8]
        col_w = 270.0 / max(len(cols), 1)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_fill_color(15, 23, 42)
        pdf.set_text_color(255, 255, 255)
        for c in cols:
            pdf.cell(col_w, 7, _safe_ascii(str(c)[:20]), border=1, fill=True)
        pdf.ln()

        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(15, 23, 42)
        for _, row in df.head(35).iterrows():
            for c in cols:
                pdf.cell(col_w, 6, _safe_ascii(str(row[c])[:22]), border=1)
            pdf.ln()

    out = pdf.output()
    return bytes(out) if not isinstance(out, bytes) else out
