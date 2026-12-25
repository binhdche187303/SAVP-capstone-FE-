import { Link, useInRouterContext, useLocation } from 'react-router-dom';
import { Children, useRef } from 'react';
import './StatisticCard.css';

const STANDARD_AREAS = new Set(['system-admin', 'business-admin', 'manager', 'employee', 'guard']);

/** Dấu chấm ngăn hàng nghìn, dấu phẩy cho số lẻ: 4.687 và 29,5%. */
const shown = (value) => {
    if (typeof value === 'number') return value.toLocaleString('vi-VN');
    if (typeof value === 'string') return value.replace(/^(-?\d+)\.(\d{1,2})(?=\D*$)/, '$1,$2');
    return value ?? '—';
};

const Card = ({ label, value, helper, icon: Icon, tone = 'default', iconClassName = '', valueClassName = '', valueProps, loading = false, selected, onClick, to, title, compactValue = false, extraPosition = 'body', children, ...props }) => {
    const interactive = !!(onClick || to);
    const hasExtras = Children.toArray(children).some(child => typeof child !== 'string' || child.trim());
    const Tag = to ? Link : onClick ? 'button' : 'div';
    // Đã hiện số rồi mà tải lại (bấm thẻ lọc, đổi bộ lọc…) → giữ số cũ, làm mờ nhẹ thay vì đổi
    // sang ô xám: thẻ không nhấp nháy, trang không giật. Khung chờ chỉ hiện ở lần tải đầu.
    const shownValue = useRef(false);
    if (!loading && value != null) shownValue.current = true;
    const showSkeleton = loading && !shownValue.current;
    return (
        <Tag {...props}
            {...(to ? { to } : onClick ? { type: 'button', onClick, 'aria-pressed': selected } : { role: 'group', 'aria-label': typeof label === 'string' ? label : undefined })}
            data-stat-card="standard"
            data-tone={tone}
            data-selected={selected || undefined}
            data-extra-position={hasExtras ? extraPosition : undefined}
            className={`camai-stat-card${interactive ? ' camai-stat-card-interactive' : ''}`}
            title={title}
            aria-busy={loading || undefined}
        >
            <div className="camai-stat-heading">
                <span className="camai-stat-label">{label}</span>
                {Icon && <Icon className={`camai-stat-icon ${iconClassName}`} aria-hidden="true" />}
            </div>
            {showSkeleton ? <div className="camai-stat-skeleton animate-pulse" aria-label="Đang tải" />
                : <div {...valueProps} className={`camai-stat-value ${compactValue ? 'camai-stat-value-text' : ''} ${valueClassName}${loading ? ' camai-stat-value-refreshing' : ''}`}>{shown(value)}</div>}
            {helper && <div className="camai-stat-helper">{helper}</div>}
            {hasExtras && <div className="camai-stat-extra" data-position={extraPosition}>{children}</div>}
        </Tag>
    );
};

const RoutedCard = ({ legacy, ...props }) => {
    const { pathname } = useLocation();
    return STANDARD_AREAS.has(pathname.split('/')[1]) ? <Card {...props} /> : (legacy || <Card {...props} />);
};

// Shared screens retain their existing Teacher/Student cards through `legacy`.
const StatisticCard = ({ legacy, ...props }) => useInRouterContext()
    ? <RoutedCard {...props} legacy={legacy} /> : <Card {...props} />;

export default StatisticCard;

export const statisticTone = (classes = '') => /(?:red|rose)-/.test(classes) ? 'danger'
    : /(?:amber|yellow|orange)-/.test(classes) ? 'warning'
        : /(?:green|emerald)-/.test(classes) ? 'success' : 'default';
