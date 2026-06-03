import cv2
import asyncio
import time
import os
from datetime import datetime
import numpy as np
import frame_server
import concurrent.futures

import config
import vehicle_detector
import plate_detector
import ocr_reader
import api_client
from frame_server import push_frame
from ocr_reader import plates_are_similar

ocr_executor = concurrent.futures.ThreadPoolExecutor(max_workers=2)

def draw_boxes(frame, vehicles, plate_info=None, ocr_result=None, confirmed=False):
    """Draw bounding boxes and labels on the frame."""
    annotated = frame.copy()

    for v in vehicles:
        x1, y1, x2, y2 = v["box"]
        label = f"{v['type'].upper()} {v['confidence']:.0%}"

        # Green box for vehicle
        color = (0, 255, 0)
        cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)
        cv2.putText(annotated, label, (x1, y1 - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)

    if plate_info:
        px1, py1, px2, py2 = plate_info["abs_box"]
        # Yellow box for plate region
        cv2.rectangle(annotated, (px1, py1), (px2, py2), (0, 255, 255), 2)

    if ocr_result:
        px1, py1 = plate_info["abs_box"][0], plate_info["abs_box"][1]
        plate_label = f"{ocr_result['text']} ({ocr_result['confidence']:.0%})"
        # White text above plate box
        cv2.putText(annotated, plate_label, (px1, py1 - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)

    if confirmed:
        h, w    = annotated.shape[:2]
        overlay = annotated.copy()
        cv2.rectangle(overlay, (0, 0), (w - 1, h - 1), (0, 255, 0), 12)
        cv2.addWeighted(overlay, 0.5, annotated, 0.5, 0, annotated)
        cv2.putText(annotated, "PLATE CONFIRMED", (w // 2 - 140, h - 20),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)

    return annotated

def save_snapshot(frame, plate_text, camera_id):
    """Save a snapshot image and return the file path."""
    os.makedirs(config.SNAPSHOT_DIR, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename  = f"{camera_id}_{plate_text}_{timestamp}.jpg"
    filepath  = os.path.join(config.SNAPSHOT_DIR, filename)
    cv2.imwrite(filepath, frame)
    return filepath

async def run_camera(camera_source, camera_id: str, loop: asyncio.AbstractEventLoop):
    """Main camera processing loop."""
    print(f"[Camera:{camera_id}] Worker started, waiting for start signal...")

    cap              = None
    frame_count      = 0
    stable_tracker   = {}
    cooldown_tracker = {}
    vote_tracker     = {}
    pending_confirm   = {}  # plate → timestamp sent for confirmation
    VOTE_WINDOW      = 10
    VOTE_THRESHOLD   = 3
    confirmed_until  = 0

    # Cache last detection results so skipped frames still show boxes
    last_vehicles  = []
    last_plate_info = None
    last_ocr_result = None
    pending_ocr     = {}   # key → future
    pending_detection = None   # future for vehicle detection

    while True:
        if not frame_server.camera_running.get(camera_id, False):
            if cap is not None:
                cap.release()
                cap = None
                print(f"[Camera:{camera_id}] Hardware released")
            await asyncio.sleep(0.5)
            continue

        if cap is None:
            print(f"[Camera:{camera_id}] Opening hardware source: {camera_source}")
            cap = cv2.VideoCapture(camera_source)
            if not cap.isOpened():
                print(f"[Camera:{camera_id}] ERROR — could not open camera source")
                cap = None
                await asyncio.sleep(2.0)
                continue
            cap.set(cv2.CAP_PROP_FRAME_WIDTH,  1280)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
            cap.set(cv2.CAP_PROP_FPS, 30)
            print(f"[Camera:{camera_id}] Started ✓")

        frame_count += 1

        ret, frame = cap.read()
        if not ret:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ret, frame = cap.read()
            if not ret:
                await asyncio.sleep(0.1)
                continue

        now       = time.time()
        confirmed = now < confirmed_until

        # Only run detection every 3rd frame
        if frame_count % 2 != 0:
            # Reuse last detection results on skipped frames
            annotated = draw_boxes(frame, last_vehicles, last_plate_info,
                                   last_ocr_result, confirmed=confirmed)
            cv2.putText(annotated, f"[{camera_id.upper()} CAM]", (10, 30),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 0), 2)
            await push_frame(camera_id, annotated)
            await asyncio.sleep(0)
            continue

        # Detection frame — run YOLO in background thread
        if pending_detection is not None:
            if pending_detection.done():
                try:
                    vehicles = pending_detection.result()
                except Exception:
                    vehicles = []
                pending_detection = None
            else:
                # Detection still running — draw last boxes and move on
                annotated = draw_boxes(frame, last_vehicles, last_plate_info,
                                    last_ocr_result, confirmed=confirmed)
                cv2.putText(annotated, f"[{camera_id.upper()} CAM]", (10, 30),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 0), 2)
                await push_frame(camera_id, annotated)
                await asyncio.sleep(0)
                continue
        else:
            # Submit new detection job
            pending_detection = ocr_executor.submit(
                vehicle_detector.detect_vehicles, frame
            )
            # Draw last known boxes while waiting
            annotated = draw_boxes(frame, last_vehicles, last_plate_info,
                                last_ocr_result, confirmed=confirmed)
            cv2.putText(annotated, f"[{camera_id.upper()} CAM]", (10, 30),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 0), 2)
            await push_frame(camera_id, annotated)
            await asyncio.sleep(0)
            continue

        plate_info = None
        ocr_result = None

        for vehicle in vehicles:
            vx1, vy1, vx2, vy2 = vehicle["box"]
            vehicle_crop = frame[vy1:vy2, vx1:vx2]

            if vehicle_crop.size == 0:
                continue

            plate = plate_detector.detect_plate(vehicle_crop)
            if not plate:
                continue

            px1, py1, px2, py2 = plate["box"]
            abs_box    = [vx1 + px1, vy1 + py1, vx1 + px2, vy1 + py2]
            plate_info = {"abs_box": abs_box}

            key = f"{camera_id}_plate"
            if key not in stable_tracker:
                stable_tracker[key] = []

            stable_tracker[key].append(abs_box)
            if len(stable_tracker[key]) > config.STABILIZATION_FRAMES:
                stable_tracker[key].pop(0)

            if len(stable_tracker[key]) < config.STABILIZATION_FRAMES:
                continue

            boxes     = stable_tracker[key]
            max_delta = max(
                abs(boxes[-1][0] - boxes[0][0]),
                abs(boxes[-1][1] - boxes[0][1])
            )
            if max_delta > config.STABILIZATION_DELTA:
                continue

            # Check if a previous OCR future is ready
            if key in pending_ocr:
                future = pending_ocr[key]
                if future.done():
                    try:
                        ocr_result = future.result()
                    except Exception:
                        ocr_result = None
                    del pending_ocr[key]
                else:
                    # OCR still running — skip this cycle, don't block
                    continue

            if ocr_result is None:
                # Submit new OCR job and move on immediately
                pending_ocr[key] = ocr_executor.submit(ocr_reader.read_plate, plate["crop"])
                continue

            if not ocr_result:
                if key in vote_tracker:
                    vote_tracker[key] = []
                continue

            plate_text  = ocr_result["text"]
            last_logged = cooldown_tracker.get(plate_text, 0)
            if now - last_logged < config.COOLDOWN_SECONDS:
                continue

            if key not in vote_tracker or not isinstance(vote_tracker[key], list):
                vote_tracker[key] = []
            vote_tracker[key].append(plate_text)

            if len(vote_tracker[key]) > VOTE_WINDOW:
                vote_tracker[key].pop(0)

            from collections import Counter
            groups = {}
            for p in vote_tracker[key]:
                matched = False
                for canonical in groups:
                    if ocr_reader.plates_are_similar(p, canonical):
                        groups[canonical] += 1
                        matched = True
                        break
                if not matched:
                    groups[p] = 1

            top_plate = max(groups, key=groups.get)
            top_votes = groups[top_plate]

            print(f"[Camera:{camera_id}] Vote {top_votes}/{VOTE_THRESHOLD} "
                  f"for: {top_plate}")

            if top_votes < VOTE_THRESHOLD:
                continue

            plate_text        = top_plate
            vote_tracker[key] = []
            stable_tracker[key] = []
            confirmed_until   = now + 2.5

            # Check if this plate is already waiting for confirmation
            if plate_text in pending_confirm:
                last_sent = pending_confirm[plate_text]
                if now - last_sent < config.COOLDOWN_SECONDS:
                    continue  # already sent, waiting for staff to confirm

            # Mark as pending confirmation
            pending_confirm[plate_text] = now
            cooldown_tracker[plate_text] = now

            snapshot_path = save_snapshot(frame, plate_text, camera_id)
            print(f"[Camera:{camera_id}] Plate detected: {plate_text} "
                  f"({ocr_result['confidence']:.0%})")

            # Send detection to desktop app for confirmation instead of logging directly
            asyncio.run_coroutine_threadsafe(
                frame_server.push_detection(
                    camera_id,
                    plate_text,
                    vehicle["type"],
                    ocr_result["confidence"]
                ),
                loop
            )
            break

        # Update cache with latest detection results
        last_vehicles   = vehicles
        last_plate_info = plate_info
        last_ocr_result = ocr_result

        annotated = draw_boxes(frame, vehicles, plate_info, ocr_result,
                               confirmed=now < confirmed_until)
        cv2.putText(annotated, f"[{camera_id.upper()} CAM]", (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 0), 2)

        await push_frame(camera_id, annotated)
        await asyncio.sleep(1.0 / config.FRAME_PUSH_FPS)

    if cap is not None:
        cap.release()