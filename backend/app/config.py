import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent


class Config:
    """全局配置,可用 backend/.env 覆盖(见 .env.example)"""

    # SQLite path can be relative to backend/ or a complete sqlite:/// URL.
    _sqlite = os.getenv('SQLITE_PATH', 'instance/escrow.db')
    SQLALCHEMY_DATABASE_URI = (
        _sqlite
        if _sqlite.startswith('sqlite')
        else f"sqlite:///{(BASE_DIR / _sqlite).as_posix()}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    TARGET_CHAIN_ID = 11155111
    RPC_URL = os.getenv('RPC_URL')
    HISTORY_RPC_URL = os.getenv('HISTORY_RPC_URL', 'https://ethereum-sepolia-rpc.publicnode.com')
    REGISTRY_ADDRESS = os.getenv('REGISTRY_ADDRESS')
    CORE_ADDRESS = os.getenv('CORE_ADDRESS')
    MANAGER_ADDRESS = os.getenv('MANAGER_ADDRESS')
    _history_from = os.getenv('HISTORY_FROM_BLOCK') or os.getenv('DEPLOYMENT_BLOCK', '')
    HISTORY_FROM_BLOCK = int(_history_from) if _history_from.isdecimal() else None
    SECRET_KEY = os.getenv('AUTH_SECRET_KEY')
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    SESSION_COOKIE_SECURE = os.getenv('COOKIE_SECURE', '0') == '1'

    # 允许跨域的前端地址,逗号分隔
    CORS_ORIGINS = os.getenv(
        'CORS_ORIGINS', 'http://localhost:61060,http://127.0.0.1:61060'
    )
    AUTH_ORIGIN = os.getenv('AUTH_ORIGIN', CORS_ORIGINS.split(',')[0].strip())
