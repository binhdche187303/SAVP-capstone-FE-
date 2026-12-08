import { ChevronDown, Download, LoaderCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import './ReportExportButton.css';

const STANDARD_AREAS = new Set(['system-admin', 'business-admin', 'manager', 'employee', 'guard']);

const Button = ({ standard, label = 'Xuất báo cáo', busy = false, disabled, menu = false,
    fullWidth = false, alignEnd = false, legacyClassName, legacyStyle, children, type, onClick, disabledReason, ...props }) => {
    const [pending, setPending] = useState(false);
    const inFlight = useRef(false);
    if (!standard) {
        return <button {...props} type={type} onClick={onClick} disabled={disabled} className={legacyClassName} style={legacyStyle}>{children}</button>;
    }
    const loading = busy || pending;
    const blockedReason = loading ? 'Đang xuất báo cáo. Vui lòng chờ.' : disabled ? (disabledReason || 'Chưa có dữ liệu để xuất báo cáo.') : undefined;
    const handleClick = async event => {
        if (inFlight.current || busy || disabled) return;
        inFlight.current = true;
        setPending(true);
        try {
            await onClick(event);
        } finally {
            inFlight.current = false;
            setPending(false);
        }
    };
    return (
        <span className={`camai-report-export-trigger${fullWidth ? ' camai-report-export-full' : ''}${alignEnd ? ' camai-report-export-end' : ''}`} title={blockedReason} tabIndex={blockedReason ? 0 : undefined}>
        <button {...props} type={type || 'button'} onClick={onClick ? handleClick : undefined}
            title={blockedReason || props.title}
            disabled={disabled || loading} aria-busy={loading || undefined}
            data-report-export className={`camai-report-export-button${fullWidth ? ' camai-report-export-full' : ''}${alignEnd ? ' camai-report-export-end' : ''}`}>
            {loading ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
            <span>{loading ? 'Đang xuất...' : label}</span>
            {menu && <ChevronDown aria-hidden="true" />}
        </button>
        {blockedReason && <span role="tooltip" className="camai-report-export-tooltip">{blockedReason}</span>}
        </span>
    );
};

const RoutedButton = ({ forceStandard = false, ...props }) => {
    const { pathname } = useLocation();
    return <Button {...props} standard={forceStandard || STANDARD_AREAS.has(pathname.split('/')[1])} />;
};

const ReportExportButton = ({ forceStandard = false, ...props }) => {
    const inRouter = useInRouterContext();
    return inRouter ? <RoutedButton {...props} forceStandard={forceStandard} /> : <Button {...props} standard />;
};

export default ReportExportButton;
