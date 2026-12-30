"""
api/metrics.py — /api/metrics KPI snapshot endpoint.
"""

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from ..database import get_db
from ..database.models import Event, Worker, EventType, EventStatus

router = APIRouter()

LOOKBACK_HOURS = 24


@router.get("/metrics")
def get_metrics(db: Session = Depends(get_db)):
    """
    Returns a KPI snapshot:
    {
        workers:         int,
        active_workers:  int,
        ppe_compliance:  float (0–100),
        active_alerts:   int,
        high_risk_zones: int,
        safety_score:    float (0–100),
        total_events_today: int,
        events_by_type:  dict,
        events_by_severity: dict,
    }
    """
    cutoff = datetime.now(timezone.utc) - timedelta(hours=LOOKBACK_HOURS)

    total_workers  = db.query(Worker).count()
    active_workers = db.query(Worker).filter(Worker.status == "ACTIVE").count()

    # Events in last 24h for daily KPI; open alerts reflect all unresolved DB events
    recent_events = (
        db.query(Event)
        .filter(Event.timestamp >= cutoff)
        .all()
    )
    open_events_all = (
        db.query(Event)
        .filter(Event.status == EventStatus.OPEN)
        .all()
    )

    total_events  = len(recent_events)
    active_alerts = len(open_events_all)

    # Breakdown & compliance based on recent 24h window if populated, else all stored events
    source_events = recent_events if recent_events else db.query(Event).all()
    ppe_event_types = {"NO_HELMET", "NO_VEST"}
    ppe_violations = sum(
        1 for e in source_events
        if (e.event_type.value if hasattr(e.event_type, "value") else e.event_type) in ppe_event_types
    )
    if source_events:
        ppe_compliance = max(0.0, min(100.0, (1.0 - (ppe_violations / len(source_events))) * 100.0))
    else:
        ppe_compliance = 100.0

    # Events by type & severity
    events_by_type: dict[str, int] = {}
    events_by_severity: dict[str, int] = {}
    for e in source_events:
        etype = e.event_type.value if hasattr(e.event_type, "value") else e.event_type
        esev  = e.severity.value   if hasattr(e.severity,   "value") else e.severity
        events_by_type[etype]     = events_by_type.get(etype, 0) + 1
        events_by_severity[esev] = events_by_severity.get(esev, 0) + 1

    # High-risk zones (count of zones with latest level HIGH/CRITICAL)
    from ..database.models import RiskScore, RiskLevel
    high_risk_zones = (
        db.query(func.count(func.distinct(RiskScore.zone_id)))
        .filter(RiskScore.level.in_([RiskLevel.HIGH, RiskLevel.CRITICAL]))
        .scalar() or 0
    )

    # Overall safety score derived from recent events if present, else unresolved alerts ratio
    if recent_events:
        safety_score = max(0.0, 100.0 - min(100.0, total_events * 2))
    else:
        safety_score = round(ppe_compliance, 1)

    return {
        "workers":              total_workers,
        "active_workers":       active_workers,
        "ppe_compliance":       round(ppe_compliance, 1),
        "active_alerts":        active_alerts,
        "high_risk_zones":      high_risk_zones,
        "safety_score":         round(safety_score, 1),
        "total_events_today":   total_events,
        "events_by_type":       events_by_type,
        "events_by_severity":   events_by_severity,
    }
