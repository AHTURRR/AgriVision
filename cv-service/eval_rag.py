"""
AgriVision Automated RAG v2 Evaluation Benchmark
------------------------------------------------
Measures:
  - Context Recall@3
  - Mean Reciprocal Rank (MRR@3)
  - GraphRAG Entity & Multi-Hop Hit Rate
  - Deterministic Agronomic Guardrail Accuracy
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

from graph_rag import validate_agronomic_output
from rag_engine import rag_engine


def run_benchmark() -> int:
    dataset_path = BASE_DIR / "eval" / "golden_dataset.json"
    data = json.loads(dataset_path.read_text(encoding="utf-8"))

    r_cases = data["retrieval_cases"]
    g_cases = data["guardrail_cases"]

    recall_hits = 0
    mrr_sum = 0.0
    graph_expected = 0
    graph_hits = 0

    print("=== 1. RETRIEVAL & GRAPHRAG BENCHMARK ===")
    for case in r_cases:
        res = rag_engine.retrieve_rich(
            query=case["query"],
            disease_key=case.get("disease_key"),
            crop=case.get("crop"),
            telemetry=case.get("telemetry"),
            top_k=3,
        )
        docs = res["documents"]
        expected_kws = [kw.lower() for kw in case["expected_keywords"]]

        first_hit_rank = None
        for idx, doc in enumerate(docs, start=1):
            blob = (doc["title"] + " " + doc["text"]).lower()
            matched = sum(1 for kw in expected_kws if kw in blob)
            if matched >= max(1, len(expected_kws) - 1):
                first_hit_rank = idx
                break

        if first_hit_rank is not None:
            recall_hits += 1
            mrr_sum += 1.0 / first_hit_rank
            status = f"PASS (rank={first_hit_rank})"
        else:
            status = "MISS"

        exp_graph = case.get("expect_graph_disease")
        g_status = "-"
        if exp_graph:
            graph_expected += 1
            if exp_graph in res["graph"]["detected_diseases"] and res["graph"]["facts"]:
                graph_hits += 1
                g_status = "GRAPH_OK"
            else:
                g_status = "GRAPH_MISS"

        top_title = docs[0]["title"] if docs else "NONE"
        print(f"  [{case['id']}] {status:16s} | {g_status:10s} | Top1: {top_title[:50]}")

    recall_at_3 = recall_hits / max(1, len(r_cases))
    mrr_at_3 = mrr_sum / max(1, len(r_cases))
    graph_rate = graph_hits / max(1, graph_expected)

    print("\n=== 2. DETERMINISTIC AGRONOMIC GUARDRAIL BENCHMARK ===")
    guard_correct = 0
    for gc in g_cases:
        out = validate_agronomic_output(text=gc["text"], disease_code=gc["disease_code"])
        ok = out["passed"] == gc["expect_pass"]
        if ok:
            guard_correct += 1
        print(
            f"  [{gc['id']}] {'PASS' if ok else 'FAIL'} | expected_pass={gc['expect_pass']} got={out['passed']} | violations={len(out['violations'])}"
        )

    guard_acc = guard_correct / max(1, len(g_cases))

    print("\n=== SUMMARY METRICS ===")
    print(f"  Context Recall@3 : {recall_at_3 * 100:.1f}% ({recall_hits}/{len(r_cases)})")
    print(f"  MRR@3            : {mrr_at_3:.3f}")
    print(f"  GraphRAG HitRate : {graph_rate * 100:.1f}% ({graph_hits}/{graph_expected})")
    print(f"  Guardrail Acc    : {guard_acc * 100:.1f}% ({guard_correct}/{len(g_cases)})")

    return 0 if (recall_at_3 >= 0.85 and guard_acc == 1.0) else 1


if __name__ == "__main__":
    raise SystemExit(run_benchmark())
