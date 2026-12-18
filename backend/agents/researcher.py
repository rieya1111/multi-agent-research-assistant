from services.llm import generate_text, web_search
from services.scholar import search_openalex_papers


def run_researcher(
    topic: str,
    depth: str,
    mode: str = "literature",
    from_year: int | None = 2022,
    to_year: int | None = 2026,
) -> dict:
    max_results = {"quick": 8, "standard": 15, "deep": 25}[depth]

    if mode == "literature":
        papers = search_openalex_papers(
            topic=topic,
            from_year=from_year,
            to_year=to_year,
            max_results=max_results,
        )
        summary_input = "\n".join(
            f"- ({p['year']}) {p['title']} | {p['authors']} | {p['venue']} | Citations: {p['citations']} | DOI: {p['doi'] or 'N/A'}"
            for p in papers
        ) or "No papers found."
        notes = generate_text(
            f"You are a Research Agent. Summarize the main themes, ML methods, and datasets across "
            f"these {len(papers)} papers for '{topic}' ({from_year}-{to_year}):\n{summary_input}"
        )
        return {"papers": papers, "notes": notes, "count": len(papers)}

    results = web_search(topic, max_results=min(max_results, 8))
    sources_text = "\n".join(
        f"- {r['title']} ({r['url']}): {r['snippet']}" for r in results
    ) or "No live search results returned."
    notes = generate_text(
        f"You are a Research Agent. Summarize the most useful facts and sources "
        f"for '{topic}' based on these search results:\n{sources_text}"
    )
    return {"papers": [], "notes": notes, "count": len(results)}