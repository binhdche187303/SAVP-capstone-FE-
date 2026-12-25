import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Film, Image as ImageIcon, Loader2, Route, X } from 'lucide-react';
import useAuthImage from '../../hooks/useAuthImage';
import { EventPlaybackPanel } from '../anpr/EventPlaybackModal';
import TrajectoryPlayer from './TrajectoryPlayer';
import { getHgEventMedia, getHgEventTrajectory } from '../../service/hgvisionService';
import { hasPermission } from '../../utils/permissionUtils';

const TABS = [
    { key: 'photo', label: 'Ảnh', icon: ImageIcon },
    { key: 'video', label: 'Xem video', icon: Film },
    { key: 'trajectory', label: 'Hành trình', icon: Route },
];

const errorText = (err, fallback) => err?.error?.message || err?.message || fallback;

/**
 * Chi tiết 1 lượt ghi nhận ở Lịch sử di chuyển: ảnh hiện trường, xem lại video quanh thời điểm,
 * và hành trình (quỹ đạo HGVision vẽ trên video). Video/Hành trình chỉ có khi BE xác định được
 * camera HGVision và người xem có quyền xem camera; không thì chỉ còn tab Ảnh.
 */
const JourneyEventViewer = ({ eventId, title, subtitle, initialTab = 'photo', photoType, onClose }) => {
    const canWatch = hasPermission('hgvision.camera.read');
    const [tab, setTab] = useState(canWatch ? initialTab : 'photo');
    const [media, setMedia] = useState({ loading: canWatch, data: null, error: null });
    const [traj, setTraj] = useState({ loading: false, data: null, error: null });
    const photo = useAuthImage(eventId ? `/ivss/device-events/${eventId}/snapshot${photoType ? `?type=${photoType}` : ''}` : null);

    useEffect(() => {
        if (!canWatch) return undefined;
        let alive = true;
        setMedia({ loading: true, data: null, error: null });
        Promise.resolve()
            .then(() => getHgEventMedia(eventId))
            .then((res) => {
                if (!alive) return;
                if (res?.success && res.data?.cameraName) setMedia({ loading: false, data: res.data, error: null });
                else setMedia({ loading: false, data: null, error: 'Không xác định được camera của lượt ghi nhận này.' });
            })
            .catch((err) => { if (alive) setMedia({ loading: false, data: null, error: errorText(err, 'Không mở được video cho lượt ghi nhận này.') }); });
        return () => { alive = false; };
    }, [eventId, canWatch]);

    // Tải quỹ đạo 1 lần / sự kiện, khi mở tab Hành trình lần đầu.
    const trajRequested = useRef(null);
    useEffect(() => {
        if (tab !== 'trajectory' || trajRequested.current === eventId) return;
        trajRequested.current = eventId;
        setTraj({ loading: true, data: null, error: null });
        Promise.resolve()
            .then(() => getHgEventTrajectory(eventId))
            .then((res) => {
                if (trajRequested.current !== eventId) return;
                if (res?.success && res.data?.points?.length) setTraj({ loading: false, data: res.data, error: null });
                else setTraj({ loading: false, data: null, error: 'HGVision không có dữ liệu hành trình cho lượt này.' });
            })
            .catch((err) => { if (trajRequested.current === eventId) setTraj({ loading: false, data: null, error: errorText(err, 'Không tải được hành trình.') }); });
    }, [tab, eventId]);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const videoReady = !!media.data;
    const placeholder = (content) => (
        <div className="aspect-video rounded-xl bg-cloud-mist/60 flex flex-col items-center justify-center gap-2 text-sm text-slate-blue text-center px-6">{content}</div>
    );

    return createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-midnight-indigo/60 backdrop-blur-sm p-4" onClick={onClose}>
            <div role="dialog" aria-modal="true" aria-label={title || 'Chi tiết lượt ghi nhận'}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[95vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="px-5 py-3 border-b border-platinum-tint flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-midnight-indigo truncate">{title || 'Chi tiết lượt ghi nhận'}</h3>
                        {subtitle && <p className="text-xs text-slate-blue truncate">{subtitle}</p>}
                    </div>
                    <button type="button" onClick={onClose} className="text-slate-blue hover:text-midnight-indigo" aria-label="Đóng"><X className="w-5 h-5" /></button>
                </div>

                {canWatch && <div role="tablist" aria-label="Chế độ xem" className="px-5 pt-3 flex flex-wrap gap-2">
                    {TABS.map(({ key, label, icon: Icon }) => {
                        const disabled = key !== 'photo' && !videoReady;
                        return (
                            <button key={key} type="button" role="tab" aria-selected={tab === key} disabled={disabled}
                                title={disabled ? (media.loading ? 'Đang kiểm tra camera…' : media.error || '') : undefined}
                                onClick={() => setTab(key)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold border disabled:opacity-40 disabled:cursor-not-allowed ${tab === key ? 'bg-blue-50 border-action-blue text-action-blue' : 'bg-white border-platinum-tint text-slate-blue hover:text-action-blue'}`}>
                                <Icon className="w-4 h-4" aria-hidden="true" /> {label}
                            </button>
                        );
                    })}
                    {media.loading && <Loader2 className="w-4 h-4 animate-spin text-slate-blue self-center" aria-label="Đang kiểm tra camera" />}
                </div>}

                <div className="p-5" role={canWatch ? 'tabpanel' : undefined}>
                    {tab === 'photo' && (photo.src
                        ? <img src={photo.src} alt="Ảnh hiện trường" className="w-full max-h-[70vh] object-contain rounded-xl bg-black" />
                        : placeholder(photo.loading ? <Loader2 className="w-6 h-6 animate-spin" aria-label="Đang tải ảnh" /> : 'Không có ảnh cho lượt ghi nhận này.'))}

                    {tab === 'video' && videoReady && (
                        <EventPlaybackPanel camera={media.data.cameraName}
                            firstMs={new Date(media.data.firstSeenAt).getTime()} lastMs={new Date(media.data.lastSeenAt).getTime()} />
                    )}

                    {tab === 'trajectory' && videoReady && (traj.data
                        ? <TrajectoryPlayer trajectory={traj.data} />
                        : placeholder(traj.loading ? <><Loader2 className="w-6 h-6 animate-spin" /> Đang tải hành trình từ HGVision…</> : traj.error))}

                    {tab !== 'photo' && !videoReady && placeholder(media.error || 'Đang kiểm tra camera…')}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default JourneyEventViewer;
