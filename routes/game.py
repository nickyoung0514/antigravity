from fastapi import APIRouter, Depends
from models import GameRecord, User
from schemas import ScoreSubmit, LeaderboardEntry
from routes.auth import get_current_user
import uuid
from typing import List
from tortoise.functions import Max

router = APIRouter()

@router.post("/score", response_model=dict)
async def submit_score(score_data: ScoreSubmit, current_user: User = Depends(get_current_user)):
    # 记录游戏分数
    await GameRecord.create(
        id=uuid.uuid4(),
        user=current_user,
        score=score_data.score
    )
    
    # 增加游玩次数
    current_user.play_count += 1
    await current_user.save()
    
    return {"message": "Score submitted successfully"}

@router.get("/leaderboard", response_model=List[LeaderboardEntry])
async def get_leaderboard():
    # 获取全服最高分 Top 10
    # 由于 SQLite 对某些高级聚合函数支持有限，我们通过获取所有分数的降序排列即可
    # 每个用户只取最高分：我们先获取排序后的记录，然后在 Python 里去重取 Top 10
    
    records = await GameRecord.all().select_related("user").order_by("-score")
    
    leaderboard = []
    seen_users = set()
    rank = 1
    
    for record in records:
        if record.user_id not in seen_users:
            leaderboard.append({
                "rank": rank,
                "username": record.user.username,
                "score": record.score,
                "played_at": record.played_at
            })
            seen_users.add(record.user_id)
            rank += 1
            if rank > 10:
                break
                
    return leaderboard
