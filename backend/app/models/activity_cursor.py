"""Last block covered by the on-demand activity catch-up."""

from ..extensions import db
from ..utils.serializers import utcnow


class ActivityCursor(db.Model):
    __tablename__ = 'activity_cursor'

    chain_id = db.Column(db.Integer, primary_key=True)
    core_address = db.Column(db.String(42), primary_key=True)
    block_number = db.Column(db.BigInteger, nullable=False)
    checked_at = db.Column(db.DateTime, nullable=False, default=utcnow)
