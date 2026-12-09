import hashlib
import hmac
import os
import re
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .database import get_db
from .models import User

SECRET = os.getenv('JWT_SECRET', 'shopintel-local-development-secret-change-before-production')
PRODUCTION = os.getenv('APP_ENV', 'development').lower() == 'production'
if PRODUCTION and (len(SECRET) < 32 or SECRET.startswith('shopintel-local')):
    raise RuntimeError('Production requires a unique JWT_SECRET of at least 32 characters.')
bearer = HTTPBearer(auto_error=False)
_attempts = defaultdict(deque)
EMAIL_RE = re.compile(r'^[A-Za-z0-9.!#$%&\x27*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$')
MOBILE_RE = re.compile(r'^[6-9]\d{9}$')
PIN_RE = re.compile(r'^[1-9]\d{5}$')
SKU_RE = re.compile(r'^[A-Z0-9][A-Z0-9_-]{2,39}$')
CUSTOMER_ID_RE = re.compile(r'^(?:CUS|ADM)-[A-Z0-9]{8,16}$')
ORDER_ID_RE = re.compile(r'^ORD-[A-Z0-9]{8,16}$')
TRANSACTION_ID_RE = re.compile(r'^TXN-[A-Z0-9]{8,16}$')

def hash_password(password):
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), salt.encode(), 310000).hex()
    return f'pbkdf2_sha256$310000${salt}${digest}'

def verify_password(password, encoded):
    try:
        _, iterations, salt, expected = encoded.split('$')
        actual = hashlib.pbkdf2_hmac('sha256', password.encode(), salt.encode(), int(iterations)).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError, AttributeError):
        return False

def validate_password(password):
    if not isinstance(password, str) or not 8 <= len(password) <= 128 or not re.search(r'[A-Za-z]', password) or not re.search(r'\d', password):
        raise HTTPException(422, 'Password must be 8–128 characters and include a letter and a number.')

def token_for(user):
    return jwt.encode({'sub': user.id, 'role': user.role, 'exp': datetime.now(timezone.utc)+timedelta(hours=8), 'iat': datetime.now(timezone.utc)}, SECRET, algorithm='HS256')

def get_user(credentials: HTTPAuthorizationCredentials = Depends(bearer), db: Session = Depends(get_db)):
    if not credentials:
        raise HTTPException(401, 'Please sign in to continue.')
    try:
        payload = jwt.decode(credentials.credentials, SECRET, algorithms=['HS256'])
        user = db.get(User, payload['sub'])
    except (jwt.PyJWTError, KeyError):
        raise HTTPException(401, 'Your session has expired. Please sign in again.')
    if not user or user.status != 'active':
        raise HTTPException(401, 'This account is unavailable.')
    return user

def get_admin(user: User = Depends(get_user)):
    if user.role != 'admin':
        raise HTTPException(403, 'Administrator access is required.')
    return user

def get_customer(user: User = Depends(get_user)):
    if user.role != 'customer':
        raise HTTPException(403, 'Use a customer account for shopping.')
    return user

def limit_login(request: Request):
    key = request.client.host if request.client else 'local'
    now = time.monotonic()
    history = _attempts[key]
    while history and history[0] < now-60:
        history.popleft()
    if len(history) >= 20:
        raise HTTPException(429, 'Too many sign-in attempts. Wait one minute.')
    history.append(now)
