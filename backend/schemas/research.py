from typing import Literal
from pydantic import BaseModel, Field


class ResearchRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=300)
    depth: Literal["quick", "standard", "deep"] = "quick"
    mode: Literal["general", "literature"] = "literature"
    from_year: int | None = Field(default=2022, ge=1900, le=2026)
    to_year: int | None = Field(default=2026, ge=1900, le=2026)