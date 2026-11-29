import unittest

from messinho_linguistic_context import (
    CONTRACT_VERSION, format_linguistic_context, validate_linguistic_context,
)


def sample_context():
    return {
        "version": CONTRACT_VERSION,
        "language": {
            "primary_language": "ar-tn", "response_language": "ar-tn",
            "confidence": 0.91, "scripts": ["Arabic", "Latin"],
        },
        "segments": [
            {"language": "ar-tn", "script": "Arabic", "confidence": 0.9},
            {"language": "de", "script": "Latin", "confidence": 0.8},
        ],
        "semantic_cues": {
            "negation_scope_cues": ["not_yet"],
            "qualified_evaluation_cues": [],
            "uncertainty_cues": ["uncertainty"],
            "contrast_cues": ["contrast"],
            "causal_cues": ["causal"],
            "conditional_cues": ["conditional"],
            "comparative_cues": ["comparative"],
            "temporal_cues": ["temporal"],
        },
        "grammar_finding_codes": ["de_subject_verb_pattern", "ar_tn_word_order_candidate"],
        "sentence_structure_codes": ["clause_main_or_initial", "order_subject_before_verb_candidate"],
        "semantic_concept_types": ["player_readiness", "performance_quality"],
        "semantic_relation_types": ["qualification_candidate", "causal_candidate", "conditional_candidate", "comparative_candidate", "temporal_candidate"],
        "action": {"mode": "answer", "explicit": False, "target_language": None, "requires_clarification": False},
        "dialogue": {
            "follow_up_signal": "pending_question_reply",
            "assistant_awaiting_answer": True,
            "question_form": "indirect",
        },
    }


class LinguisticContextContractTests(unittest.TestCase):
    def test_valid_context_is_detached_and_normalized(self):
        source = sample_context()
        result = validate_linguistic_context(source)
        self.assertEqual(result["version"], CONTRACT_VERSION)
        self.assertEqual(result["language"]["response_language"], "ar-tn")
        self.assertEqual(result["segments"][1]["language"], "de")
        self.assertIsNot(result, source)
        self.assertEqual(result["language"]["confidence"], 0.91)
        self.assertEqual(result["dialogue"]["question_form"], "indirect")
        self.assertEqual(result["semantic_concept_types"], ["player_readiness", "performance_quality"])

    def test_format_is_deterministic_and_marks_hints_as_heuristic(self):
        context = sample_context()
        first = format_linguistic_context(context)
        second = format_linguistic_context(context)
        self.assertEqual(first, second)
        self.assertIn("heuristic hints", first)
        self.assertIn('"response_language":"ar-tn"', first)

    def test_rejects_unknown_fields_and_versions(self):
        context = sample_context()
        context["source_text"] = "private user text"
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["version"] = "unknown"
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)

    def test_rejects_invalid_language_confidence_and_script(self):
        for mutate in (
            lambda c: c["language"].update(confidence=1.1),
            lambda c: c["language"].update(primary_language="xx"),
            lambda c: c["language"].update(scripts=["Cyrillic"]),
        ):
            context = sample_context()
            mutate(context)
            with self.assertRaises(ValueError):
                validate_linguistic_context(context)

    def test_rejects_unbounded_or_unsupported_semantic_cues(self):
        context = sample_context()
        context["semantic_cues"]["contrast_cues"] = ["causality"]
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["segments"] = context["segments"] * 3
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)

    def test_rejects_invalid_dialogue_grammar_structure_relation_and_action(self):
        context = sample_context()
        context["dialogue"]["assistant_awaiting_answer"] = "yes"
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["dialogue"]["question_form"] = "guess"
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["grammar_finding_codes"] = ["<script>"]
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["sentence_structure_codes"] = ["invented_parse"]
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["semantic_concept_types"] = ["invented_concept"]
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["semantic_concept_types"] = ["player_readiness"] * 11
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["semantic_relation_types"] = ["causes"]
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["action"]["mode"] = "execute_sql"
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["action"]["mode"] = "translate"
        context["action"]["explicit"] = True
        context["action"]["target_language"] = None
        context["action"]["requires_clarification"] = False
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
        context = sample_context()
        context["action"]["mode"] = "answer"
        context["action"]["explicit"] = True
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)


if __name__ == "__main__":
    unittest.main()


    def test_accepts_expanded_discourse_cues_and_relation_candidates(self):
        context = sample_context()
        result = validate_linguistic_context(context)
        self.assertEqual(result["semantic_cues"]["causal_cues"], ["causal"])
        self.assertEqual(result["semantic_cues"]["conditional_cues"], ["conditional"])
        self.assertEqual(result["semantic_cues"]["comparative_cues"], ["comparative"])
        self.assertEqual(result["semantic_cues"]["temporal_cues"], ["temporal"])
        self.assertIn("temporal_candidate", result["semantic_relation_types"])

    def test_rejects_unknown_expanded_discourse_cues(self):
        context = sample_context()
        context["semantic_cues"]["causal_cues"] = ["cause_is_true"]
        with self.assertRaises(ValueError):
            validate_linguistic_context(context)
