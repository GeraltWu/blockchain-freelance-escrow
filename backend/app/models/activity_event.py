"""A local, replayable copy of a verified contract event."""

from ..extensions import db


class ActivityEvent(db.Model):
    __tablename__ = 'activity_events'
    __table_args__ = (
        db.UniqueConstraint('chain_id', 'core_address', 'tx_hash', 'log_index', name='uq_activity_log'),
        db.Index('ix_activity_project', 'chain_id', 'core_address', 'project_id', 'id'),
    )

    id = db.Column(db.Integer, primary_key=True)
    chain_id = db.Column(db.Integer, nullable=False)
    core_address = db.Column(db.String(42), nullable=False)
    project_id = db.Column(db.Integer, nullable=False)
    block_number = db.Column(db.BigInteger, nullable=False)
    tx_hash = db.Column(db.String(66), nullable=False)
    log_index = db.Column(db.Integer, nullable=False)
    payload = db.Column(db.JSON, nullable=False)
