import logging
import time
from pathlib import Path
from urllib.parse import urlsplit

from flask import Flask, g, request
from flask_cors import CORS

from .config import Config
from .extensions import db


def create_app(config_class=Config):
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s: %(message)s')
    app = Flask(__name__)
    app.config.from_object(config_class)
    if not app.testing:
        app.logger.setLevel(logging.INFO)
        for key in ('RPC_URL', 'HISTORY_RPC_URL'):
            try:
                host = urlsplit(app.config.get(key) or '').hostname or '(not configured)'
            except ValueError:
                host = '(invalid URL)'
            app.logger.info('RPC configuration: %s host=%s', key, host)

    # SQLite 文件所在目录要先建好,否则 create_all 建不了库文件
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    CORS(app, origins=[o.strip() for o in app.config['CORS_ORIGINS'].split(',')])

    @app.before_request
    def start_request_timer():
        g.request_started = time.monotonic()

    @app.after_request
    def record_request_time(response):
        elapsed = time.monotonic() - g.request_started
        response.headers.add('Server-Timing', f'app;dur={elapsed * 1000:.1f}')
        if elapsed >= 2:
            app.logger.info('Slow API request: method=%s path=%s status=%s elapsed=%.2fs',
                            request.method, request.path, response.status_code, elapsed)
        return response

    from .routes.projects import bp as projects_bp
    from .auth import bp as auth_bp
    from .routes.content import bp as content_bp
    from .routes.activity import bp as activity_bp
    app.register_blueprint(projects_bp, url_prefix='/api')
    app.register_blueprint(auth_bp, url_prefix='/api')
    app.register_blueprint(content_bp, url_prefix='/api')
    app.register_blueprint(activity_bp, url_prefix='/api')

    with app.app_context():
        db.create_all()
        from .schema import migrate_offchain_records
        migrate_offchain_records()

    return app
