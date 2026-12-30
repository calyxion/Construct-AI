"""
api/pose.py — YOLO11-Pose Ergonomics Analysis Endpoint.

Phase 2 API: Accepts image upload or camera frame snapshot,
runs YOLO11-Pose 17-keypoint inference, returns ergonomic risk analysis.
"""

from __future__ import annotations
import io, base64
from typing import Optional
from fastapi import APIRouter, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import numpy as np

router = APIRouter()

# Lazy load pose model
_pose_model = None

def _get_pose_model():
    global _pose_model
    if _pose_model is None:
        import sys, os
        ai_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "ai"))
        if ai_dir not in sys.path:
            sys.path.insert(0, ai_dir)
        from pose import load_pose_model
        local_weight = os.path.join(ai_dir, "models", "yolo11n-pose.pt")
        _pose_model = load_pose_model(local_weight if os.path.exists(local_weight) else "yolo11n-pose.pt")
    return _pose_model


class PoseAnalysisRequest(BaseModel):
    image_base64: str           # base64-encoded JPEG/PNG
    camera_id: Optional[str] = "CAM-01"
    worker_id: Optional[str] = None
    zone_id:   Optional[str] = None


@router.post("/pose/analyse")
async def analyse_pose_from_image(request: PoseAnalysisRequest):
    """
    Run YOLO11-Pose analysis on a base64 image.
    Returns per-worker ergonomic risk analysis with 17-keypoint data.
    """
    import cv2, sys, os
    ai_dir = os.path.join(os.path.dirname(__file__), "..", "..", "ai")
    if ai_dir not in sys.path:
        sys.path.insert(0, os.path.abspath(ai_dir))
    from pose import run_pose_inference, aggregate_pose_stats

    try:
        img_bytes = base64.b64decode(request.image_base64)
        frame = _decode_image_bytes(img_bytes)
        if frame is None:
            raise HTTPException(status_code=400, detail="Unsupported or corrupted image file. Try a standard JPG or PNG.")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Image decode error: {e}")

    try:
        model = _get_pose_model()
        annotated_frame, pose_results = run_pose_inference(frame, model)
        stats = aggregate_pose_stats(pose_results)

        # Encode annotated frame
        _, buf = cv2.imencode(".jpg", annotated_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
        annotated_b64 = base64.b64encode(buf.tobytes()).decode("utf-8")

        # Determine overall posture risk
        risk_levels = {"SAFE": 0, "WARNING": 1, "HIGH": 2, "CRITICAL": 3}
        overall_risk = "SAFE"
        for pr in pose_results:
            if risk_levels.get(pr["analysis"]["posture_risk"], 0) > risk_levels.get(overall_risk, 0):
                overall_risk = pr["analysis"]["posture_risk"]

        return {
            "camera_id":        request.camera_id,
            "zone_id":          request.zone_id,
            "total_workers":    len(pose_results),
            "overall_risk":     overall_risk,
            "stats":            stats,
            "workers":          [
                {
                    "track_id":   p.get("track_id"),
                    "bbox":       p["bbox"],
                    "confidence": p["confidence"],
                    "analysis":   p["analysis"],
                }
                for p in pose_results
            ],
            "annotated_image_base64": annotated_b64,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Pose inference error: {str(e)}")


def _decode_image_bytes(contents: bytes):
    """Decode uploaded image bytes with OpenCV, falling back to Pillow for WebP/RGBA/CMYK/etc."""
    import cv2
    if not contents:
        return None
    arr = np.frombuffer(contents, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is not None:
        return frame
    try:
        from PIL import Image, ImageOps
        img = Image.open(io.BytesIO(contents))
        img = ImageOps.exif_transpose(img).convert("RGB")
        return cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)
    except Exception:
        return None


@router.post("/pose/analyse-upload")
async def analyse_pose_from_upload(file: UploadFile = File(...)):
    """
    Upload an image file directly for pose analysis.
    """
    import cv2, sys, os
    ai_dir = os.path.join(os.path.dirname(__file__), "..", "..", "ai")
    if ai_dir not in sys.path:
        sys.path.insert(0, os.path.abspath(ai_dir))
    from pose import run_pose_inference, aggregate_pose_stats

    contents = await file.read()
    frame = _decode_image_bytes(contents)
    if frame is None:
        raise HTTPException(
            status_code=400,
            detail="Unsupported or corrupted image file. Try a standard JPG or PNG.",
        )

    try:
        model = _get_pose_model()
        annotated_frame, pose_results = run_pose_inference(frame, model)
        stats = aggregate_pose_stats(pose_results)

        _, buf = cv2.imencode(".jpg", annotated_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
        annotated_b64 = base64.b64encode(buf.tobytes()).decode("utf-8")

        risk_levels = {"SAFE": 0, "WARNING": 1, "HIGH": 2, "CRITICAL": 3}
        overall_risk = "SAFE"
        for pr in pose_results:
            if risk_levels.get(pr["analysis"]["posture_risk"], 0) > risk_levels.get(overall_risk, 0):
                overall_risk = pr["analysis"]["posture_risk"]

        return {
            "filename":       file.filename,
            "total_workers":  len(pose_results),
            "overall_risk":   overall_risk,
            "stats":          stats,
            "workers":        pose_results,
            "annotated_image_base64": annotated_b64,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Pose inference error: {str(e)}")


@router.get("/pose/live/{camera_id}")
def analyse_pose_live_camera(camera_id: str = "CAM-01", include_image: bool = True):
    """Run YOLO11-Pose on the latest frame in the live camera stream buffer."""
    import cv2, sys, os
    from .stream import frame_buffer

    frame_bytes = frame_buffer.get(camera_id)
    if not frame_bytes or not frame_buffer.is_live(camera_id):
        return {
            "camera_id": camera_id,
            "live": False,
            "total_workers": 0,
            "overall_risk": "SAFE",
            "stats": {
                "total_workers": 0,
                "critical_posture_count": 0,
                "fall_detected_count": 0,
                "avg_lumbar_angle": 0.0,
                "overhead_workers": 0,
            },
            "workers": [],
            "annotated_image_base64": None,
        }

    frame = _decode_image_bytes(frame_bytes)
    if frame is None:
        raise HTTPException(status_code=500, detail="Could not decode live camera frame")

    ai_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "ai"))
    if ai_dir not in sys.path:
        sys.path.insert(0, ai_dir)
    from pose import run_pose_inference, aggregate_pose_stats

    try:
        model = _get_pose_model()
        annotated_frame, pose_results = run_pose_inference(frame, model)
        stats = aggregate_pose_stats(pose_results)
        risk_levels = {"SAFE": 0, "WARNING": 1, "HIGH": 2, "CRITICAL": 3}
        overall_risk = "SAFE"
        for pr in pose_results:
            if risk_levels.get(pr["analysis"]["posture_risk"], 0) > risk_levels.get(overall_risk, 0):
                overall_risk = pr["analysis"]["posture_risk"]

        annotated_b64 = None
        if include_image:
            _, buf = cv2.imencode(".jpg", annotated_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 70])
            annotated_b64 = base64.b64encode(buf.tobytes()).decode("utf-8")

        return {
            "camera_id": camera_id,
            "live": True,
            "total_workers": len(pose_results),
            "overall_risk": overall_risk,
            "stats": stats,
            "workers": [
                {
                    "track_id": p.get("track_id"),
                    "bbox": p["bbox"],
                    "confidence": p["confidence"],
                    "analysis": p["analysis"],
                }
                for p in pose_results
            ],
            "annotated_image_base64": annotated_b64,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Live pose inference error: {e}")


@router.get("/pose/model-info")
def get_pose_model_info():
    """Return info about the loaded YOLO11-Pose model and NVIDIA Body Pose NIM status."""
    import os
    return {
        "model": "YOLO11n-Pose",
        "keypoints": 17,
        "skeleton": "COCO 17-keypoint",
        "nvidia_body_pose": {
            "configured": bool(os.getenv("NVIDIA_API_KEY")),
            "protocol": "gRPC streaming (H.264 MP4 video + tracked bboxes)",
            "target": os.getenv("NVIDIA_BODY_POSE_TARGET", "grpc.nvcf.nvidia.com:443"),
            "function_id": os.getenv("NVIDIA_BODY_POSE_FUNCTION_ID", "254b3621-bb66-4b7b-9c89-621c352b4d91"),
            "note": "Single-image uploads use local YOLO11n-Pose; nvidia/body-pose NIM requires MP4 video + NVIDIA-Maxine/nim-clients protobuf stubs.",
        },
        "capabilities": [
            "Spine / lumbar angle measurement",
            "Fall vector biomechanics detection",
            "Arms overhead fatigue risk",
            "Knee angle squat analysis",
            "Worker count and track ID",
        ],
        "risk_levels": ["SAFE", "WARNING", "HIGH", "CRITICAL"],
        "thresholds": {
            "lumbar_strain_degrees": 45,
            "fall_lean_angle_degrees": 50,
            "deep_squat_degrees": 80,
        }
    }
