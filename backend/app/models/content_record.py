from ..extensions import db
from ..utils.serializers import utcnow


class ContentRecord(db.Model):
    """Private original text proven by a confirmed on-chain event."""

    __tablename__ = 'content_records'
    __table_args__ = (
        db.UniqueConstraint('chain_id', 'tx_hash', 'log_index', name='uq_content_event'),
        db.Index('ix_content_project', 'chain_id', 'core_address', 'project_id'),
    )

    id = db.Column(db.Integer, primary_key=True)
    chain_id = db.Column(db.Integer, nullable=False)
    core_address = db.Column(db.String(42), nullable=False)
    project_id = db.Column(db.Integer, nullable=False)
    milestone_index = db.Column(db.Integer, nullable=False)
    case_id = db.Column(db.Integer)
    kind = db.Column(db.String(20), nullable=False)
    author_address = db.Column(db.String(42), nullable=False)
    body = db.Column(db.Text, nullable=False)
    content_hash = db.Column(db.String(66), nullable=False)
    tx_hash = db.Column(db.String(66), nullable=False)
    block_number = db.Column(db.BigInteger, nullable=False)
    log_index = db.Column(db.Integer, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
