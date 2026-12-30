"""
api/zones.py — /api/zones endpoints with real SQLite CRUD.
"""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..database.models import Zone, ZoneType, Event
from ..services.risk_scoring import calculate_zone_risk, get_latest_zone_risk, calculate_all_zones_risk
from ..websocket.events import manager

router = APIRouter()


class ZoneCreate(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=100)
    zone_type: str = "NORMAL"  # NORMAL | RESTRICTED | MACHINERY
    polygon: list = Field(default_factory=list)
    camera_id: Optional[str] = None


class ZoneUpdate(BaseModel):
    name: Optional[str] = None
    zone_type: Optional[str] = None
    polygon: Optional[list] = None
    camera_id: Optional[str] = None


def _parse_zone_type(val: str) -> ZoneType:
    upper = (val or "NORMAL").upper()
    if upper in ("PERMITTED", "NORMAL", "SAFE"):
        return ZoneType.NORMAL
    if upper in ("MACHINERY", "HAZARDOUS", "HIGH"):
        return ZoneType.MACHINERY
    return ZoneType.RESTRICTED


def _serialize_zone(db: Session, zone: Zone) -> dict:
    risk = get_latest_zone_risk(db, zone.id)
    ztype = zone.zone_type.value if hasattr(zone.zone_type, "value") else str(zone.zone_type)
    event_count = db.query(Event).filter(Event.zone_id == zone.id).count()
    recent = (
        db.query(Event)
        .filter(Event.zone_id == zone.id)
        .order_by(Event.timestamp.desc())
        .limit(5)
        .all()
    )
    history = [
        {
            "time": e.timestamp.strftime("%H:%M") if e.timestamp else "",
            "event": f"{(e.event_type.value if hasattr(e.event_type, 'value') else e.event_type).replace('_', ' ').title()} ({e.worker_id or 'Unknown'})",
            "severity": e.severity.value if hasattr(e.severity, "value") else str(e.severity),
        }
        for e in recent
    ]
    return {
        "id": zone.id,
        "name": zone.name,
        "zone_type": ztype,
        "type": ztype,
        "is_restricted": ztype in ("RESTRICTED", "MACHINERY"),
        "polygon": zone.polygon or [],
        "camera_id": zone.camera_id,
        "event_count": event_count,
        "history": history,
        "risk": risk,
        "risk_score": round(risk["score"]) if risk and risk.get("score") is not None else 0,
        "risk_level": risk["level"] if risk and risk.get("level") else "SAFE",
    }


@router.get("/zones")
def list_zones(db: Session = Depends(get_db)):
    zones = db.query(Zone).order_by(Zone.id).all()
    return [_serialize_zone(db, z) for z in zones]


@router.get("/zones/{zone_id}")
def get_zone(zone_id: str, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return _serialize_zone(db, zone)


@router.post("/zones", status_code=201)
async def create_zone(payload: ZoneCreate, db: Session = Depends(get_db)):
    existing_ids = {z.id for z in db.query(Zone.id).all()}
    zid = (payload.id or "").strip().upper()
    if not zid:
        idx = 65
        while f"ZONE-{chr(idx)}" in existing_ids and idx <= 90:
            idx += 1
        zid = f"ZONE-{chr(idx)}" if idx <= 90 else f"ZONE-{len(existing_ids) + 1}"
    if zid in existing_ids:
        raise HTTPException(status_code=409, detail=f"Zone {zid} already exists")

    zone = Zone(
        id=zid,
        name=payload.name.strip(),
        zone_type=_parse_zone_type(payload.zone_type),
        polygon=payload.polygon or [[0, 0], [100, 0], [100, 100], [0, 100]],
        camera_id=payload.camera_id,
    )
    db.add(zone)
    db.commit()
    db.refresh(zone)
    data = _serialize_zone(db, zone)
    await manager.broadcast({"type": "DB_SYNC", "table": "zones"})
    return data


@router.patch("/zones/{zone_id}")
async def update_zone(zone_id: str, payload: ZoneUpdate, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    if payload.name is not None and payload.name.strip():
        zone.name = payload.name.strip()
    if payload.zone_type is not None:
        zone.zone_type = _parse_zone_type(payload.zone_type)
    if payload.polygon is not None:
        zone.polygon = payload.polygon
    if payload.camera_id is not None:
        zone.camera_id = payload.camera_id
    db.commit()
    db.refresh(zone)
    data = _serialize_zone(db, zone)
    await manager.broadcast({"type": "DB_SYNC", "table": "zones"})
    return data


@router.delete("/zones/{zone_id}")
async def delete_zone(zone_id: str, db: Session = Depends(get_db)):
    from ..database.models import RiskScore
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    # Detach historical events and remove zone risk rows to avoid orphans
    db.query(Event).filter(Event.zone_id == zone_id).update({Event.zone_id: None}, synchronize_session=False)
    db.query(RiskScore).filter(RiskScore.zone_id == zone_id).delete(synchronize_session=False)
    db.delete(zone)
    db.commit()
    await manager.broadcast({"type": "DB_SYNC", "table": "zones"})
    return {"deleted": True, "id": zone_id}


@router.get("/zones/{zone_id}/risk")
def get_zone_risk(zone_id: str, recalculate: bool = False, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    if recalculate:
        return calculate_zone_risk(db, zone_id)
    risk = get_latest_zone_risk(db, zone_id)
    if not risk:
        return calculate_zone_risk(db, zone_id)
    return risk


@router.post("/zones/recalculate")
def recalculate_all(db: Session = Depends(get_db)):
    return calculate_all_zones_risk(db)
