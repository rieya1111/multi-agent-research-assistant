import asyncio
import json
from collections.abc import AsyncGenerator

from agents.researcher import run_researcher
from agents.verifier import run_verifier
from agents.writer import run_writer
from services.scholar import papers_to_bibtex, papers_to_csv


def _sse_event(event_name: str, payload: dict) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"


async def run_research_pipeline(
    topic: str,
    depth: str,
    mode: str = "literature",
    from_year: int | None = 2022,
    to_year: int | None = 2026,
) -> AsyncGenerator[str, None]:
    # 1. Researcher
    source_label = f"OpenAlex ({from_year}-{to_year})" if mode == "literature" else "web"
    yield _sse_event(
        "agent_status",
        {"agent": "researcher", "status": "running", "message": f"Searching {source_label} for '{topic}'..."},
    )
    papers: list[dict] = []
    try:
        result = await asyncio.to_thread(run_researcher, topic, depth, mode, from_year, to_year)
        papers = result["papers"]
        research_notes = result["notes"]
        yield _sse_event(
            "agent_status",
            {
                "agent": "researcher",
                "status": "done",
                "message": f"Collected {result['count']} unique {'papers' if mode == 'literature' else 'sources'} and synthesized notes.",
            },
        )
    except Exception as exc:
        research_notes = f"Fallback notes for {topic} (search error: {exc})."
        yield _sse_event(
            "agent_status",
            {"agent": "researcher", "status": "done", "message": f"Search fallback: {exc}"},
        )

    # 2. Fact-Checker
    yield _sse_event(
        "agent_status",
        {"agent": "verifier", "status": "running", "message": "Auditing claims, DOIs, and citation gaps..."},
    )
    try:
        verification_notes = await asyncio.to_thread(run_verifier, topic, research_notes, papers)
        yield _sse_event(
            "agent_status",
            {"agent": "verifier", "status": "done", "message": "Completed claim and metadata audit."},
        )
    except Exception as exc:
        verification_notes = "Could not run LLM verification; verify claims manually."
        yield _sse_event(
            "agent_status",
            {"agent": "verifier", "status": "done", "message": f"Verification fallback: {exc}"},
        )

    # 3. Report Writer
    yield _sse_event(
        "agent_status",
        {"agent": "writer", "status": "running", "message": "Building literature matrix and final brief..."},
    )
    try:
        report = await asyncio.to_thread(
            run_writer, topic, depth, mode, research_notes, verification_notes, papers
        )
    except Exception as exc:
        report = f"# Research Brief: {topic}\n\n- Mode: {mode}\n- Error generating report: {exc}"

    yield _sse_event("agent_status", {"agent": "writer", "status": "done", "message": "Final brief ready."})
    yield _sse_event(
        "final_report",
        {
            "report": report,
            "csv": papers_to_csv(papers) if papers else "",
            "bibtex": papers_to_bibtex(papers) if papers else "",
            "paper_count": len(papers),
        },
    )