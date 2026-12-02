"""Short-lived public project summaries for lists and dashboard metrics."""

from ..extensions import db
from ..utils.serializers import utcnow


class ProjectSnapshot(db.Model):
    __tablename__ = 'project_snapshot'

    chain_id = db.Column(db.Integer, primary_key=True)
    core_address = db.Column(db.String(42), primary_key=True)
    read_block = db.Column(db.BigInteger, nullable=False)
    checked_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    projects = db.Column(db.JSON, nullable=False)
