"""Bad-meal model: P(this student skips this mess meal).

Production model: logistic regression on standardised, monotone features.
Chosen over the gradient-boosting challenger because (a) the challenger's
lift on held-out students is small, (b) every flag must come with a reason a
student can check ("has lauki, which you dislike"), and LR contributions give
that exactly, (c) its probabilities are well calibrated, which the partner
demand forecast relies on.

Train/serve skew is avoided by building features in one function used by both.
Evaluation splits by student (GroupShuffleSplit), never by row, so the model is
scored on people it has never seen.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from datetime import datetime

import joblib
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ..config import settings
from . import synth
from .dishes import disliked_in, normalize

FEATURES = ["min_rating", "mean_rating", "rating_confidence", "dislike_hit", "dislike_share",
            "dislike_x_low_rating", "is_dinner", "is_weekend", "skip_history"]
SHRINK_K = 10.0          # pseudo-ratings pulling a dish toward the hostel mean
FLAG_THRESHOLD = 0.45    # chosen on the validation students (see model card)
MODEL_FILE = "meal_model.joblib"
CARD_FILE = "meal_model_card.json"


def main_dishes(dishes: list[str]) -> list[str]:
    mains = [d for d in dishes if normalize(d) not in synth.STAPLES]
    return mains or list(dishes)


def shrunk_rating(dish: str, ratings: dict[str, tuple[int, float]], prior: float) -> tuple[float, int]:
    n, mean = ratings.get(normalize(dish), (0, prior))
    return (n * mean + SHRINK_K * prior) / (n + SHRINK_K), n


@dataclass
class MealStatic:
    """The student-independent part of a meal's features (computed once per meal)."""
    mains: list[str]
    min_rating: float
    mean_rating: float
    min_n: int
    meal: str
    day: int


def meal_static(dishes: list[str], meal: str, day: int, ratings: dict[str, tuple[int, float]], prior: float) -> MealStatic:
    mains = main_dishes(dishes)
    rs = [shrunk_rating(d, ratings, prior) for d in mains]
    vals = [r for r, _ in rs]
    min_r = min(vals)
    return MealStatic(mains, min_r, float(np.mean(vals)), rs[vals.index(min_r)][1], meal, day)


def features_for(st: MealStatic, dislikes: list[str], skip_history: float) -> dict[str, float]:
    hits = [d for d in st.mains if disliked_in(d, dislikes)] if dislikes else []
    hit = 1.0 if hits else 0.0
    return {
        "min_rating": st.min_rating,
        "mean_rating": st.mean_rating,
        "rating_confidence": math.log1p(st.min_n),
        "dislike_hit": hit,
        "dislike_share": len(hits) / len(st.mains),
        "dislike_x_low_rating": hit * max(0.0, 3.5 - st.min_rating),
        "is_dinner": 1.0 if st.meal == "dinner" else 0.0,
        "is_weekend": 1.0 if st.day >= 5 else 0.0,
        "skip_history": skip_history,
    }


def meal_features(dishes: list[str], meal: str, day: int, dislikes: list[str], skip_history: float,
                  ratings: dict[str, tuple[int, float]], prior: float) -> dict[str, float]:
    """Single source of features for training and serving (no train/serve skew)."""
    return features_for(meal_static(dishes, meal, day, ratings, prior), dislikes, skip_history)


# ------------------------------------------------------------------ training data
def generate_training_data(seed: int, n_students: int = 900, weeks: int = 6):
    rng = np.random.default_rng(seed)
    ratings = synth.dish_ratings(rng)
    prior = float(np.mean([m for _, m in ratings.values()]))
    students = synth.sample_students(rng, n_students)
    X, y, groups = [], [], []
    for sid, s in enumerate(students):
        # observed skip history: Beta(2,10)-smoothed rate over 20 earlier meals
        k = rng.binomial(20, s["skip_propensity"])
        skip_hist = (k + 2) / (20 + 12)
        hostel = int(rng.integers(0, 4))
        for w in range(weeks):
            for day, menu in enumerate(synth.hostel_menu(hostel, w)):
                for meal in ("lunch", "dinner"):
                    dishes = menu[meal]
                    f = meal_features(dishes, meal, day, s["dislikes"], skip_hist, ratings, prior)
                    true_q = min(synth.DISH_QUALITY.get(normalize(d), 3.3) for d in main_dishes(dishes))
                    hit = f["dislike_hit"]
                    logit = (-2.3 + 2.1 * hit + 1.05 * (3.4 - true_q) + 0.9 * hit * max(0, 3 - true_q)
                             + 0.45 * f["is_dinner"] * f["is_weekend"] + 5.0 * (s["skip_propensity"] - 0.15)
                             + (0.7 if true_q < 2.2 else 0.0) + rng.normal(0, 0.6))
                    X.append([f[c] for c in FEATURES])
                    y.append(int(rng.random() < 1 / (1 + math.exp(-logit))))
                    groups.append(sid)
    return np.array(X), np.array(y), np.array(groups), ratings, prior


def _calibration(y: np.ndarray, p: np.ndarray, bins: int = 10) -> list[dict]:
    edges = np.linspace(0, 1, bins + 1)
    out = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (p >= lo) & (p < hi if hi < 1 else p <= hi)
        if m.sum() >= 20:
            out.append({"bin": f"{lo:.1f}-{hi:.1f}", "n": int(m.sum()), "predicted": round(float(p[m].mean()), 3),
                        "observed": round(float(y[m].mean()), 3)})
    return out


def _metrics(y: np.ndarray, p: np.ndarray) -> dict:
    flagged = p >= FLAG_THRESHOLD
    tp = int((flagged & (y == 1)).sum())
    return {
        "roc_auc": round(float(roc_auc_score(y, p)), 4),
        "pr_auc": round(float(average_precision_score(y, p)), 4),
        "brier": round(float(brier_score_loss(y, p)), 4),
        "log_loss": round(float(log_loss(y, p)), 4),
        "precision_at_threshold": round(tp / max(int(flagged.sum()), 1), 4),
        "recall_at_threshold": round(tp / max(int((y == 1).sum()), 1), 4),
        "flag_rate": round(float(flagged.mean()), 4),
    }


def train(seed: int | None = None) -> dict:
    seed = settings.seed if seed is None else seed
    X, y, groups, _, _ = generate_training_data(seed)
    tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=seed).split(X, y, groups))

    lr = Pipeline([("scale", StandardScaler()), ("clf", LogisticRegression(C=1.0, max_iter=2000))])
    lr.fit(X[tr], y[tr])
    p_lr = lr.predict_proba(X[te])[:, 1]

    gb = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.06, max_leaf_nodes=15, random_state=seed)
    gb.fit(X[tr], y[tr])
    p_gb = gb.predict_proba(X[te])[:, 1]

    # Baseline a mess committee would use: "flag anything rated under 3 stars".
    p_base = np.clip((3.5 - X[te][:, FEATURES.index("min_rating")]) / 2.5, 0.01, 0.99)

    m_lr, m_gb, m_base = _metrics(y[te], p_lr), _metrics(y[te], p_gb), _metrics(y[te], p_base)
    scaler, clf = lr.named_steps["scale"], lr.named_steps["clf"]
    card = {
        "model": "Logistic regression (production)",
        "trained_at": datetime.now().isoformat(timespec="seconds"),
        "data": "SIMULATED: generated from a documented process (ml/synth.py). Replace with the mess-menu "
                "rating survey and order screenshots from the research plan before any real decision.",
        "rows": int(len(y)), "train_rows": int(len(tr)), "test_rows": int(len(te)),
        "students_train": int(len(set(groups[tr]))), "students_test": int(len(set(groups[te]))),
        "split": "GroupShuffleSplit by student (no student in both train and test)",
        "base_rate": round(float(y.mean()), 4),
        "threshold": FLAG_THRESHOLD,
        "features": FEATURES,
        "coefficients": {f: round(float(c), 4) for f, c in zip(FEATURES, clf.coef_[0])},
        "metrics": {"production_lr": m_lr, "challenger_gbm": m_gb, "baseline_rating_rule": m_base},
        "calibration": _calibration(y[te], p_lr),
        "decision": ("Keep LR: challenger ROC AUC gain "
                     f"{m_gb['roc_auc'] - m_lr['roc_auc']:+.3f} does not justify losing per-flag reasons."),
        "monitoring": ["Weekly: flag rate per hostel vs expected", "Calibration on delivered vs skipped plan meals",
                       "Population stability of min_rating and skip_history", "Share of flags a student un-shields"],
    }
    joblib.dump({"pipeline": lr, "features": FEATURES, "mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
                 "coef": clf.coef_[0].tolist(), "intercept": float(clf.intercept_[0])}, settings.model_dir / MODEL_FILE)
    (settings.model_dir / CARD_FILE).write_text(json.dumps(card, indent=2), encoding="utf-8")
    return card


@dataclass
class MealScore:
    day: int
    meal: str
    dishes: list[str]
    p_skip: float
    reasons: list[str]
    disliked: list[str]


class MealModel:
    def __init__(self) -> None:
        path = settings.model_dir / MODEL_FILE
        if not path.exists():
            train()
        art = joblib.load(path)
        self.pipeline = art["pipeline"]
        self.mean = np.array(art["mean"])
        self.scale = np.array(art["scale"])
        self.coef = np.array(art["coef"])

    @staticmethod
    def card() -> dict:
        path = settings.model_dir / CARD_FILE
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else train()

    def score(self, dishes: list[str], meal: str, day: int, dislikes: list[str], skip_history: float,
              ratings: dict[str, tuple[int, float]], prior: float) -> MealScore:
        f = meal_features(dishes, meal, day, dislikes, skip_history, ratings, prior)
        x = np.array([[f[c] for c in FEATURES]])
        p = float(self.pipeline.predict_proba(x)[0, 1])
        contrib = self.coef * (x[0] - self.mean) / self.scale
        reasons = self._reasons(f, contrib, dishes, dislikes, ratings, prior)
        disliked = sorted({i for d in dishes for i in disliked_in(d, dislikes)})
        return MealScore(day, meal, dishes, round(p, 4), reasons, disliked)

    @staticmethod
    def _reasons(f, contrib, dishes, dislikes, ratings, prior) -> list[str]:
        c = dict(zip(FEATURES, contrib))
        out: list[tuple[float, str]] = []
        dis_score = c["dislike_hit"] + c["dislike_share"] + c["dislike_x_low_rating"]
        if f["dislike_hit"]:
            items = sorted({i for d in dishes for i in disliked_in(d, dislikes)})
            out.append((dis_score, f"Has {', '.join(items)}, which you said you skip"))
        mains = main_dishes(dishes)
        worst = min(mains, key=lambda d: shrunk_rating(d, ratings, prior)[0])
        r, n = shrunk_rating(worst, ratings, prior)
        rate_score = c["min_rating"] + c["mean_rating"]
        if r < 3.2:
            out.append((rate_score, f"Hostel rates {worst} {r:.1f}★ ({n} ratings)"))
        if c["skip_history"] > 0.25:
            out.append((c["skip_history"], "You skip mess meals more often than most"))
        if f["is_weekend"] and f["is_dinner"]:
            out.append((c["is_weekend"] + c["is_dinner"], "Weekend dinners get skipped more"))
        out.sort(key=lambda t: -t[0])
        texts = [t for s, t in out if s > 0]
        if not texts:
            texts = [f"Hostel rates {worst} {r:.1f}★"] if r < 3.6 else ["Usually a decent meal at your mess"]
        return texts[:3]


_model: MealModel | None = None


def get_model() -> MealModel:
    global _model
    if _model is None:
        _model = MealModel()
    return _model
