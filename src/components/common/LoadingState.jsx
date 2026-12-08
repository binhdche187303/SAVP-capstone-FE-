import './LoadingState.css';
/** Same logo and dots as public/index.html, without delaying completed requests. */
export default function LoadingState({ label = 'Đang tải dữ liệu...', fullScreen = false, compact = false }) {
    return (
        <div className={`uel-loading${fullScreen ? ' uel-loading--fullscreen' : ''}${compact ? ' uel-loading--compact' : ''}`} role="status" aria-live="polite" aria-label={label}>
            <img className="uel-loading__logo" src={`${process.env.PUBLIC_URL || ''}/assets/uel-loading-logo.png`} alt="" width="136" height="136" />
            <div className="uel-loading__dots" aria-hidden="true"><span /><span /><span /></div>
            <span className="uel-loading__label">{label}</span>
        </div>
    );
}
