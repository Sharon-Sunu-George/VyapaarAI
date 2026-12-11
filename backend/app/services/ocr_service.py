from io import BytesIO


def extract_text_from_image(file_bytes: bytes) -> str:
    if not file_bytes:
        raise ValueError("The uploaded image is empty.")

    try:
        import numpy as np
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError(
            "Image OCR is not configured. Install Pillow and numpy, plus either "
            "PaddleOCR or EasyOCR, to enable image extraction."
        ) from exc

    try:
        image = np.asarray(Image.open(BytesIO(file_bytes)).convert("RGB"))
    except (OSError, ValueError) as exc:
        raise ValueError("The uploaded file is not a valid image.") from exc

    try:
        from paddleocr import PaddleOCR
    except ImportError:
        try:
            import easyocr
        except ImportError as exc:
            raise RuntimeError(
                "Image OCR is not configured. Install PaddleOCR or EasyOCR to "
                "enable image extraction."
            ) from exc

        reader = easyocr.Reader(["en"])
        return "\n".join(reader.readtext(image, detail=0))

    reader = PaddleOCR(use_angle_cls=True, lang="en")
    results = reader.ocr(image, cls=True)
    lines = []
    for page in results or []:
        for line in page or []:
            if len(line) > 1 and isinstance(line[1], (list, tuple)):
                lines.append(str(line[1][0]))
    return "\n".join(lines)
