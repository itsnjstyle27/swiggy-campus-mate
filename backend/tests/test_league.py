"""The League engine against the rules in the idea: every number in its three tables, and the edge cases between them."""
from __future__ import annotations

from datetime import date, datetime, timedelta

import pytest

from app.domain import rules
from app.domain.league import WeekFacts, compute_run, compute_streak

W1 = date(2026, 9, 7)  # a Monday


def wk(n: int) -> date:
    return W1 + timedelta(weeks=n - 1)


def after(n: int) -> datetime:
    """A moment just after week n has closed."""
    return datetime.combine(wk(n + 1), datetime.min.time()) + timedelta(hours=1)


def during(n: int, day: int = 2) -> datetime:
    return datetime.combine(wk(n) + timedelta(days=day), datetime.min.time())


def weeks(*orders: int, **special: WeekFacts) -> list[WeekFacts]:
    """weeks(2, 2, 1) = three weeks of orders. w3=dict(...) overrides fields of week 3."""
    out = [WeekFacts(wk(i), n) for i, n in enumerate(orders, 1)]
    for k, fields in special.items():
        for f, v in fields.items():
            setattr(out[int(k[1:]) - 1], f, v)
    return out


# ------------------------------------------------------------------ the tables
def test_rules_are_the_ones_in_the_idea():
    assert rules.WEEKLY_TARGET == 2
    assert [rules.streak_coupon(w) for w in range(1, 10)] == [0, 15, 20, 25, 30, 35, 35, 35, 35]
    assert [(b.name, b.orders, b.bonus_value_rs, b.bonus_channel, b.tiffin_pct) for b in rules.BADGES] == [
        ("Bronze", 5, 30, "instamart", 3), ("Silver", 15, 60, "instamart", 5), ("Gold", 25, 120, "dineout", 7)]
    assert [(b.days, b.value_rs, b.channel) for b in rules.RUN_BONUSES] == [(10, 50, "food"), (20, 120, "food_free"), (30, 200, "gift")]
    assert rules.BACKLOGS_PER_STREAK == 2 and rules.PROXY_PER_WEEK == 1


# ------------------------------------------------------------------ Weekly Streak
def test_coupons_grow_while_the_target_stays_at_two():
    st = compute_streak(weeks(*[2] * 8), after(8))
    assert st.streak == 8
    assert [w.coupon_rs for w in st.weeks] == [0, 15, 20, 25, 30, 35, 35, 35]


def test_week_counts_the_moment_the_second_order_lands():
    one = compute_streak(weeks(2, 1), during(2))
    assert (one.streak, one.current_met, one.weeks[1].status, one.weeks[1].coupon_rs) == (1, False, "in_progress", 0)
    two = compute_streak(weeks(2, 2), during(2))
    assert (two.streak, two.current_met, two.weeks[1].status, two.weeks[1].coupon_rs) == (2, True, "met", 15)


@pytest.mark.parametrize("orders,badge", [(4, None), (5, "bronze"), (14, "bronze"), (15, "silver"), (24, "silver"), (25, "gold")])
def test_badges_follow_total_orders_in_the_streak(orders, badge):
    st = compute_streak(weeks(2, orders - 2), after(2))
    assert st.orders == orders and st.badge == badge


def test_badge_arrives_mid_week_with_the_order_that_reaches_it():
    st = compute_streak(weeks(2, 2, 1), during(3))
    assert st.orders == 5 and st.badge == "bronze" and st.unlocked == [("bronze", wk(3))]


def test_a_missed_first_week_costs_nothing():
    st = compute_streak(weeks(1, 2), after(2))
    assert st.weeks[0].status == "missed" and st.at_risk_week is None
    assert st.streak == 1 and st.orders == 2


# ------------------------------------------------------------------ Proxy
def test_proxy_moves_one_order_from_lender_to_borrower():
    borrower = compute_streak(weeks(2, 1, w2={"proxy_in": 1}), after(2))
    lender = compute_streak(weeks(2, 3, w2={"proxy_out": 1}), after(2))
    assert borrower.streak == 2 and borrower.orders == 4 and borrower.weeks[1].note == "Met with Proxy"
    assert lender.streak == 2 and lender.orders == 4


def test_lending_can_cost_the_lender_their_week():
    st = compute_streak(weeks(2, 2, w2={"proxy_out": 1}), after(2))
    assert st.weeks[1].status == "at_risk"


# ------------------------------------------------------------------ Backlog
def test_missed_week_can_be_revived_for_seven_days():
    st = compute_streak(weeks(2, 2, 1, 0), during(4))
    assert st.at_risk_week == wk(3) and st.streak == 2
    assert st.save_deadline == datetime.combine(wk(5), datetime.min.time())


def test_backlog_revives_the_week_and_pays_its_coupon():
    st = compute_streak(weeks(2, 2, 1, 0, w4={"backlogs": 1, "backlog_orders": 1}), during(4))
    assert st.weeks[2].status == "saved" and st.weeks[2].coupon_rs == 20
    assert st.streak == 3 and st.orders == 6 and st.backlogs_left == 1 and st.at_risk_week is None


def test_a_friends_order_revives_the_week_without_adding_to_the_badge_total():
    st = compute_streak(weeks(2, 2, 1, 0, w4={"backlogs": 1}), during(4))
    assert st.weeks[2].status == "saved" and st.orders == 5


def test_this_week_waits_until_last_week_is_revived():
    held = compute_streak(weeks(2, 1, 2), during(3))
    assert held.streak == 1 and not held.current_met and held.weeks[2].coupon_rs == 0
    saved = compute_streak(weeks(2, 1, 2, w3={"backlogs": 1, "backlog_orders": 1}), during(3))
    assert saved.streak == 3 and saved.current_met and [w.coupon_rs for w in saved.weeks] == [0, 15, 20]


def test_not_reviving_in_time_restarts_the_streak_and_loses_every_badge():
    st = compute_streak(weeks(8, 8, 9, 0, 2), after(5))
    assert st.weeks[2].badge_after == "gold"
    assert st.weeks[3].status == "missed" and "Gold lost" in st.weeks[3].note
    assert st.streak == 1 and st.orders == 2 and st.badge is None     # the week after counts as a fresh start


def test_third_miss_restarts_at_once():
    facts = weeks(2, 2, 2, 1, 2, 0, 2, 1, w5={"backlogs": 1, "backlog_orders": 1}, w7={"backlogs": 1, "backlog_orders": 1})
    before = compute_streak(facts[:7], after(7))
    assert before.backlogs_left == 0 and before.streak == 7 and before.badge == "bronze"
    st = compute_streak(facts, after(8))
    assert st.weeks[7].status == "missed" and st.at_risk_week is None
    assert (st.streak, st.orders, st.badge, st.backlogs_left) == (0, 0, None, 2)  # a new streak has two fresh Backlogs


# ------------------------------------------------------------------ Daily Run
D1 = date(2026, 10, 1)


def days(*ranges: tuple[int, int]) -> set[date]:
    return {D1 + timedelta(days=n - 1) for a, b in ranges for n in range(a, b + 1)}


def on(n: int) -> date:
    return D1 + timedelta(days=n - 1)


def test_run_bonuses_at_10_20_and_30_days():
    assert [m.bonus.days for m in compute_run(days((1, 9)), on(9)).milestones] == []
    st = compute_run(days((1, 30)), on(30))
    assert [(m.bonus.days, m.reached_on) for m in st.milestones] == [(10, on(10)), (20, on(20)), (30, on(30))]


def test_run_is_alive_until_today_ends():
    st = compute_run(days((1, 9)), on(10))
    assert st.days == 9 and not st.ordered_today and st.days_to_next == 1
    assert compute_run(days((1, 9)), on(11)).days == 0


def test_a_gap_restarts_only_the_run_and_keeps_what_was_earned():
    st = compute_run(days((1, 12), (14, 23)), on(23))
    assert st.days == 10 and st.best == 12
    assert [m.reached_on for m in st.milestones] == [on(10), on(23)]
    assert len({m.key for m in st.milestones}) == 2                   # two Runs, two separate rewards


def test_day_31_starts_a_new_lap():
    st = compute_run(days((1, 40)), on(40))
    assert st.days == 40 and st.lap_day == 10
    assert [m.bonus.days for m in st.milestones] == [10, 20, 30, 10]
    assert compute_run(days((1, 30)), on(30)).days_to_next == 10
