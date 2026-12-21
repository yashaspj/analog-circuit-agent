"""Bode and transient step-response plots rendered with the site palette, returned as base64 PNG."""
import base64
import io
import os
import tempfile
os.environ.setdefault("MPLCONFIGDIR", tempfile.gettempdir())
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

PAPER, INK, TRACE, GOLD, MASK = "#F8FAF7", "#14201B", "#2A5BD7", "#E3A82B", "#0E4D3C"


def _to_b64(fig) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=140, facecolor=PAPER)
    plt.close(fig)
    return base64.b64encode(buf.getvalue()).decode()


def bode(result: dict) -> str:
    f = np.array(result["freq"])
    g, p = np.array(result["gain_db"]), np.array(result["phase_deg"])
    m = result["metrics"]
    fig, (a1, a2) = plt.subplots(2, 1, figsize=(7, 5.2), sharex=True, facecolor=PAPER)
    for a in (a1, a2):
        a.set_facecolor(PAPER)
        a.grid(True, which="both", color="#C9D3CC", lw=0.6)
        a.tick_params(colors=INK)
        for sp in a.spines.values():
            sp.set_color("#9AA9A0")
    a1.semilogx(f, g, color=TRACE, lw=2.2)
    a1.axhline(0, color=INK, lw=0.8)
    a1.set_ylabel("Gain (dB)", color=INK)
    a2.semilogx(f, p, color=MASK, lw=2.2)
    a2.axhline(-180, color=INK, lw=0.8)
    a2.set_ylabel("Phase (°)", color=INK)
    a2.set_xlabel("Frequency (Hz)", color=INK)
    if m["gbw_hz"] == m["gbw_hz"]:
        for a in (a1, a2):
            a.axvline(m["gbw_hz"], color=GOLD, lw=1.6, ls="--")
        a2.annotate(f"PM {m['pm_deg']:.0f}°", (m["gbw_hz"], m["pm_deg"] - 180),
                    textcoords="offset points", xytext=(8, 10), color=INK, fontweight="bold")
    fig.tight_layout()
    return _to_b64(fig)


def transient(result: dict) -> str:
    t = np.array(result.get("tran_t_ns", []))
    vin = np.array(result.get("tran_vin", []))
    vout = np.array(result.get("tran_vout", []))
    m = result["metrics"]
    fig, ax = plt.subplots(figsize=(7, 3.8), facecolor=PAPER)
    ax.set_facecolor(PAPER)
    ax.grid(True, which="both", color="#C9D3CC", lw=0.6)
    ax.tick_params(colors=INK)
    for sp in ax.spines.values():
        sp.set_color("#9AA9A0")
    if len(t):
        ax.plot(t, vin, color=GOLD, lw=1.6, ls="--", label="Vin")
        ax.plot(t, vout, color=TRACE, lw=2.2, label="Vout")
        ax.legend(frameon=False, loc="lower right")
    sr_v = m.get("slew_v_us", 0)
    st_v = m.get("settling_ns", 0)
    title_str = (
        f"Transient Response  |  SR = {sr_v:.1f} V/µs, 2% Settle = {st_v:.1f} ns"
        if sr_v > 0.01
        else "Circuit Transient Waveform (Vin vs Vout)"
    )
    ax.set_title(title_str, color=INK, fontsize=10.5, pad=10)
    ax.set_xlabel("Time (scaled units)", color=INK)
    ax.set_ylabel("Voltage (V)", color=INK)
    fig.tight_layout()
    return _to_b64(fig)
