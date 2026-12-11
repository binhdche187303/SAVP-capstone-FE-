import React from 'react';
import { hasMultiplePages } from '../../utils/paginationVisibility';
import { useInRouterContext, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './Pagination.css';

const STANDARD_AREAS = new Set(['system-admin', 'business-admin', 'manager', 'employee', 'guard']);

const PaginationControls = ({ currentPage: requestedPage = 1, totalPages: requestedTotalPages, onPageChange, disabled = false, hasNextPage, standard, compact: compactPreference }) => {
    const parsedTotalPages = typeof requestedTotalPages === 'string' && requestedTotalPages.trim() ? Number(requestedTotalPages) : requestedTotalPages;
    const totalPages = standard && Number.isFinite(parsedTotalPages) ? Math.max(1, parsedTotalPages) : parsedTotalPages;
    const currentPage = standard ? Math.max(1, Math.min(requestedPage, Number.isFinite(totalPages) ? totalPages : requestedPage)) : requestedPage;
    const navRef = React.useRef(null);
    const [automaticCompact, setAutomaticCompact] = React.useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639px)').matches);
    // Điện thoại: rút gọn còn trang đầu · hiện tại · cuối để phân trang luôn nằm trên một dòng.
    const compact = standard ? automaticCompact : (compactPreference ?? automaticCompact);
    React.useEffect(() => {
        if (typeof window.matchMedia !== 'function') return undefined;
        const media = window.matchMedia('(max-width: 639px)');
        const update = () => setAutomaticCompact(media.matches);
        update();
        media.addEventListener?.('change', update);
        return () => media.removeEventListener?.('change', update);
    }, []);

    if (!hasMultiplePages({ totalPages: requestedTotalPages, currentPage: requestedPage, hasNextPage })) return null;

    if (!Number.isFinite(totalPages)) {
        return (
            <nav ref={navRef} data-pagination={standard ? 'standard' : undefined} aria-label="Phân trang" className="flex flex-wrap items-center gap-1.5">
                <button type="button" disabled={disabled || currentPage <= 1} onClick={() => onPageChange(Math.max(1, currentPage - 1))} className="px-2.5 py-1.5 border border-platinum-tint rounded-lg text-[10.5px] font-bold hover:bg-cloud-mist disabled:opacity-50">Trước</button>
                {standard ? (
                    <button type="button" disabled={disabled} aria-current="page" onClick={() => onPageChange(currentPage)}
                        className="w-7 h-7 rounded-lg border bg-action-blue text-white border-action-blue shadow-sm">{currentPage}</button>
                ) : <span className="px-2 text-[10.5px] font-bold text-slate-blue" aria-current="page">Trang {currentPage}</span>}
                <button type="button" disabled={disabled || !hasNextPage} onClick={() => onPageChange(currentPage + 1)} className="px-2.5 py-1.5 border border-platinum-tint rounded-lg text-[10.5px] font-bold hover:bg-cloud-mist disabled:opacity-50">Sau</button>
            </nav>
        );
    }


    const getPages = () => {
        const pages = [];
        if (compact && totalPages > 5) {
            const visible = new Set([1, currentPage, totalPages]);
            if (standard) {
                // Giữ 1 trang kề mỗi bên trang hiện tại để vẫn bấm sang trang bên cạnh được.
                if (currentPage > 1) visible.add(currentPage - 1);
                if (currentPage < totalPages) visible.add(currentPage + 1);
            }
            if (currentPage <= 2) visible.add(2);
            if (currentPage >= totalPages - 1) visible.add(totalPages - 1);
            const numbers = [...visible].sort((a, b) => a - b);
            numbers.forEach((page, index) => {
                if (index > 0) {
                    const gap = page - numbers[index - 1];
                    if (gap === 2) pages.push(page - 1);
                    else if (gap > 2) pages.push('...');
                }
                pages.push(page);
            });
            return pages;
        }
        if (totalPages <= 5) {
            for (let i = 1; i <= totalPages; i++) {
                pages.push(i);
            }
        } else {
            let start = Math.max(2, currentPage - 1);
            let end = Math.min(totalPages - 1, currentPage + 1);

            if (currentPage <= 3) {
                end = 4;
            }
            if (currentPage >= totalPages - 2) {
                start = totalPages - 3;
            }

            pages.push(1);
            if (start === 3) {
                pages.push(2);
            } else if (start > 3) {
                pages.push('...');
            }
            for (let i = start; i <= end; i++) {
                pages.push(i);
            }
            if (end === totalPages - 2) {
                pages.push(totalPages - 1);
            } else if (end < totalPages - 2) {
                pages.push('...');
            }
            pages.push(totalPages);
        }
        return pages;
    };

    const pages = getPages();
    // Nhiều nút số: trên điện thoại "Trước/Sau" thu về mũi tên để cả dãy vẫn nằm trên một dòng.
    const dense = standard && pages.filter(p => p !== '...').length > 3;

    return (
        <nav ref={navRef} data-pagination={standard ? 'standard' : undefined} data-pagination-dense={dense ? '' : undefined} aria-label="Phân trang" className="flex flex-wrap items-center gap-1.5">
            <button
                type="button"
                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                disabled={disabled || currentPage <= 1}
                className="px-2.5 py-1.5 border border-platinum-tint rounded-lg text-[10.5px] font-bold hover:bg-cloud-mist disabled:opacity-50 disabled:hover:bg-transparent"
                aria-label={standard ? 'Trước' : undefined}
            >
                {standard ? <><ChevronLeft aria-hidden="true" className="camai-page-arrow" /><span className="camai-page-label">Trước</span></> : 'Trước'}
            </button>
            {pages.map((p, idx) => (
                <React.Fragment key={idx}>
                    {p === '...' ? (
                        <span className="inline-flex items-center justify-center h-7 px-1 text-slate-blue font-bold tracking-widest text-[10.5px] leading-none">...</span>
                    ) : (
                        <button
                            type="button"
                            disabled={disabled || totalPages <= 1}
                            aria-current={currentPage === p ? 'page' : undefined}
                            onClick={() => onPageChange(p)}
                            className={`w-7 h-7 flex items-center justify-center rounded-lg text-[10.5px] font-bold transition-all border ${currentPage === p
                                    ? 'bg-action-blue text-white border-action-blue shadow-sm'
                                    : 'border-platinum-tint hover:bg-cloud-mist text-slate-blue'
                                }`}
                        >
                            {p}
                        </button>
                    )}
                </React.Fragment>
            ))}
            <button
                type="button"
                onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                disabled={disabled || currentPage >= totalPages}
                className="px-2.5 py-1.5 border border-platinum-tint rounded-lg text-[10.5px] font-bold hover:bg-cloud-mist disabled:opacity-50 disabled:hover:bg-transparent"
                aria-label={standard ? 'Sau' : undefined}
            >
                {standard ? <><span className="camai-page-label">Sau</span><ChevronRight aria-hidden="true" className="camai-page-arrow" /></> : 'Sau'}
            </button>
        </nav>
    );
};

const RoutedPagination = ({ forceStandard = false, ...props }) => {
    const { pathname } = useLocation();
    return <PaginationControls {...props} standard={forceStandard || STANDARD_AREAS.has(pathname.split('/')[1])} />;
};

const Pagination = props => useInRouterContext()
    ? <RoutedPagination {...props} /> : <PaginationControls {...props} standard />;

export default Pagination;
