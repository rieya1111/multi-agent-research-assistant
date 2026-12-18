import os
import time
from dotenv import load_dotenv
from google import genai
from duckduckgo_search import DDGS

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=api_key) if api_key else None

DEFAULT_MODEL = "gemini-3.5-flash-lite"


def web_search(query: str, max_results: int = 5) -> list[dict]:
    """Run a free DuckDuckGo text search and return title, url, and snippet."""
    with DDGS() as ddgs:
        results = list(ddgs.text(query, max_results=max_results))
    return [
        {
            "title": r.get("title", ""),
            "url": r.get("href", ""),
            "snippet": r.get("body", ""),
        }
        for r in results
    ]


def generate_text(prompt: str, model: str = DEFAULT_MODEL, retries: int = 2) -> str:
    """Send a prompt to Gemini with simple retry on transient 503 spikes."""
    if client is None:
        raise RuntimeError("GEMINI_API_KEY is missing in backend/.env")

    for attempt in range(retries + 1):
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
            )
            return response.text or ""
        except Exception as exc:
            if "503" in str(exc) and attempt < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise