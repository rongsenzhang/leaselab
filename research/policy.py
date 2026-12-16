"""One archived independent count may be purchased per simulated week.

A request reveals the true daily peak for that day only. The policy sees
weekday, remaining budget and a bin of predicted distance from the local
planning limit. It cannot see true labels or later days when choosing.
"""
import numpy as np

LIMIT = 234  # 90% of 260 desks
MISSED = 5.0
FALSE_ALARM = 1.0
AUDIT = 0.2
CUTS = np.array([-12, -7, -3, 0, 3, 6, 12])
KNOWN = len(CUTS) + 1  # a breach was observed outside the missing interval
N_STATES = KNOWN + 1


def states(predicted_peak, known_breach):
    bins = np.searchsorted(CUTS, predicted_peak - LIMIT, side="left")
    return np.where(known_breach, KNOWN, bins).reshape(-1, 5)


def errors(predicted_peak, actual_peak, known_breach):
    missed = ~known_breach & (predicted_peak <= LIMIT) & (actual_peak > LIMIT)
    alarm = ~known_breach & (predicted_peak > LIMIT) & (actual_peak <= LIMIT)
    return missed.reshape(-1, 5), alarm.reshape(-1, 5)


def q_learning(s, penalty, seed, episodes=30000):
    """Off-policy tabular Q-learning with a finite horizon and no discount."""
    rng = np.random.default_rng(seed)
    # [day, remaining budget, risk bin, action]. Action 1 purchases a count.
    q = np.zeros((5, 2, N_STATES, 2))
    visits = np.zeros_like(q)
    for episode in range(episodes):
        week = rng.integers(len(s))
        remaining = 1
        for day in range(5):
            key = (day, remaining, s[week, day])
            exploration = max(0.08, 0.6 * (1 - episode / episodes))
            if remaining == 0 or key[2] == KNOWN:
                action = 0
            elif rng.random() < exploration:
                action = int(rng.integers(2))
            else:
                action = int(q[key].argmax())
            reward = -AUDIT if action else -penalty[week, day]
            remaining -= action
            target = reward
            if day < 4:
                nxt = s[week, day + 1]
                # With an exhausted budget or an observed breach, only skip is legal.
                choices = 2 if remaining and nxt != KNOWN else 1
                target += q[day + 1, remaining, nxt, :choices].max()
            entry = key + (action,)
            visits[entry] += 1
            rate = visits[entry] ** -0.65
            q[entry] += rate * (target - q[entry])
    return q[:, 1].argmax(axis=-1).astype(bool)


def dynamic_programming(s, penalty):
    """Empirical stopping rule based on mean training losses and daily bin rates.

    The expected benefit of spending the remaining audit today must exceed
    the value of keeping it for a later independent day. No test labels.
    """
    rule = np.zeros((5, N_STATES), dtype=bool)
    future = 0.0
    for day in reversed(range(5)):
        n = np.bincount(s[:, day], minlength=N_STATES)
        loss_sum = np.bincount(s[:, day], weights=penalty[:, day], minlength=N_STATES)
        benefit = loss_sum / np.maximum(n, 1) - AUDIT
        rule[day] = benefit > future
        future = float(n @ np.maximum(benefit, future) / n.sum())
    return rule


def apply_rule(rule, s):
    """Enforce one request a week using only the current day's observed state."""
    used = np.zeros_like(s, dtype=bool)
    available = np.ones(len(s), dtype=bool)
    for day in range(5):
        used[:, day] = available & (s[:, day] != KNOWN) & rule[day, s[:, day]]
        available &= ~used[:, day]
    return used


def evaluate(train, test, seed):
    """Each split is (estimated peak A, actual peak A, any observed site breach)."""
    s = states(train[0], train[2])
    miss, alarm = errors(*train)
    penalty = MISSED * miss + FALSE_ALARM * alarm
    near = np.zeros((5, N_STATES), dtype=bool)
    near[:, 2:6] = True  # first uncertain day with -6 <= margin <= 6 people
    rules = {
        "no_audit": np.zeros_like(near),
        "first_near": near,
        "q_learning": q_learning(s, penalty, seed),
        "dynamic_programming": dynamic_programming(s, penalty),
    }
    seen = states(test[0], test[2])
    miss, alarm = errors(*test)
    output = {}
    for name, rule in rules.items():
        audited = apply_rule(rule, seen)
        remaining_miss = int((miss & ~audited).sum())
        remaining_alarm = int((alarm & ~audited).sum())
        count = int(audited.sum())
        cost = MISSED * remaining_miss + FALSE_ALARM * remaining_alarm + AUDIT * count
        output[name] = dict(audits=count, false_clear=remaining_miss, false_block=remaining_alarm,
                            cost_per_week=round(cost / len(seen), 4))
    return output
