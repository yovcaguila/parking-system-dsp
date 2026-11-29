# Digital signal processing and recognition
The DSP portion is spatial digital image processing rather than an FFT-based signal analysis pipeline.

1. YOLOv8n detects COCO classes 2, 3, 5 and 7 (car, motorcycle, bus, truck) at confidence >= 0.60.
2. Dedicated YOLO model selects a plate crop at confidence >= 0.30 and adds eight pixels of bounded padding.
3. Camera worker checks stability across five frames with a configured ten-pixel movement threshold.
4. Plate preprocessing upscales by 3 using bicubic interpolation and converts to grayscale. CLAHE (clip limit 3, 8x8 tiles), non-local means denoising (h=10), sharpening and Gaussian adaptive thresholding improve candidate readability.
5. Alternative variants include Otsu thresholding, inversion, grayscale and deskewing. The sharpening kernel is `[[0,-1,0],[-1,5,-1],[0,-1,0]]`.
6. EasyOCR reads English alphanumeric characters; the configured OCR threshold is 0.35. Text normalization and format checks accept two or three letters followed by three or four digits, optionally separated by a space. These are code-supported patterns, not an exhaustive legal plate specification.
7. Worker groups similar plate strings and requires three votes in a ten-result window. A 20-second cooldown reduces repeated notifications. Similarity tolerance can merge distinct plates, so evaluate false matches.
8. Annotated frames and detections are sent to the desktop; staff can correct the text before logging.

Evaluation: compare exact normalized plate matches against labeled footage, report detection precision/recall, OCR exact-match rate, character error rate, processing latency and false duplicate/missed events. No experimental results were supplied.
