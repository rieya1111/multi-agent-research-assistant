from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from schemas.research import ResearchRequest
from services.pipeline import run_research_pipeline

app = FastAPI(title="Multi-Agent Research & Workflow Assistant")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok", "message": "Backend is running"}

@app.post("/api/research/stream")
async def stream_research(request: ResearchRequest):
    generator = run_research_pipeline(
        topic=request.topic,
        depth=request.depth,
        mode=request.mode,
        from_year=request.from_year,
        to_year=request.to_year,
    )
    return StreamingResponse(generator, media_type="text/event-stream")