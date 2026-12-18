import csv
import io
import re
import httpx


OPENALEX_WORKS_URL = "https://api.openalex.org/works"


def _normalize_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (title or "").lower()).strip()


def _reconstruct_abstract(inverted_index: dict | None) -> str:
    if not inverted_index:
        return ""
    max_pos = max(pos for positions in inverted_index.values() for pos in positions)
    words = [""] * (max_pos + 1)
    for word, positions in inverted_index.items():
        for pos in positions:
            words[pos] = word
    return " ".join(words).strip()


def search_openalex_papers(
    topic: str,
    from_year: int | None = 2022,
    to_year: int | None = 2026,
    max_results: int = 25,
) -> list[dict]:
    """Fetch scholarly works from OpenAlex with explicit year filtering, dedupe, and sorting."""
    filters = []
    if from_year and to_year:
        filters.append(f"publication_year:{from_year}-{to_year}")
    elif from_year:
        filters.append(f"publication_year:>={from_year}")
    elif to_year:
        filters.append(f"publication_year:<={to_year}")

    params = {
        "search": topic,
        "per-page": min(max(max_results, 1), 50),
        "sort": "publication_year:desc,cited_by_count:desc",
    }
    if filters:
        params["filter"] = ",".join(filters)

    with httpx.Client(timeout=20.0, headers={"User-Agent": "MultiAgentResearchAssistant/1.0"}) as client:
        response = client.get(OPENALEX_WORKS_URL, params=params)
        response.raise_for_status()
        raw_results = response.json().get("results", [])

    seen_dois: set[str] = set()
    seen_titles: set[str] = set()
    papers: list[dict] = []

    for work in raw_results:
        title = (work.get("title") or "").strip()
        if not title:
            continue

        doi = (work.get("doi") or "").replace("https://doi.org/", "").strip().lower()
        norm_title = _normalize_title(title)

        if doi and doi in seen_dois:
            continue
        if norm_title in seen_titles:
            continue

        if doi:
            seen_dois.add(doi)
        seen_titles.add(norm_title)

        authors = [
            a.get("author", {}).get("display_name", "")
            for a in (work.get("authorships") or [])[:5]
            if a.get("author", {}).get("display_name")
        ]
        primary_location = work.get("primary_location") or {}
        source = primary_location.get("source") or {}
        venue = source.get("display_name") or "Unknown Venue"
        landing_url = (
            primary_location.get("landing_page_url")
            or (f"https://doi.org/{doi}" if doi else work.get("id", ""))
        )

        papers.append(
            {
                "year": work.get("publication_year") or 0,
                "title": title,
                "authors": ", ".join(authors) or "Unknown",
                "venue": venue,
                "citations": work.get("cited_by_count") or 0,
                "doi": doi,
                "url": landing_url,
                "abstract": _reconstruct_abstract(work.get("abstract_inverted_index"))[:450],
            }
        )

    papers.sort(key=lambda p: (p["year"], p["citations"]), reverse=True)
    return papers


def papers_to_markdown_table(papers: list[dict]) -> str:
    if not papers:
        return "_No matching scholarly papers returned for this query and year range._"

    lines = [
        "| Year | Title | Authors | Venue | Citations | Link / DOI |",
        "|---:|---|---|---|---:|---|",
    ]
    for p in papers:
        safe_title = p["title"].replace("|", "\\|")
        safe_authors = p["authors"].replace("|", "\\|")
        safe_venue = p["venue"].replace("|", "\\|")
        link_label = p["doi"] if p["doi"] else "Open Link"
        link_md = f"[{link_label}]({p['url']})" if p["url"] else "N/A"
        lines.append(
            f"| {p['year']} | {safe_title} | {safe_authors} | {safe_venue} | {p['citations']} | {link_md} |"
        )
    return "\n".join(lines)


def papers_to_csv(papers: list[dict]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(
        buffer,
        fieldnames=["year", "title", "authors", "venue", "citations", "doi", "url"],
    )
    writer.writeheader()
    for p in papers:
        writer.writerow({k: p.get(k, "") for k in writer.fieldnames})
    return buffer.getvalue()


def papers_to_bibtex(papers: list[dict]) -> str:
    entries = []
    for idx, p in enumerate(papers, start=1):
        first_author = (p["authors"].split(",")[0] or "unknown").split()[-1].lower()
        first_author = re.sub(r"[^a-z0-9]", "", first_author) or "paper"
        cite_key = f"{first_author}{p['year']}_{idx}"
        doi_line = f"  doi = {{{p['doi']}}},\n" if p["doi"] else ""
        url_line = f"  url = {{{p['url']}}},\n" if p["url"] else ""
        entries.append(
            f"@article{{{cite_key},\n"
            f"  title = {{{p['title']}}},\n"
            f"  author = {{{p['authors']}}},\n"
            f"  journal = {{{p['venue']}}},\n"
            f"  year = {{{p['year']}}},\n"
            f"{doi_line}"
            f"{url_line}"
            f"}}"
        )
    return "\n\n".join(entries)