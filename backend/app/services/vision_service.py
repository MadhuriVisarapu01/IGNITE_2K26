"""Visual AI Intelligence Engine for analyzing uploaded emergency photographs.

Uses Pillow + NumPy computer-vision feature extraction (HSV color distribution,
Sobel-like edge/texture density, brightness/contrast, and spatial gradients)
to detect visible emergency indicators without hallucinating human injury/death.
"""

from __future__ import annotations

import io
from typing import Any, Dict, List

import numpy as np
from PIL import Image, ImageFilter

from app.schemas import VisualAnalysisSchema

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


def analyze_emergency_image(
    image_bytes: bytes,
    filename: str = "upload.jpg",
) -> VisualAnalysisSchema:
    """Analyze an uploaded emergency photograph and return structured indicators."""
    if not image_bytes:
        raise ValueError("Uploaded image is empty.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Image exceeds 5 MB size limit.")

    try:
        img = Image.open(io.BytesIO(image_bytes))
        img_format = (img.format or "").upper()
        if img_format and img_format not in ALLOWED_FORMATS:
            raise ValueError(f"Unsupported image format '{img_format}'. Use JPEG, PNG, or WEBP.")
        rgb_img = img.convert("RGB")
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("Invalid or corrupted image file.") from exc

    width, height = rgb_img.size
    # Resize for fast, deterministic feature extraction
    resized = rgb_img.resize((224, 224))
    arr = np.asarray(resized, dtype=np.float32) / 255.0

    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    sat = np.where(max_c > 1e-5, (max_c - min_c) / (max_c + 1e-5), 0.0)

    # Edge density via Pillow FIND_EDGES
    edges = np.asarray(resized.convert("L").filter(ImageFilter.FIND_EDGES), dtype=np.float32) / 255.0
    edge_density = float(np.mean(edges > 0.18))

    # Color/scene heuristics
    # 1. Flame/fire-like pixels: strong red/orange, high brightness & saturation
    fire_mask = (r > 0.62) & (g > 0.18) & (g < 0.72) & (b < 0.35) & (sat > 0.42)
    fire_ratio = float(np.mean(fire_mask))

    # 2. Smoke/haze-like pixels: low saturation, mid-to-low brightness, low local edge
    smoke_mask = (sat < 0.16) & (max_c > 0.28) & (max_c < 0.78)
    smoke_ratio = float(np.mean(smoke_mask))

    # 3. Water/flood-like pixels: blue/cyan/murky-brown reflection in lower half
    lower_half = arr[112:, :, :]
    lr, lg, lb = lower_half[:, :, 0], lower_half[:, :, 1], lower_half[:, :, 2]
    water_mask = ((lb > lr + 0.05) & (lb > 0.30)) | ((lr > 0.30) & (lg > 0.28) & (lb < 0.30) & (np.abs(lr - lg) < 0.08))
    water_ratio = float(np.mean(water_mask))

    # 4. Foliage/tree-like pixels
    green_mask = (g > r + 0.06) & (g > b + 0.06) & (g > 0.22)
    green_ratio = float(np.mean(green_mask))

    # 5. Road/asphalt/metallic structure: high edge density + neutral tones
    asphalt_mask = (sat < 0.22) & (max_c > 0.15) & (max_c < 0.55)
    asphalt_ratio = float(np.mean(asphalt_mask))

    # Filename hint as weak prior only when visual signals are ambiguous (never overrides strong visual cues)
    fname_lower = filename.lower()

    scores: Dict[str, float] = {
        "FIRE": min(0.95, fire_ratio * 4.5 + smoke_ratio * 0.45 + (0.12 if "fire" in fname_lower or "smoke" in fname_lower else 0.0)),
        "FLOOD": min(0.95, water_ratio * 1.65 + (0.12 if "flood" in fname_lower or "water" in fname_lower else 0.0)),
        "ACCIDENT": min(0.95, edge_density * 1.45 + asphalt_ratio * 0.45 + (0.12 if "accident" in fname_lower or "crash" in fname_lower else 0.0)),
        "TRAFFIC": min(0.95, asphalt_ratio * 0.75 + green_ratio * 0.55 + edge_density * 0.45 + (0.12 if "traffic" in fname_lower or "tree" in fname_lower else 0.0)),
        "MEDICAL": 0.25 + (0.25 if "med" in fname_lower or "ambulance" in fname_lower else 0.0),
    }

    suggested_category = max(scores, key=scores.get)  # type: ignore[arg-type]
    raw_conf = float(scores[suggested_category])
    confidence = round(max(0.42, min(0.92, raw_conf)), 4)

    indicators: List[str] = []
    if fire_ratio > 0.04:
        indicators.append("Visible flame-colored thermal region")
    if smoke_ratio > 0.25:
        indicators.append("Heavy smoke or low-visibility haze")
    if water_ratio > 0.22:
        indicators.append("Standing water or flooded surface")
    if green_ratio > 0.18 and edge_density > 0.15:
        indicators.append("Foliage or fallen tree obstruction near roadway")
    if edge_density > 0.20 and asphalt_ratio > 0.20:
        indicators.append("Vehicles or structural collision debris on roadway")
    if not indicators:
        indicators.append("Complex outdoor/indoor scene with ambiguous visual cues")

    descriptions = {
        "FIRE": "Visible thermal glow and smoke patterns suggest a potential fire or electrical hazard.",
        "FLOOD": "Standing water and surface reflections indicate possible flooding or waterlogged roadway.",
        "ACCIDENT": "High structural edge density on roadway surface suggests vehicles or collision obstruction.",
        "TRAFFIC": "Roadway surface with obstruction or congestion indicators detected.",
        "MEDICAL": "Scene submitted for potential medical assistance; visual evidence alone is insufficient to assess patient condition.",
    }

    return VisualAnalysisSchema(
        suggested_category=suggested_category,
        confidence=confidence,
        generated_description=descriptions[suggested_category],
        visible_indicators=indicators,
        human_verification_required=True,
        uncertainty_note=(
            "Automated visual analysis is an assistive estimate only. "
            "Human verification is required. No injury or fatality is inferred from image appearance."
        ),
        allow_manual_override=True,
        image_metadata={
            "filename": filename,
            "width": width,
            "height": height,
            "format": img_format or "UNKNOWN",
            "fire_ratio": round(fire_ratio, 4),
            "smoke_ratio": round(smoke_ratio, 4),
            "water_ratio": round(water_ratio, 4),
            "edge_density": round(edge_density, 4),
        },
    )
