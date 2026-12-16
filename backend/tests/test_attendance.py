"""The streak engine against the business model's worked example (Riya) and edge cases."""
from datetime import date, datetime, timedelta

from app.domain.attendance import WeekFacts, compute

W1 = date(2026, 9, 7)  # a Monday


def wk(n: int) -> date:
    return W1 + timedelta(weeks=n - 1)


def after(n: int) -> datetime:
    """A moment just after week n has closed."""
    return datetime.combine(wk(n) + timedelta(days=7), datetime.min.time()) + timedelta(hours=1)


def riya(until: int) -> list[WeekFacts]:
    plan = {
        1: WeekFacts(wk(1), 2), 2: WeekFacts(wk(2), 2), 3: WeekFacts(wk(3), 2), 4: WeekFacts(wk(4), 2),
        5: WeekFacts(wk(5), 1, proxy_in=1),           # 1 order + Proxy from her partner
        6: WeekFacts(wk(6), 1),                       # exams, 1 order
        7: WeekFacts(wk(7), 2, backlog_saves_prev=1),  # new restaurant (Backlog 1 of 2) + 2 orders
        8: WeekFacts(wk(8), 2), 9: WeekFacts(wk(9), 2), 10: WeekFacts(wk(10), 2),
        11: WeekFacts(wk(11), 0),                     # home for a festival
        12: WeekFacts(wk(12), 0),                     # no Backlog used
    }
    return [plan[i] for i in range(1, until + 1)]


def test_bronze_after_four_weeks():
    st = compute(riya(4), after(4))
    assert st.streak == 4 and st.badge == "bronze"
    assert st.bonuses_earned == ["bronze"]


def test_proxy_meets_week_five():
    st = compute(riya(5), after(5))
    assert st.weeks[4].status == "met" and st.streak == 5


def test_week_six_missed_is_at_risk_with_seven_days():
    st = compute(riya(6), after(6))
    assert st.weeks[5].status == "at_risk"
    assert st.at_risk_week == wk(6)
    assert st.save_deadline == datetime.combine(wk(8), datetime.min.time())
    assert st.streak == 5 and st.badge == "bronze"


def test_backlog_saves_week_six_and_streak_is_seven():
    st = compute(riya(7), after(7))
    assert st.weeks[5].status == "saved"
    assert st.backlogs_used == 1
    assert st.streak == 7


def test_silver_at_week_eight():
    st = compute(riya(8), after(8))
    assert st.streak == 8 and st.badge == "silver"
    assert st.bonuses_earned == ["bronze", "silver"]


def test_unsaved_week_eleven_drops_silver_to_bronze_streak_four():
    st = compute(riya(12), after(12))
    assert st.weeks[10].status == "missed"
    assert st.weeks[10].streak_after == 4 and st.weeks[10].badge_after == "bronze"
    assert st.backlogs_used == 0  # a new run starts after the drop


def test_save_happens_mid_week_before_close():
    facts = riya(6) + [WeekFacts(wk(7), 0, backlog_saves_prev=1)]
    now = datetime.combine(wk(7) + timedelta(days=2), datetime.min.time())
    st = compute(facts, now)
    assert st.weeks[5].status == "saved" and st.streak == 6
    assert st.weeks[6].status == "in_progress"
    assert st.at_risk_week is None


def test_bonus_is_not_granted_twice():
    weeks = [WeekFacts(wk(i), 2) for i in range(1, 5)] + [WeekFacts(wk(5), 0), WeekFacts(wk(6), 0)]
    weeks += [WeekFacts(wk(i), 2) for i in range(7, 11)]
    st = compute(weeks, after(10))
    assert st.bonuses_earned == ["bronze"]  # re-reaching Bronze gives no second coupon
    assert st.badge == "bronze"


def test_backlog_limit_two_per_streak():
    weeks = []
    for i in range(1, 9):
        # alternate miss / save-with-backlog-and-miss pattern
        if i in (2, 4, 6):
            weeks.append(WeekFacts(wk(i), 0, backlog_saves_prev=0))
        elif i in (3, 5, 7):
            weeks.append(WeekFacts(wk(i), 2, backlog_saves_prev=1))
        else:
            weeks.append(WeekFacts(wk(i), 2))
    st = compute(weeks, after(8))
    saved = [w for w in st.weeks if w.status == "saved"]
    assert len(saved) == 2  # third Backlog refused
    assert any(w.status == "missed" for w in st.weeks)


def test_proxy_out_can_break_lender_week():
    st = compute([WeekFacts(wk(1), 2, proxy_out=1)], after(1))
    assert st.weeks[0].orders == 1 and st.weeks[0].status == "at_risk"


def test_gold_holds_three_backlogs():
    weeks = [WeekFacts(wk(i), 2) for i in range(1, 13)]
    st = compute(weeks, after(12))
    assert st.badge == "gold" and st.backlogs_allowed == 3
