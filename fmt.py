"""Engineering-notation formatting shared by the API and the plots."""
import math

_PREFIX = [(1e9, "G"), (1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"),
           (1e-6, "µ"), (1e-9, "n"), (1e-12, "p"), (1e-15, "f")]


def eng(value: float, unit: str = "", digits: int = 3) -> str:
    if value == 0 or value is None or math.isnan(value):
        return f"0 {unit}".strip()
    for scale, prefix in _PREFIX:
        if abs(value) >= scale:
            return f"{value / scale:.{digits}g} {prefix}{unit}".strip()
    return f"{value:.{digits}g} {unit}".strip()
