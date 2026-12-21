import React, { useState } from 'react';
import { Image as ImageIcon, Loader2 } from 'lucide-react';
import useAuthImage from '../../hooks/useAuthImage';

// blurFill: lấp khoảng trống hai bên bằng chính ảnh làm mờ, ảnh chính vẫn hiện trọn (xe máy ảnh dọc).
// type="body": ảnh toàn thân người từ HGVision (BE tự lùi về ảnh khuôn mặt nếu không có).
const ThumbnailImage = ({ eventId, onClick, alt = "Snapshot", className = "w-32 md:w-40 aspect-video", hideOnError = false, blurFill = false, type }) => {
    const [imgError, setImgError] = useState(false);
    // Tải ảnh bằng header Authorization (không nhét token vào URL).
    const { src, loading, error: fetchError } = useAuthImage(eventId ? `/ivss/device-events/${eventId}/snapshot${type ? `?type=${type}` : ''}` : null);
    const error = imgError || !!fetchError;

    if (!eventId || (error && hideOnError)) return null;

    return (
        <button
            onClick={(e) => {
                e.stopPropagation();
                if (onClick) onClick();
            }}
            className={`relative inline-flex items-center justify-center rounded-lg overflow-hidden border border-slate-200 hover:border-action-blue transition-colors bg-slate-100 flex-shrink-0 ${className}`}
            title="Xem ảnh hiện trường (phóng to)"
        >
            {loading ? (
                <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
            ) : !error && src && blurFill ? (
                // Safari không tính được h-full theo chiều cao sinh ra từ aspect-ratio → ảnh chính cao
                // quá khung, phần nét bị cắt mất, chỉ còn nền mờ. Neo cả 2 lớp bằng absolute vào nút.
                <span className="absolute inset-0 block">
                    <img src={src} alt="" aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-60" />
                    <img src={src} alt={alt}
                        className="absolute inset-0 w-full h-full object-contain"
                        onError={() => setImgError(true)} />
                </span>
            ) : !error && src ? (
                <img
                    src={src}
                    alt={alt}
                    className="w-full h-full object-contain"
                    onError={() => setImgError(true)}
                />
            ) : (
                <div className="flex flex-col items-center justify-center gap-1 w-full h-full px-1">
                    <ImageIcon className="w-4 h-4 text-slate-400" />
                    <span data-ui-text="action" className="text-[9px] text-slate-400 font-medium uppercase tracking-wide leading-none text-center">Không có ảnh</span>
                </div>
            )}
        </button>
    );
};

export default ThumbnailImage;
