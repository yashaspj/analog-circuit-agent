"""Process technology cards. Add a node by adding one entry to TECHS."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Tech:
    name: str
    lmin: float      # minimum channel length (m)
    kpn: float       # un*Cox (A/V^2)
    kpp: float       # up*Cox (A/V^2)
    vtn: float       # NMOS threshold (V)
    vtp: float       # PMOS threshold magnitude (V)
    lam_n: float     # channel-length modulation at L = 2*lmin (1/V)
    lam_p: float
    vdd_nom: float


TECHS = {
    "generic180": Tech("generic180", 0.18e-6, 270e-6, 70e-6, 0.45, 0.45, 0.08, 0.10, 1.8),
    "sky130": Tech("sky130", 0.13e-6, 320e-6, 80e-6, 0.42, 0.42, 0.09, 0.12, 1.8),
    "generic65": Tech("generic65", 0.065e-6, 400e-6, 90e-6, 0.35, 0.35, 0.15, 0.20, 1.0),
}


def get_tech(name: str) -> Tech:
    return TECHS.get(name, TECHS["generic180"])
