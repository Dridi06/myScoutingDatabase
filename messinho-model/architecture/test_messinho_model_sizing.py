import unittest

from messinho_model_sizing import (
    PROFILES,
    all_profile_estimates,
    estimate_profile,
    exact_parameter_count,
)
from messinho_transformer import ModelConfig, MessinhoTransformer


class ModelSizingTests(unittest.TestCase):
    def test_pilot_count_matches_actual_model_parameters(self):
        actual = MessinhoTransformer(PROFILES["pilot"], seed=1).parameter_count()
        self.assertEqual(exact_parameter_count(PROFILES["pilot"]), actual)
        self.assertEqual(actual, 1_574_016)

    def test_all_profiles_are_valid_and_monotonically_larger(self):
        estimates = all_profile_estimates()
        counts = [item["parameters"] for item in estimates]
        self.assertEqual([item["profile"] for item in estimates],
                         ["pilot", "pilot_plus", "research_baseline"])
        self.assertEqual(counts, sorted(counts))
        for config in PROFILES.values():
            config.validate()

    def test_bf16_persistent_estimate_is_lower_than_fp32(self):
        fp32 = estimate_profile("pilot", precision="fp32")
        bf16 = estimate_profile("pilot", precision="bf16")
        self.assertEqual(fp32["persistent_training_state_bytes"],
                         fp32["parameters"] * 16)
        self.assertEqual(bf16["persistent_training_state_bytes"],
                         bf16["parameters"] * 12)
        self.assertLess(bf16["persistent_training_state_bytes"],
                        fp32["persistent_training_state_bytes"])

    def test_token_parameter_ratio_is_descriptive(self):
        estimate = estimate_profile("pilot", training_tokens=5_000_000)
        self.assertAlmostEqual(
            estimate["training_tokens_per_parameter"],
            5_000_000 / estimate["parameters"],
            places=4,
        )
        self.assertIn("not a quality threshold", estimate["training_scope"])

    def test_invalid_profile_precision_and_token_count_are_rejected(self):
        with self.assertRaises(ValueError):
            estimate_profile("unknown")
        with self.assertRaises(ValueError):
            estimate_profile("pilot", precision="int8")
        with self.assertRaises(ValueError):
            estimate_profile("pilot", training_tokens=-1)

    def test_formula_supports_non_default_valid_config(self):
        config = ModelConfig(vocab_size=300, context_length=16, n_layers=2,
                             d_model=32, n_heads=4, d_ff=64, dropout=0.0)
        actual = MessinhoTransformer(config, seed=2).parameter_count()
        self.assertEqual(exact_parameter_count(config), actual)


if __name__ == "__main__":
    unittest.main()
