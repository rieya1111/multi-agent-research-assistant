from services.llm import generate_text
from services.scholar import papers_to_markdown_table


def run_writer(
    topic: str,
    depth: str,
    mode: str,
    research_notes: str,
    verification_notes: str,
    papers: list[dict],
) -> str:
    if mode == "literature":
        matrix_md = papers_to_markdown_table(papers)
        narrative = generate_text(
            f"You are a Report Writer Agent. Write a concise, well-structured Markdown literature review "
            f"for '{topic}' (depth: {depth}) covering key trends, algorithms, and gaps. Do NOT invent citations.\n\n"
            f"Research Notes:\n{research_notes}\n\nVerification Notes:\n{verification_notes}"
        )
        return (
            f"# Literature Review: {topic}\n\n"
            f"{narrative.strip()}\n\n"
            f"---\n\n"
            f"## Structured Literature Matrix (Deduplicated & Sorted by Year)\n\n"
            f"{matrix_md}\n"
        )

    return generate_text(
        f"You are a Report Writer Agent. Write a clear, structured Markdown brief on '{topic}' "
        f"(depth: {depth}) using these notes and audit findings. Include a Sources section.\n\n"
        f"Research Notes:\n{research_notes}\n\nVerification Notes:\n{verification_notes}"
    )