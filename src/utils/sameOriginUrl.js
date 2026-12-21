// Link ký (signed URL) BE trả dạng tuyệt đối theo API_PUBLIC_BASE_URL — sai/khác domain thì ảnh
// không tải được (CSP img-src 'self', hoặc trỏ localhost). Đưa về đường dẫn cùng domain /api/v1/...
export const sameOriginApiUrl = (url) => {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return url;
    const i = url.indexOf('/api/v1/');
    return i > 0 ? url.slice(i) : url;
};
