// Tên camera hiển thị: tên quản trị đặt ở Quản lý thiết bị (displayName), nếu chưa có thì tên HGVision.
// Gọi live/snapshot/playback vẫn dùng c.name (khoá HGVision).
export const cameraLabel = (c) => (c?.displayName && String(c.displayName).trim()) || c?.name || '';

export default cameraLabel;
