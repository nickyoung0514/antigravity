from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from uuid import UUID

class UserCreate(BaseModel):
    username: Optional[str] = None
    password: Optional[str] = None
    is_guest: bool = False

class UserLogin(BaseModel):
    username: str
    password: Optional[str] = None

class Token(BaseModel):
    access_token: str
    token_type: str

class UserResponse(BaseModel):
    id: UUID
    username: str
    is_guest: bool
    play_count: int
    last_login: datetime
    max_score: int = 0

    class Config:
        from_attributes = True

class ScoreSubmit(BaseModel):
    score: int = Field(..., ge=0)

class LeaderboardEntry(BaseModel):
    rank: int
    username: str
    score: int
    played_at: datetime
