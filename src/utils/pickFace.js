/**
 * Mặt phải rộng ít nhất chừng này so với cạnh khung dò thì mới coi là đang đứng trước máy
 * (webcam C930e góc rộng 90 độ: khoảng 1,2 m trở lại). Người đi ngang phía sau bị bỏ qua.
 */
export const MIN_FACE_RATIO = 0.12;
const MARGIN = 0.4;

/** Người đứng gần nhất (mặt lớn nhất) trong khung dò vuông cạnh `side`. */
export const nearestFace = (detections, side) => {
    const boxes = (detections || []).map((d) => d.boundingBox).filter(Boolean);
    if (boxes.length === 0) return null;
    const b = boxes.reduce((a, c) => (c.width > a.width ? c : a));
    return { x: b.originX, y: b.originY, width: b.width, height: b.height, tooFar: b.width < side * MIN_FACE_RATIO };
};

/** Vùng ảnh gửi đi nhận diện: khuôn mặt nới thêm 40% mỗi phía, không vượt khỏi khung. */
export const cropAround = (face, side) => {
    const left = Math.max(0, face.x - face.width * MARGIN);
    const top = Math.max(0, face.y - face.height * MARGIN);
    const right = Math.min(side, face.x + face.width * (1 + MARGIN));
    const bottom = Math.min(side, face.y + face.height * (1 + MARGIN));
    return { x: left, y: top, width: right - left, height: bottom - top };
};
