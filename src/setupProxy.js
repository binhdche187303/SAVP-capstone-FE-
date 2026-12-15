// Chỉ dùng khi chạy `npm start` (dev server của CRA) — bản build production KHÔNG dùng file này.
// Mô phỏng nginx production: ảnh lưu local có đường dẫn tương đối `/uploads/...` (vd ảnh đại diện)
// được chuyển sang backend để `<img src="/uploads/...">` hiển thị được cả lúc lập trình.
//
// Bug 18 (prod 14/12): server chạy dev server sau Caddy, REACT_APP_API_BASE_URL = https://<tên miền>/api/v1
// ⇒ target = chính tên miền ⇒ Caddy → dev server → Caddy → … lặp vô hạn (431, 1476× "Via: 1.1 Caddy").
// Sửa: (1) REACT_APP_UPLOADS_PROXY_TARGET chỉ thẳng backend (vd http://localhost:3000);
//      (2) đánh dấu request đã chuyển — gặp lại dấu này nghĩa là vòng lặp ⇒ trả 508 ngay, không chuyển tiếp.
const { createProxyMiddleware } = require('http-proxy-middleware');

const LOOP_HEADER = 'x-savp-uploads-proxied';

const resolveUploadsTarget = (env = process.env) => {
    const explicit = (env.REACT_APP_UPLOADS_PROXY_TARGET || '').trim();
    const target = (explicit || env.REACT_APP_API_BASE_URL || 'http://localhost:3000/api/v1').replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
    return /^https?:\/\//.test(target) ? target : null; // chế độ 1 địa chỉ: không có backend riêng để chuyển
};

const loopGuard = (req, res, next) => {
    if (req.headers[LOOP_HEADER]) {
        res.statusCode = 508;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Uploads proxy loop: dat REACT_APP_UPLOADS_PROXY_TARGET tro thang backend (vd http://localhost:3000) hoac cho Caddy/nginx chuyen /uploads sang backend.');
        return;
    }
    next();
};

function setupProxy(app) {
    const target = resolveUploadsTarget();
    if (!target) return;
    app.use('/uploads', loopGuard);
    // v2: truyền context làm đối số đầu → giữ nguyên tiền tố /uploads khi chuyển tiếp.
    app.use(createProxyMiddleware('/uploads', {
        target,
        changeOrigin: true,
        onProxyReq: (proxyReq) => proxyReq.setHeader(LOOP_HEADER, '1'),
    }));
}

module.exports = setupProxy;
module.exports.resolveUploadsTarget = resolveUploadsTarget;
module.exports.loopGuard = loopGuard;
module.exports.LOOP_HEADER = LOOP_HEADER;
