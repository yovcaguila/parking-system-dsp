import easyocr
import cv2
import numpy as np
import re
import config

reader = easyocr.Reader(
    ['en'],
    gpu=True,
    verbose=False
)

# Allowed characters on Philippine plates
ALLOWED_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" 

# Philippine plate formats:
# Standard:     ABC 1234  (3 letters + 4 numbers)
# New format:   ABC 123   (3 letters + 3 numbers)
# Motorcycle:   AB 1234   (2 letters + 4 numbers)
# Special/Govt: SG 1234, UP 1234, etc.

PLATE_PATTERNS = [
    r'^[A-Z]{3}\s?\d{4}$',   # ABC 1234 or ABC1234
    r'^[A-Z]{3}\s?\d{3}$',   # ABC 123  or ABC123
    r'^[A-Z]{2}\s?\d{4}$',   # AB 1234  or AB1234
    r'^[A-Z]{2}\s?\d{3}$',   # AB 123   or AB123
]

def preprocess_plate(plate_img):
    """Enhanced preprocessing — tries multiple techniques."""
    h, w = plate_img.shape[:2]

    # Upscale more aggressively
    scaled = cv2.resize(plate_img, (w * 3, h * 3), interpolation=cv2.INTER_CUBIC)

    # Convert to grayscale
    gray = cv2.cvtColor(scaled, cv2.COLOR_BGR2GRAY)

    # Increase contrast using CLAHE
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)

    # Denoise
    denoised = cv2.fastNlMeansDenoising(enhanced, h=10)

    # Sharpen
    kernel = np.array([[0, -1, 0],
                        [-1, 5, -1],
                        [0, -1, 0]])
    sharpened = cv2.filter2D(denoised, -1, kernel)

    # Adaptive threshold
    thresh = cv2.adaptiveThreshold(
        sharpened, 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY, 11, 2
    )

    return thresh

def preprocess_variants(plate_img):
    """
    Generate multiple preprocessed versions of the plate.
    EasyOCR will run on each and we pick the best result.
    """
    h, w = plate_img.shape[:2]
    scaled = cv2.resize(plate_img, (w * 3, h * 3), interpolation=cv2.INTER_CUBIC)
    gray   = cv2.cvtColor(scaled, cv2.COLOR_BGR2GRAY)

    # Variant 1 — CLAHE + sharpen + adaptive threshold
    clahe     = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced  = clahe.apply(gray)
    denoised  = cv2.fastNlMeansDenoising(enhanced, h=10)
    kernel    = np.array([[0,-1,0],[-1,5,-1],[0,-1,0]])
    sharpened = cv2.filter2D(denoised, -1, kernel)
    v1        = cv2.adaptiveThreshold(sharpened, 255,
                    cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2)

    # Variant 2 — Otsu threshold (works well on clean plates)
    _, v2 = cv2.threshold(gray, 0, 255,
                          cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    # Variant 3 — Inverted (for dark plates with light text)
    v3 = cv2.bitwise_not(v1)

    # Variant 4 — Original grayscale (sometimes simpler is better)
    v4 = gray

    # Variant 5 — deskewed version of variant 1
    v5 = deskew(v1)

    return [v1, v2, v3, v4, v5]

def deskew(image):
    """Correct slight rotation in the plate image."""
    coords = np.column_stack(np.where(image > 0))
    if len(coords) == 0:
        return image
    angle  = cv2.minAreaRect(coords)[-1]
    if angle < -45:
        angle = -(90 + angle)
    else:
        angle = -angle
    h, w   = image.shape[:2]
    center = (w // 2, h // 2)
    M      = cv2.getRotationMatrix2D(center, angle, 1.0)
    return cv2.warpAffine(image, M, (w, h),
                          flags=cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_REPLICATE)

def clean_plate_text(text):
    """Normalize plate text — uppercase, remove unwanted chars."""
    text = text.upper().strip()
    # Keep only valid plate characters
    text = re.sub(r'[^A-Z0-9 ]', '', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def fix_plate_sections(normalized):
    split = 0
    for i, ch in enumerate(normalized):
        if ch.isdigit():
            split = i
            break

    letters = normalized[:split]
    numbers = normalized[split:]

    # Fix letter section — digits that look like letters
    letters = letters.replace('0', 'O').replace('1', 'I')

    # Fix number section — letters that look like digits
    numbers = numbers.replace('O', '0').replace('I', '1') \
                     .replace('S', '5').replace('B', '8') \
                     .replace('Z', '2').replace('G', '6') \
                     .replace('A', '4').replace('D', '0') \
                     .replace('Q', '0').replace('U', '0')

    return letters + numbers

def is_valid_plate(text):
    """Check if text matches a known Philippine plate format."""
    normalized = re.sub(r'\s', '', text)
    normalized = fix_plate_sections(normalized)
    for pattern in PLATE_PATTERNS:
        if re.match(pattern, normalized):
            return True, normalized
    return False, None

def format_plate(normalized):
    """Add space in the correct position based on plate length."""
    if len(normalized) == 7:       # ABC1234
        return f"{normalized[:3]} {normalized[3:]}"
    elif len(normalized) == 6:     # ABC123 or AB1234
        if normalized[:3].isalpha():
            return f"{normalized[:3]} {normalized[3:]}"
        else:
            return f"{normalized[:2]} {normalized[2:]}"
    elif len(normalized) == 5:     # AB123
        return f"{normalized[:2]} {normalized[2:]}"
    return normalized

def read_plate(plate_img):
    """
    Returns { 'text': 'ABC 1234', 'confidence': 0.91 } or None
    Tries multiple preprocessing variants for best accuracy.
    """
    try:
        variants   = preprocess_variants(plate_img)
        candidates = []

        for variant in variants:
            results = reader.readtext(variant)
            for bbox, text, confidence in results:
                if confidence < config.OCR_CONFIDENCE:
                    continue
                cleaned        = clean_plate_text(text)
                valid, normalized = is_valid_plate(cleaned)
                if valid:
                    formatted = format_plate(normalized)
                    candidates.append({
                        "text":       formatted,
                        "confidence": confidence
                    })

        if not candidates:
            return None

        # Pick the result that appears most frequently
        # If tied, pick the one with highest confidence
        from collections import Counter
        freq  = Counter(c["text"] for c in candidates)
        best_text  = freq.most_common(1)[0][0]
        best_conf  = max(c["confidence"] for c in candidates
                         if c["text"] == best_text)

        print(f"[OCR] Valid plate: {best_text} ({best_conf:.0%}) "
              f"— seen {freq[best_text]}x across variants")
        return {"text": best_text, "confidence": best_conf}

    except Exception as e:
        print(f"[OCR] Error: {e}")
        return None

def plates_are_similar(a: str, b: str, max_diff: int = 2) -> bool:
    """
    Returns True if two plate strings differ by at most max_diff characters.
    Increased to 2 to handle cases like 8268 vs 8208.
    """
    a = re.sub(r'\s', '', a)
    b = re.sub(r'\s', '', b)

    if len(a) != len(b):
        return False

    diff = sum(1 for x, y in zip(a, b) if x != y)
    return diff <= max_diff