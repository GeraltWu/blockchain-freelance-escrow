"""Off-chain project fields, keyed by the project's chain and contract ID."""

from ..extensions import db


class ProjectMetadata(db.Model):
    __tablename__ = 'project_metadata'

    chain_id = db.Column(db.Integer, primary_key=True)
    core_address = db.Column(db.String(42), primary_key=True)
    project_id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(120))
    description = db.Column(db.Text)
