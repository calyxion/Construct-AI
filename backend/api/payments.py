"""
api/payments.py — Closed-Loop Compliance & Fine Gateway (Razorpay/Cashfree Simulation)
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
import hashlib
from datetime import datetime

router = APIRouter()

PENDING_FINES = [
    {"id": "VIO-881", "worker_id": "W-027", "type": "Missing Hardhat", "amount": 50.00, "date": "2026-08-28"},
    {"id": "VIO-882", "worker_id": "W-112", "type": "Restricted Zone Entry", "amount": 150.00, "date": "2026-08-28"},
]


class FineUpdateRequest(BaseModel):
    amount: float = Field(gt=0, le=100000)


class PaymentRequest(BaseModel):
    worker_id: str
    violation_id: str
    amount: float = Field(gt=0, le=100000)
    manager_approval: bool

@router.post("/compliance/fine/pay")
def process_fine_payment(req: PaymentRequest):
    if not req.manager_approval:
        return {"status": "FAILED", "reason": "Requires Manager Approval"}
        
    transaction_id = f"PAY-{hashlib.md5(str(datetime.now()).encode()).hexdigest()[:10].upper()}"
    return {
        "status": "SUCCESS",
        "transaction_id": transaction_id,
        "amount_paid": req.amount,
        "receipt_url": f"https://mock-gateway.com/receipt/{transaction_id}",
        "message": f"Fine for {req.worker_id} successfully processed via Cashfree simulation."
    }

@router.get("/compliance/fines/pending")
def get_pending_fines():
    return PENDING_FINES


@router.patch("/compliance/fine/{fine_id}")
def update_fine_amount(fine_id: str, req: FineUpdateRequest):
    for f in PENDING_FINES:
        if f["id"] == fine_id:
            f["amount"] = round(float(req.amount), 2)
            return f
    raise HTTPException(status_code=404, detail="Fine not found")

class SmsRequest(BaseModel):
    worker_id: str
    violation_type: str
    amount: float = Field(gt=0, le=100000)

@router.post("/compliance/fine/sms")
def send_fine_sms(req: SmsRequest):
    # Simulate sending an SMS via Twilio/SNS API
    message = f"CONSTRUCTAI ALERT: {req.worker_id} violated safety protocol ({req.violation_type}). A fine of ${req.amount} has been logged to the contractor account."
    
    return {
        "status": "SENT",
        "recipient": "+1-555-0199",
        "message_body": message
    }
