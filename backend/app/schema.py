"""One-time SQLite migration for deployment-scoped off-chain records."""

from flask import current_app
from sqlalchemy import inspect, text

from .extensions import db


def migrate_offchain_records():
    core_address = current_app.config.get('CORE_ADDRESS')
    if not core_address:
        return
    core_address = core_address.lower()
    tables = inspect(db.engine).get_table_names()
    with db.engine.begin() as connection:
        if 'project_metadata' in tables:
            columns = {column['name'] for column in inspect(connection).get_columns('project_metadata')}
            if 'core_address' not in columns:
                connection.execute(text(
                    'CREATE TABLE project_metadata_next ('
                    'chain_id INTEGER NOT NULL, core_address VARCHAR(42) NOT NULL, '
                    'project_id INTEGER NOT NULL, title VARCHAR(120), description TEXT, '
                    'PRIMARY KEY (chain_id, core_address, project_id))'
                ))
                connection.execute(text(
                    'INSERT INTO project_metadata_next '
                    '(chain_id, core_address, project_id, title, description) '
                    'SELECT chain_id, :core_address, project_id, title, description '
                    'FROM project_metadata'
                ), {'core_address': core_address})
                connection.execute(text('DROP TABLE project_metadata'))
                connection.execute(text('ALTER TABLE project_metadata_next RENAME TO project_metadata'))

        if 'content_records' in tables:
            columns = {column['name'] for column in inspect(connection).get_columns('content_records')}
            if 'core_address' not in columns:
                connection.execute(text('ALTER TABLE content_records ADD COLUMN core_address VARCHAR(42)'))
                connection.execute(text(
                    'UPDATE content_records SET core_address = :core_address WHERE core_address IS NULL'
                ), {'core_address': core_address})
                connection.execute(text(
                    'CREATE INDEX IF NOT EXISTS ix_content_deployment_project '
                    'ON content_records (chain_id, core_address, project_id)'
                ))

        if 'projects' in tables:
            connection.execute(text(
                'INSERT OR IGNORE INTO project_metadata '
                '(chain_id, core_address, project_id, title, description) '
                'SELECT chain_id, :core_address, project_id, title, description FROM projects '
                'WHERE title IS NOT NULL OR description IS NOT NULL'
            ), {'core_address': core_address})
            connection.execute(text('ALTER TABLE projects RENAME TO legacy_projects'))
