import { cropAround, MIN_FACE_RATIO, nearestFace } from './pickFace';

const face = (originX, originY, width, height = width) => ({ boundingBox: { originX, originY, width, height } });

test('không có mặt nào → null', () => {
    expect(nearestFace([], 500)).toBeNull();
    expect(nearestFace(undefined, 500)).toBeNull();
});

test('hai người đứng cạnh nhau → lấy mặt lớn nhất (đứng gần nhất)', () => {
    expect(nearestFace([face(10, 10, 80), face(200, 100, 150)], 500)).toEqual({ x: 200, y: 100, width: 150, height: 150, tooFar: false });
});

test('mặt nhỏ hơn 12% cạnh khung → còn xa', () => {
    expect(MIN_FACE_RATIO).toBe(0.12);
    expect(nearestFace([face(0, 0, 59)], 500).tooFar).toBe(true);
    expect(nearestFace([face(0, 0, 60)], 500).tooFar).toBe(false);
});

test('khung cắt nới 40% mỗi phía', () => {
    expect(cropAround({ x: 200, y: 200, width: 100, height: 100 }, 500)).toEqual({ x: 160, y: 160, width: 180, height: 180 });
});

test('mặt sát mép: khung cắt không vượt ra ngoài ảnh', () => {
    expect(cropAround({ x: -10, y: 440, width: 100, height: 100 }, 500)).toEqual({ x: 0, y: 400, width: 130, height: 100 });
});
