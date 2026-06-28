from fastapi import APIRouter, HTTPException, Depends, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from schemas import UserCreate, UserResponse, Token
from models import User, GameRecord
from utils import get_password_hash, verify_password, create_access_token, ACCESS_TOKEN_EXPIRE_MINUTES
from datetime import timedelta, datetime
import uuid
import random

router = APIRouter()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

async def get_current_user(token: str = Depends(oauth2_scheme)):
    from utils import SECRET_KEY, ALGORITHM
    import jwt
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Could not validate credentials")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Could not validate credentials")
    
    user = await User.get_or_none(id=user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.post("/register", response_model=UserResponse)
async def register(user_data: UserCreate):
    if user_data.is_guest:
        # 生成游客账号
        username = f"Guest_{random.randint(10000, 99999)}"
        # 确保不重复
        while await User.filter(username=username).exists():
            username = f"Guest_{random.randint(10000, 99999)}"
        
        user = await User.create(
            id=uuid.uuid4(),
            username=username,
            password_hash=None,
            is_guest=True
        )
        user_resp = UserResponse.model_validate(user)
        user_resp.max_score = 0
        return user_resp
    else:
        # 普通注册
        if not user_data.username or not user_data.password:
            raise HTTPException(status_code=400, detail="Username and password required for registration")
        if await User.filter(username=user_data.username).exists():
            raise HTTPException(status_code=400, detail="Username already registered")
        
        hashed_password = get_password_hash(user_data.password)
        user = await User.create(
            id=uuid.uuid4(),
            username=user_data.username,
            password_hash=hashed_password,
            is_guest=False
        )
        user_resp = UserResponse.model_validate(user)
        user_resp.max_score = 0
        return user_resp

@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    user = await User.get_or_none(username=form_data.username)
    if not user:
        raise HTTPException(status_code=400, detail="Incorrect username or password")
    
    if not user.is_guest:
        if not verify_password(form_data.password, user.password_hash):
            raise HTTPException(status_code=400, detail="Incorrect username or password")
    
    user.last_login = datetime.utcnow()
    await user.save()

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": str(user.id)}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

@router.post("/guest_login", response_model=Token)
async def guest_login():
    """ 快捷游客登录接口 """
    username = f"Guest_{random.randint(10000, 99999)}"
    while await User.filter(username=username).exists():
        username = f"Guest_{random.randint(10000, 99999)}"
        
    user = await User.create(
        id=uuid.uuid4(),
        username=username,
        password_hash=None,
        is_guest=True
    )
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": str(user.id)}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

@router.get("/me", response_model=UserResponse)
async def read_users_me(current_user: User = Depends(get_current_user)):
    record = await GameRecord.filter(user=current_user).order_by('-score').first()
    max_score = record.score if record else 0
    
    user_resp = UserResponse.model_validate(current_user)
    user_resp.max_score = max_score
    return user_resp
