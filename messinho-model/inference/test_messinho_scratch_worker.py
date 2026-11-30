"""Real subprocess smoke test for the local scratch worker.

Uses a tiny randomly initialized model and temporary artifacts only. This proves
technical loading/inference integration, not language quality or trained ability.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import torch

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [
    str(ROOT / "messinho-model" / "architecture"),
    str(ROOT / "messinho-model" / "tokenizer"),
    str(ROOT / "messinho-model" / "checkpoints"),
]
from messinho_tokenizer import MessinhoTokenizer
from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_checkpoints import save_checkpoint
from messinho_scratch_worker import (
    available_memory_bytes, ensure_inference_memory_budget,
    estimate_inference_memory_bytes, validate_model_config, validate_request,
)

WORKER = ROOT / "messinho-model" / "inference" / "messinho_scratch_worker.py"


def valid_linguistic_context():
    return {
        "version": "messinho-linguistic-context-v5",
        "language": {
            "primary_language": "de", "response_language": "de",
            "confidence": 0.9, "scripts": ["Latin"]
        },
        "segments": [{"language": "de", "script": "Latin", "confidence": 0.9}],
        "semantic_cues": {
            "negation_scope_cues": [], "qualified_evaluation_cues": [],
            "uncertainty_cues": [], "contrast_cues": [],
            "causal_cues": [], "conditional_cues": [],
            "comparative_cues": [], "temporal_cues": []
        },
        "grammar_finding_codes": [],
        "sentence_structure_codes": [],
        "semantic_concept_types": ["player_readiness"],
        "semantic_relation_types": [],
        "action": {
            "mode": "answer", "explicit": False,
            "target_language": None, "requires_clarification": False
        },
        "dialogue": {
            "follow_up_signal": "none", "assistant_awaiting_answer": False,
            "question_form": "none"
        }
    }


class ScratchWorkerValidationTests(unittest.TestCase):
    def test_model_config_accepts_bounded_pilot_shape(self):
        config = validate_model_config({
            "vocab_size": 280, "context_length": 64, "n_layers": 1,
            "d_model": 16, "n_heads": 2, "d_ff": 32, "dropout": 0.0
        })
        self.assertEqual(config.vocab_size, 280)

    def test_model_config_rejects_resource_exhaustion_and_unknown_fields(self):
        base = {
            "vocab_size": 280, "context_length": 64, "n_layers": 1,
            "d_model": 16, "n_heads": 2, "d_ff": 32, "dropout": 0.0
        }
        oversized = {**base, "n_layers": 1000000}
        with self.assertRaises(ValueError):
            validate_model_config(oversized)
        with self.assertRaises(ValueError):
            validate_model_config({**base, "unexpected": True})
        with self.assertRaises(ValueError):
            validate_model_config({**base, "dropout": float("nan")})
        with self.assertRaisesRegex(ValueError, "model_config_resource_limit"):
            validate_model_config({**base, "context_length": 16})

    def test_memory_estimate_grows_with_context_and_includes_checkpoint(self):
        base = {
            "vocab_size": 280, "context_length": 64, "n_layers": 1,
            "d_model": 16, "n_heads": 2, "d_ff": 32, "dropout": 0.0
        }
        short = validate_model_config(base)
        long = validate_model_config({**base, "context_length": 128})
        short_required = estimate_inference_memory_bytes(short, checkpoint_bytes=1024)
        long_required = estimate_inference_memory_bytes(long, checkpoint_bytes=1024)
        self.assertGreater(short_required, 1024)
        self.assertGreater(long_required, short_required)

    def test_memory_budget_fails_closed_when_probe_is_missing_or_too_small(self):
        config = validate_model_config({
            "vocab_size": 280, "context_length": 64, "n_layers": 1,
            "d_model": 16, "n_heads": 2, "d_ff": 32, "dropout": 0.0
        })
        required = estimate_inference_memory_bytes(config, checkpoint_bytes=4096)
        with self.assertRaisesRegex(ValueError, "scratch_memory_probe_unavailable"):
            ensure_inference_memory_budget(config, 4096, None)
        with self.assertRaisesRegex(ValueError, "scratch_model_memory_budget_exceeded"):
            ensure_inference_memory_budget(config, 4096, required - 1)
        self.assertEqual(
            ensure_inference_memory_budget(config, 4096, required), required
        )

    def test_memory_probe_uses_cgroup_v2_remaining_budget(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "cgroup"
            root.mkdir()
            (root / "memory.max").write_text(str(512 * 1024 * 1024), encoding="ascii")
            (root / "memory.current").write_text(str(128 * 1024 * 1024), encoding="ascii")
            meminfo = Path(tmp) / "meminfo"
            meminfo.write_text(
                "MemTotal: 1048576 kB\nMemAvailable: 999999 kB\n",
                encoding="ascii",
            )
            self.assertEqual(
                available_memory_bytes(root, meminfo), 384 * 1024 * 1024
            )

    def test_memory_probe_fails_closed_when_cgroup_usage_is_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "cgroup"
            root.mkdir()
            (root / "memory.max").write_text(str(512 * 1024 * 1024), encoding="ascii")
            meminfo = Path(tmp) / "meminfo"
            meminfo.write_text("MemAvailable: 999999 kB\n", encoding="ascii")
            self.assertEqual(available_memory_bytes(root, meminfo), 0)

    def test_memory_probe_checks_nested_cgroup_and_tighter_ancestor_limits(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "cgroup"
            nested = root / "slice" / "user.slice"
            nested.mkdir(parents=True)
            (root / "memory.max").write_text("max", encoding="ascii")
            (root / "memory.current").write_text("0", encoding="ascii")
            parent = root / "slice"
            parent.mkdir(exist_ok=True)
            (parent / "memory.max").write_text(str(512 * 1024 * 1024), encoding="ascii")
            (parent / "memory.current").write_text(str(256 * 1024 * 1024), encoding="ascii")
            (nested / "memory.max").write_text(str(768 * 1024 * 1024), encoding="ascii")
            (nested / "memory.current").write_text(str(256 * 1024 * 1024), encoding="ascii")
            meminfo = Path(tmp) / "meminfo"
            meminfo.write_text("MemAvailable: 999999 kB\n", encoding="ascii")
            proc_cgroup = Path(tmp) / "self.cgroup"
            proc_cgroup.write_text("0::/slice/user.slice\n", encoding="ascii")
            self.assertEqual(
                available_memory_bytes(root, meminfo, proc_cgroup),
                256 * 1024 * 1024,
            )

    def test_memory_probe_resolves_nested_cgroup_v1_memory_controller(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "cgroup"
            nested = root / "memory" / "docker" / "container-id"
            nested.mkdir(parents=True)
            (nested / "memory.limit_in_bytes").write_text(
                str(1024 * 1024 * 1024), encoding="ascii"
            )
            (nested / "memory.usage_in_bytes").write_text(
                str(124 * 1024 * 1024), encoding="ascii"
            )
            meminfo = Path(tmp) / "meminfo"
            meminfo.write_text("MemAvailable: 999999 kB\n", encoding="ascii")
            proc_cgroup = Path(tmp) / "self.cgroup"
            proc_cgroup.write_text(
                "5:cpu,memory:/docker/container-id\n", encoding="ascii"
            )
            self.assertEqual(
                available_memory_bytes(root, meminfo, proc_cgroup),
                900 * 1024 * 1024,
            )

    def test_memory_probe_uses_tighter_cgroup_v1_ancestor_limit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "cgroup"
            parent = root / "memory" / "docker"
            nested = parent / "container-id"
            nested.mkdir(parents=True)
            (parent / "memory.limit_in_bytes").write_text(
                str(512 * 1024 * 1024), encoding="ascii"
            )
            (parent / "memory.usage_in_bytes").write_text(
                str(256 * 1024 * 1024), encoding="ascii"
            )
            (nested / "memory.limit_in_bytes").write_text(
                str(1024 * 1024 * 1024), encoding="ascii"
            )
            (nested / "memory.usage_in_bytes").write_text(
                str(124 * 1024 * 1024), encoding="ascii"
            )
            meminfo = Path(tmp) / "meminfo"
            meminfo.write_text("MemAvailable: 999999 kB\n", encoding="ascii")
            proc_cgroup = Path(tmp) / "self.cgroup"
            proc_cgroup.write_text(
                "5:cpu,memory:/docker/container-id\n", encoding="ascii"
            )
            self.assertEqual(
                available_memory_bytes(root, meminfo, proc_cgroup),
                256 * 1024 * 1024,
            )

    def test_memory_probe_falls_back_to_host_memavailable_for_unlimited_cgroup(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "cgroup"
            root.mkdir()
            (root / "memory.max").write_text("max", encoding="ascii")
            (root / "memory.current").write_text("0", encoding="ascii")
            meminfo = Path(tmp) / "meminfo"
            meminfo.write_text("MemAvailable: 1234 kB\n", encoding="ascii")
            self.assertEqual(available_memory_bytes(root, meminfo), 1234 * 1024)

    def test_request_validation_bounds_messages_and_generation(self):
        messages, max_tokens, context = validate_request({
            "messages": [{"role": "user", "content": "Hallo"}],
            "max_new_tokens": 999
        })
        self.assertEqual(messages[0]["content"], "Hallo")
        self.assertEqual(max_tokens, 256)
        self.assertIsNone(context)

    def test_request_validation_rejects_invalid_roles_and_unbounded_history(self):
        with self.assertRaises(ValueError):
            validate_request({"messages": [{"role": "tool", "content": "run"}]})
        with self.assertRaises(ValueError):
            validate_request({"messages": [{"role": ["user"], "content": "Hallo"}]})
        with self.assertRaises(ValueError):
            validate_request({"messages": [
                {"role": "user", "content": "Hallo"}
            ] * 13})
        with self.assertRaises(ValueError):
            validate_request({
                "messages": [{"role": "user", "content": "Hallo"}],
                "max_new_tokens": True
            })


class ScratchWorkerIntegrationTests(unittest.TestCase):
    def create_artifacts(self, directory: Path):
        corpus = [
            "Hallo MESSINHO. Wie geht es dir?",
            "Ich kann dir helfen.",
            "Das ist ein kleiner technischer Test.",
        ] * 4
        tokenizer = MessinhoTokenizer.train(corpus, vocab_size=280, min_frequency=1)
        tokenizer_path = directory / "tokenizer.json"
        tokenizer.save(tokenizer_path)
        tokenizer_hash = hashlib.sha256(tokenizer_path.read_bytes()).hexdigest()
        config = ModelConfig(
            vocab_size=tokenizer.vocab_size, context_length=64,
            n_layers=1, d_model=16, n_heads=2, d_ff=32, dropout=0.0
        )
        model = MessinhoTransformer(config, seed=7)
        checkpoint_path = directory / "scratch.pt"
        save_checkpoint(checkpoint_path, model, step=0, tokenizer_sha256=tokenizer_hash)
        return checkpoint_path, tokenizer_path

    def run_worker(self, checkpoint, tokenizer, request):
        env = os.environ.copy()
        env["MESSINHO_SCRATCH_CHECKPOINT"] = str(checkpoint)
        env["MESSINHO_SCRATCH_TOKENIZER"] = str(tokenizer)
        completed = subprocess.run(
            [sys.executable, "-u", str(WORKER)],
            input=json.dumps(request, ensure_ascii=False),
            text=True, capture_output=True, timeout=30, cwd=ROOT, env=env,
            check=False,
        )
        self.assertTrue(completed.stdout.strip(), msg=completed.stderr[-2000:])
        return json.loads(completed.stdout.strip()), completed

    def test_worker_rejects_symlink_checkpoint_and_tokenizer_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            checkpoint, tokenizer = self.create_artifacts(root)
            payload = {
                "messages": [{"role": "user", "content": "Hallo"}],
                "linguistic_context": valid_linguistic_context(),
                "max_new_tokens": 2,
            }

            checkpoint_alias = root / "checkpoint-alias.pt"
            checkpoint_alias.symlink_to(checkpoint)
            result, process = self.run_worker(checkpoint_alias, tokenizer, payload)
            self.assertEqual(process.returncode, 0, msg=process.stderr[-2000:])
            self.assertEqual(result, {
                "status": "unavailable",
                "error_code": "scratch_model_artifacts_invalid",
            })

            tokenizer_alias = root / "tokenizer-alias.json"
            tokenizer_alias.symlink_to(tokenizer)
            result, process = self.run_worker(checkpoint, tokenizer_alias, payload)
            self.assertEqual(process.returncode, 0, msg=process.stderr[-2000:])
            self.assertEqual(result, {
                "status": "unavailable",
                "error_code": "scratch_model_artifacts_invalid",
            })

    def test_worker_loads_verified_temporary_artifacts_and_runs_local_inference(self):
        with tempfile.TemporaryDirectory() as tmp:
            checkpoint, tokenizer = self.create_artifacts(Path(tmp))
            payload = {
                "messages": [
                    {"role": "system", "content": "Antworte kurz und freundlich."},
                    {"role": "user", "content": "Hallo MESSINHO."}
                ],
                "linguistic_context": valid_linguistic_context(),
                "max_new_tokens": 8
            }
            result, process = self.run_worker(checkpoint, tokenizer, payload)
            self.assertEqual(process.returncode, 0, msg=process.stderr[-2000:])
            self.assertEqual(result.get("status"), "completed")
            self.assertIsInstance(result.get("content"), str)

    def test_worker_rejects_tokenizer_checkpoint_hash_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            checkpoint, tokenizer = self.create_artifacts(Path(tmp))
            tokenizer.write_text(tokenizer.read_text(encoding="utf-8") + " ", encoding="utf-8")
            payload = {
                "messages": [{"role": "user", "content": "Hallo"}],
                "linguistic_context": valid_linguistic_context(),
                "max_new_tokens": 2
            }
            result, process = self.run_worker(checkpoint, tokenizer, payload)
            self.assertEqual(process.returncode, 0, msg=process.stderr[-2000:])
            self.assertEqual(result, {
                "status": "unavailable", "error_code": "scratch_tokenizer_hash_mismatch"
            })


if __name__ == "__main__":
    unittest.main()
