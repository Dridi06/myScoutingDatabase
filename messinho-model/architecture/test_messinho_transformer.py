import unittest
import torch
from messinho_transformer import ModelConfig, MessinhoTransformer, RMSNorm


class TransformerTests(unittest.TestCase):
    def tiny_config(self):
        return ModelConfig(vocab_size=300, context_length=16, n_layers=2,
                           d_model=32, n_heads=4, d_ff=64, dropout=0.0)

    def test_default_parameter_count_matches_blueprint_estimate(self):
        model = MessinhoTransformer(seed=7)
        self.assertEqual(model.parameter_count(), 1574016)

    def test_logits_shape_and_weight_tying(self):
        model = MessinhoTransformer(self.tiny_config(), seed=3)
        logits = model(torch.randint(0, 300, (2, 7)))
        self.assertEqual(tuple(logits.shape), (2, 7, 300))
        self.assertIs(model.lm_head.weight, model.token_embedding.weight)

    def test_causal_attention_blocks_future_information(self):
        torch.manual_seed(4)
        model = MessinhoTransformer(self.tiny_config(), seed=5).eval()
        first = torch.tensor([[10, 11, 12, 13]])
        changed_future = torch.tensor([[10, 11, 99, 98]])
        with torch.no_grad():
            a = model(first)
            b = model(changed_future)
        self.assertTrue(torch.allclose(a[:, :2], b[:, :2], atol=1e-6, rtol=1e-5))

    def test_loss_and_gradients_are_finite_and_nonzero(self):
        model = MessinhoTransformer(self.tiny_config(), seed=9)
        tokens = torch.randint(0, 300, (2, 8))
        logits = model(tokens[:, :-1])
        loss = torch.nn.functional.cross_entropy(
            logits.reshape(-1, 300), tokens[:, 1:].reshape(-1)
        )
        loss.backward()
        self.assertTrue(torch.isfinite(loss).item())
        grads = [p.grad for p in model.parameters() if p.grad is not None]
        self.assertTrue(grads)
        self.assertTrue(all(torch.isfinite(g).all().item() for g in grads))
        self.assertTrue(any(g.abs().sum().item() > 0 for g in grads))

    def test_random_initialization_is_not_zero_and_seed_is_reproducible(self):
        a = MessinhoTransformer(self.tiny_config(), seed=123)
        b = MessinhoTransformer(self.tiny_config(), seed=123)
        self.assertTrue(torch.equal(a.token_embedding.weight, b.token_embedding.weight))
        self.assertGreater(a.token_embedding.weight.std().item(), 0.001)
        self.assertFalse(torch.count_nonzero(a.token_embedding.weight).item() == 0)

    def test_invalid_shapes_context_and_config_are_rejected(self):
        model = MessinhoTransformer(self.tiny_config())
        with self.assertRaises(ValueError):
            model(torch.ones(3, dtype=torch.long))
        with self.assertRaises(ValueError):
            model(torch.ones((1, 17), dtype=torch.long))
        with self.assertRaises(ValueError):
            ModelConfig(d_model=30, n_heads=4).validate()

    def test_rmsnorm_preserves_shape_and_finite_values(self):
        norm = RMSNorm(32)
        result = norm(torch.randn(2, 5, 32))
        self.assertEqual(tuple(result.shape), (2, 5, 32))
        self.assertTrue(torch.isfinite(result).all().item())


if __name__ == "__main__":
    unittest.main()
