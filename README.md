# Multi-Agent Research & Literature Matrix Assistant

A full-stack multi-agent AI research workspace built with **FastAPI**, **Next.js (TypeScript/Tailwind)**, **Gemini API**, **OpenAlex**, and **DuckDuckGo**. It streams real-time agent updates over Server-Sent Events (SSE), performs year-filtered academic literature reviews, and exports structured research outputs.

## Key Features
- **Multi-Agent Orchestration**: Modular backend pipeline with dedicated **Researcher**, **Fact-Checker**, and **Report Writer** agents.
- **Live SSE Streaming**: Real-time progress logs streamed from FastAPI to the Next.js UI.
- **Academic Literature Mode (OpenAlex)**: Explicit `From Year` / `To Year` filtering, DOI/title deduplication, and citation-sorted Markdown literature matrices.
- **General Web Mode (DuckDuckGo)**: Quick web-grounded research briefs on any topic.
- **Exports & Persistence**: Copy Markdown, export `.md`, `.csv`, and `.bib` (BibTeX), plus `localStorage`-backed **Run History**.
- **Error Resilience**: Automatic retry with backoff for transient `503` spikes and graceful fallbacks so streams finish cleanly.

## Tech Stack
- **Backend**: Python, FastAPI, Uvicorn, Pydantic, `google-genai`, `httpx`, `duckduckgo-search`
- **Frontend**: Next.js, React, TypeScript, Tailwind CSS, `react-markdown`, `remark-gfm`, `lucide-react`

## Project Structure
- `backend/agents/` — `researcher.py`, `verifier.py`, `writer.py`
- `backend/schemas/` — `research.py`
- `backend/services/` — `llm.py`, `scholar.py`, `pipeline.py`
- `backend/main.py`, `backend/requirements.txt`
- `frontend/app/page.tsx`

## Local Setup

### 1. Backend
1. `cd backend`
2. `python -m venv .venv`
3. `.\.venv\Scripts\Activate.ps1`
4. `pip install -r requirements.txt`
5. Create `backend/.env` with `GEMINI_API_KEY=your_api_key_here`
6. `uvicorn main:app --reload --host 127.0.0.1 --port 8000`

### 2. Frontend
1. `cd frontend`
2. `npm install`
3. `npm run dev`
4. Open `http://localhost:3000`
