from pathlib import Path

from flask import Flask
from flask_cors import CORS

from .config import Config
from .extensions import db


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    # SQLite 文件所在目录要先建好,否则 create_all 建不了库文件
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    CORS(app, origins=[o.strip() for o in app.config['CORS_ORIGINS'].split(',')])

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
