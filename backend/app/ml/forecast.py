"""Partner demand forecast.

Because the mess menu is known a week ahead, demand for each hostel, meal and
slot is predictable. Two parts:

  booked     meals already subscribed. Each is delivered unless skipped before
             the cut-off; skip probability p_s is estimated from plan history
             (Beta-smoothed). Count ~ Poisson-binomial.
  expected   enrolled students without a booking for that meal. Each books with
             P(skip mess | menu, student) x P(subscribe | flagged meal).

Mean = sum of p; variance = sum p(1-p); the 80% interval uses the normal
approximation, which is accurate at these counts (tens of orders).
"""
from __future__ import annotations

import math

Z80 = 1.2816


def poisson_binomial(ps: list[float]) -> dict:
    mean = float(sum(ps))
    var = float(sum(p * (1 - p) for p in ps))
    sd = math.sqrt(var)
    return {"mean": round(mean, 1), "low": max(0, math.floor(mean - Z80 * sd)), "high": math.ceil(mean + Z80 * sd),
            "sd": round(sd, 2)}


def skip_rate(skipped: int, total: int, prior_a: float = 1.0, prior_b: float = 9.0) -> float:
    """Beta(1, 9) prior: about 10% of plan meals skipped until data says otherwise."""
    return (skipped + prior_a) / (total + prior_a + prior_b)
