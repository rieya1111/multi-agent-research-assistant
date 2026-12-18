from services.llm import generate_text


def run_verifier(topic: str, research_notes: str, papers: list[dict]) -> str:
    missing_doi_count = sum(1 for p in papers if not p.get("doi"))
    extra_note = (
        f"\nMetadata check: {missing_doi_count} of {len(papers)} papers are missing a DOI."
        if papers
        else ""
    )
    return generate_text(
        f"You are a Fact-Checker Agent. Audit these research notes on '{topic}'. "
        f"Highlight uncertain claims, missing datasets/metrics, or citation gaps concisely:{extra_note}\n\n"
        f"{research_notes}"
    )