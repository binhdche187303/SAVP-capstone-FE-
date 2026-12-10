import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Image as ImageIcon, AlertCircle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import useAuthImage from '../../hooks/useAuthImage';

// showPlate: hiện thêm ảnh cắt biển số (chỉ sự kiện HGVision có; sự kiện khác 404 → tự ẩn).
const EventSnapshotModal = ({ isOpen, onClose, eventId, eventIds = [], initialIndex = 0, showPlate = false, details = null, badge = null, actions = null, onIndexChange = null }) => {
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [notFound, setNotFound] = useState(false);
    const [plateVisible, setPlateVisible] = useState(false);
    
    // Carousel state
    const [currentIndex, setCurrentIndex] = useState(0);

    // List of event IDs to display
    const idsList = eventIds && eventIds.length > 0 ? eventIds : (eventId ? [eventId] : []);

    useEffect(() => {
        if (isOpen) {
            if (eventIds && eventIds.length > 0) {
                // If an initial eventId is specified, try to find its index in the array
                if (eventId) {
                    const foundIndex = eventIds.indexOf(eventId);
                    setCurrentIndex(foundIndex !== -1 ? foundIndex : 0);
                } else {
                    setCurrentIndex(initialIndex >= 0 && initialIndex < eventIds.length ? initialIndex : 0);
                }
            } else {
                setCurrentIndex(0);
            }
        }
    }, [isOpen, eventId, eventIds, initialIndex]);

    const activeEventId = idsList[currentIndex] || null;

    // Báo trang cha ảnh đang xem (để details/actions đổi theo khi bấm trước/sau).
    useEffect(() => {
        if (isOpen && onIndexChange) onIndexChange(currentIndex);
    }, [isOpen, currentIndex]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!isOpen || !activeEventId) {
            setNotFound(false);
            setErrorMsg('');
            setLoading(false);
            return;
        }

        setLoading(true);
        setNotFound(false);
        setErrorMsg('');
        setPlateVisible(false);
    }, [isOpen, activeEventId]);

    // Handle Keyboard navigation
    useEffect(() => {
        if (!isOpen || idsList.length <= 1) return;

        const handleKeyDown = (e) => {
            if (e.key === 'ArrowLeft') {
                handlePrev(e);
            } else if (e.key === 'ArrowRight') {
                handleNext(e);
            } else if (e.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, currentIndex, idsList]);

    const handlePrev = (e) => {
        if (e) e.stopPropagation();
        if (idsList.length <= 1) return;
        setCurrentIndex(prev => (prev === 0 ? idsList.length - 1 : prev - 1));
    };

    const handleNext = (e) => {
        if (e) e.stopPropagation();
        if (idsList.length <= 1) return;
        setCurrentIndex(prev => (prev === idsList.length - 1 ? 0 : prev + 1));
    };

    // Ảnh tải bằng header Authorization → blob URL (không nhét token vào URL).
    const snapshotPath = isOpen && activeEventId ? `/ivss/device-events/${activeEventId}/snapshot` : null;
    const { src: snapshotUrl, error: snapshotError } = useAuthImage(snapshotPath);
    const { src: plateUrl } = useAuthImage(showPlate && snapshotPath ? `${snapshotPath}?type=plate` : null);

    useEffect(() => {
        if (snapshotError) {
            setLoading(false);
            setNotFound(true);
        }
    }, [snapshotError]);

    if (!isOpen) return null;

    // details: [{label, value, plate?}] → giao diện "Chi tiết phát hiện" kiểu HGVision:
    // ảnh đối tượng lớn ở trên, thẻ thông tin 2 cột, ảnh biển số ở dưới.
    if (details) {
        return createPortal(
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-midnight-indigo/60 backdrop-blur-md p-4" onClick={onClose}>
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
                    <div className="px-6 py-4 border-b border-platinum-tint flex items-center justify-between">
                        <h3 className="font-bold text-midnight-indigo">Chi tiết phát hiện</h3>
                        <button onClick={onClose} className="text-slate-blue hover:text-midnight-indigo" title="Đóng"><X className="w-5 h-5" /></button>
                    </div>
                    {/* Ảnh chiếm phần lớn bên trái, thông tin 1 cột hẹp bên phải (màn nhỏ: xếp dọc). */}
                    <div className="p-5 overflow-y-auto flex flex-col md:flex-row gap-5 min-h-0">
                        <div className="flex-1 min-w-0">
                            <div className="relative h-[45vh] md:h-[min(62vh,560px)] bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center">
                                {snapshotUrl && !notFound && (
                                    <img src={snapshotUrl} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-40 scale-110" />
                                )}
                                {loading && <Loader2 className="w-8 h-8 text-slate-400 animate-spin absolute" />}
                                {notFound ? (
                                    <div className="relative flex flex-col items-center text-slate-400 gap-2"><ImageIcon className="w-10 h-10" /><span className="text-sm">Không có ảnh</span></div>
                                ) : snapshotUrl && (
                                    <img key={snapshotUrl} src={snapshotUrl} alt="Ảnh đối tượng" className="relative w-full h-full object-contain"
                                        onLoad={() => setLoading(false)} onError={() => { setLoading(false); setNotFound(true); }} />
                                )}
                                {badge && <span className="absolute top-2 right-2 bg-slate-800/80 text-emerald-300 text-xs font-bold px-2 py-0.5 rounded-md">{badge}</span>}
                                {idsList.length > 1 && (
                                    <>
                                        <button onClick={handlePrev} title="Ảnh trước" className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 hover:bg-black/60 text-white"><ChevronLeft className="w-5 h-5" /></button>
                                        <button onClick={handleNext} title="Ảnh tiếp theo" className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 hover:bg-black/60 text-white"><ChevronRight className="w-5 h-5" /></button>
                                        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/60 px-3 py-0.5 rounded-full text-white text-xs font-mono">{currentIndex + 1} / {idsList.length}</span>
                                    </>
                                )}
                            </div>
                        </div>
                        <div className="md:w-72 lg:w-80 shrink-0 flex flex-col gap-4">
                            <dl className="grid grid-cols-2 md:grid-cols-1 gap-x-6 gap-y-3 bg-cloud-mist/60 border border-platinum-tint rounded-xl p-4">
                                {details.map(({ label, value, plate }) => (
                                    <div key={label} className="min-w-0">
                                        <dt className="text-[11px] font-bold text-slate-blue uppercase tracking-wide">{label}</dt>
                                        <dd className={plate
                                            ? 'mt-0.5 font-mono text-lg font-bold tracking-widest text-orange-700'
                                            : 'mt-0.5 text-sm font-semibold text-midnight-indigo break-words'}>{value || '—'}</dd>
                                    </div>
                                ))}
                            </dl>
                            {plateUrl && (
                                <div className={plateVisible ? '' : 'hidden'}>
                                    <p className="text-[11px] font-bold text-slate-blue uppercase tracking-wide mb-2">Ảnh biển số</p>
                                    <img key={plateUrl} src={plateUrl} alt="Ảnh biển số" className="h-16 rounded-lg border border-platinum-tint bg-slate-900 object-contain"
                                        onLoad={() => setPlateVisible(true)} onError={() => setPlateVisible(false)} />
                                </div>
                            )}
                            {actions && <div className="flex flex-wrap gap-2 md:justify-end mt-auto pt-1">{actions}</div>}
                        </div>
                    </div>
                </div>
            </div>,
            document.body
        );
    }

    return createPortal(
        <div 
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-xl p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            {/* Close button */}
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                }}
                className="absolute top-6 right-6 z-[10000] p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Đóng"
            >
                <X className="w-6 h-6" />
            </button>

            {/* Navigation Left */}
            {idsList.length > 1 && (
                <button
                    onClick={handlePrev}
                    className="absolute left-6 top-1/2 -translate-y-1/2 z-[10000] p-4 rounded-full bg-black/30 hover:bg-black/50 text-white border border-white/10 backdrop-blur-sm transition-all duration-200 hover:scale-105 active:scale-95"
                    title="Ảnh trước"
                >
                    <ChevronLeft className="w-8 h-8" />
                </button>
            )}

            {/* Navigation Right */}
            {idsList.length > 1 && (
                <button
                    onClick={handleNext}
                    className="absolute right-6 top-1/2 -translate-y-1/2 z-[10000] p-4 rounded-full bg-black/30 hover:bg-black/50 text-white border border-white/10 backdrop-blur-sm transition-all duration-200 hover:scale-105 active:scale-95"
                    title="Ảnh tiếp theo"
                >
                    <ChevronRight className="w-8 h-8" />
                </button>
            )}

            {loading && (
                <div className="flex flex-col items-center text-white/70 gap-3">
                    <Loader2 className="w-10 h-10 text-white animate-spin" />
                    <span className="text-sm font-semibold tracking-wide">Đang tải ảnh...</span>
                </div>
            )}

            {!loading && notFound && (
                <div 
                    className="flex flex-col items-center text-white/70 gap-4 p-8 bg-slate-900/50 rounded-2xl backdrop-blur-md border border-white/10 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                >
                    <ImageIcon className="w-16 h-16 text-white/30" />
                    <span className="text-base font-medium">Không có ảnh cho sự kiện này</span>
                </div>
            )}

            {!loading && errorMsg && (
                <div 
                    className="flex flex-col items-center text-red-400 gap-4 p-8 bg-slate-900/50 rounded-2xl backdrop-blur-md border border-red-500/20 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                >
                    <AlertCircle className="w-16 h-16 text-red-400/50" />
                    <span className="text-base font-medium text-center max-w-sm">{errorMsg}</span>
                </div>
            )}

            {snapshotUrl && !notFound && !errorMsg && (
                // Khung CỐ ĐỊNH cho mọi ảnh (crop mặt ~80×100 lẫn khung camera ngang lớn) → cùng một diện tích dễ nhìn;
                // ảnh chính object-contain lấp khung, chỗ trống lấp bằng chính ảnh đó làm mờ.
                <div 
                    className={`relative w-[min(90vw,1100px)] h-[75vh] rounded-lg overflow-hidden bg-black/40 border border-white/10 shadow-2xl items-center justify-center ${loading ? 'hidden' : 'flex'} animate-in zoom-in duration-300`}
                    onClick={(e) => e.stopPropagation()}
                >
                    <img src={snapshotUrl} alt="" aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-50" />
                    <img
                        src={snapshotUrl}
                        alt="Event Snapshot"
                        className="relative w-full h-full object-contain"
                        onLoad={() => setLoading(false)}
                        onError={() => {
                            setLoading(false);
                            setNotFound(true);
                        }}
                    />

                    {/* Ảnh cắt biển số (HGVision) — góc trên trái, ẩn nếu không có */}
                    {plateUrl && (
                        <div className={`absolute top-4 left-4 bg-black/70 border border-white/20 rounded-lg p-2 shadow-2xl ${plateVisible ? 'block' : 'hidden'}`}>
                            <div data-ui-text="primary" className="text-[11px] text-white/70 font-semibold mb-1">Biển số</div>
                            <img
                                key={plateUrl}
                                src={plateUrl}
                                alt="Plate crop"
                                className="max-w-[320px] max-h-[160px] object-contain rounded"
                                onLoad={() => setPlateVisible(true)}
                                onError={() => setPlateVisible(false)}
                            />
                        </div>
                    )}

                    {/* Image Counter Badge */}
                    {idsList.length > 1 && (
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/60 border border-white/10 px-4 py-1.5 rounded-full text-white text-xs font-bold font-mono tracking-wider backdrop-blur-sm select-none">
                            {currentIndex + 1} / {idsList.length}
                        </div>
                    )}
                </div>
            )}
        </div>,
        document.body
    );
};

export default EventSnapshotModal;
