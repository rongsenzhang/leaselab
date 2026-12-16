"""Offline behavioural checks, including masking and decision accounting."""
from datetime import datetime, timedelta
import unittest

import numpy as np
import torch

if __package__:
    from . import experiments as exp, generators, policy, bdg2
else:
    import experiments as exp
    import generators
    import policy
    import bdg2


class OccupancyTests(unittest.TestCase):
    def test_missing_information_not_in_context(self):
        data = exp.offices(3, 6)
        poisoned = data.copy()
        poisoned[:, exp.GAP, 0] = 100000
        for a, b in zip(exp.context(data), exp.context(poisoned)):
            np.testing.assert_array_equal(a, b)
        self.assertEqual(data.shape, (15, 20, 3))

    def test_limit_equality_and_false_clear(self):
        data = np.zeros((5, 20, 3))
        data[:, 6, 0] = [234, 235, 233, 220, 210]
        data[3, 4, 1] = 181   # B known over limit
        data[4, 8, 2] = 91    # C known over limit
        fill = np.repeat(np.array([[234], [234], [235], [200], [260]]), 4, axis=1)
        scores = exp.score(data, fill)
        self.assertEqual(scores["false_clear"], 1)
        self.assertEqual(scores["false_block"], 1)
        np.testing.assert_array_equal(exp.screening(data, fill)[2], [0, 0, 0, 1, 1])

    def test_transforms_fit_training_only(self):
        x = np.array([[0., 1.], [2., 1.]])
        typical, _ = exp.scaled(x, x)
        poisoned, _ = exp.scaled(x, x * 1000)
        np.testing.assert_array_equal(typical, poisoned)


class NeuralTests(unittest.TestCase):
    def test_diffusion_noise_grows_and_stops_at_clean_boundary(self):
        _, _, cumulative, previous, variance = generators.cosine_schedule(32)
        self.assertTrue(torch.all(cumulative < previous))
        self.assertEqual(float(variance[0]), 0.)
        self.assertTrue(torch.all(variance[1:] > 0))

    def test_both_samplers_run_and_repeat_with_a_seed(self):
        torch.set_num_threads(1)
        x = torch.arange(48).reshape(16, 3).float() / 48
        y = torch.arange(64).reshape(16, 4).float() / 64
        for sampler in (generators.cgan, generators.ddpm):
            torch.manual_seed(42)
            first = sampler(x, y, x[:2], draws=3, updates=5, batch=8)
            torch.manual_seed(42)
            second = sampler(x, y, x[:2], draws=3, updates=5, batch=8)
            self.assertEqual(first.shape, (3, 2, 4))
            self.assertTrue(torch.isfinite(first).all())
            self.assertTrue(torch.equal(first, second))
            self.assertFalse(torch.equal(first[0], first[1]))


class PolicyTests(unittest.TestCase):
    def test_at_most_one_audit_and_never_for_known_breach(self):
        demand = np.full(10, 233.)
        known = np.array([True, False, False, False, False] + [True]*5)
        seen = policy.states(demand, known)
        rule = np.ones((5, policy.N_STATES), dtype=bool)
        selected = policy.apply_rule(rule, seen)
        np.testing.assert_array_equal(selected.sum(axis=1), [1, 0])
        self.assertTrue(selected[0, 1])

    def test_no_lookahead_at_decision_time(self):
        seen = np.array([[0, 2, 0, 0, 0], [0, 2, 3, 4, 5]])
        rule = np.zeros((5, policy.N_STATES), dtype=bool)
        rule[1, 2] = True
        selected = policy.apply_rule(rule, seen)
        np.testing.assert_array_equal(selected[0], selected[1])

    def test_q_and_stopping_rules_save_the_audit_for_the_expensive_day(self):
        # Every Monday's false block costs 1. Tuesday's miss costs 5.
        s = np.full((20, 5), 2)
        loss = np.tile([1., 5., 0., 0., 0.], (20, 1))
        for rule in (policy.dynamic_programming(s, loss),
                     policy.q_learning(s, loss, seed=14, episodes=3000)):
            selected = policy.apply_rule(rule, s)
            self.assertTrue(np.all(selected[:, 1]))


class EnergyTests(unittest.TestCase):
    def test_no_target_or_future_values_as_inputs(self):
        t = datetime(2017, 1, 3, 9)
        data = {t - timedelta(weeks=w) + timedelta(hours=h): [float(10*w+h)]
                for w in range(5) for h in range(5)}
        data[t + timedelta(hours=5)] = [999999]
        train, test = bdg2.windows(data, 1)
        self.assertEqual(len(train), 0)
        self.assertEqual(len(test), 1)
        _, x, y = test[0]
        self.assertEqual(len(x), 17)
        np.testing.assert_array_equal(x[:5], [0, 11, 12, 13, 14])
        np.testing.assert_array_equal(y, [1, 2, 3, 4])
        self.assertEqual(x.max(), 44)
        data[t - timedelta(weeks=2) + timedelta(hours=2)] = [np.nan]
        self.assertEqual(len(bdg2.windows(data, 1)[1]), 0)

    def test_exactly_ten_percent_under_is_not_counted_as_more(self):
        target = np.full((2, 4), 100.)
        forecast = np.array([[90., 90., 90., 90.], [89., 89., 89., 89.]])
        self.assertEqual(bdg2.score(target, forecast)["peak_misses"], 1)


if __name__ == "__main__":
    unittest.main()
