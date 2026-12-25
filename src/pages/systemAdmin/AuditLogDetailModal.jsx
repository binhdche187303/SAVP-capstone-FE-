import { useEffect, useState } from 'react';
import { Activity, ArrowRight } from 'lucide-react';
import SimpleModal from '../../components/common/SimpleModal';
import LoadingState from '../../components/common/LoadingState';
import { formatAuditEntity } from '../../constants/auditEntityLabels';
import { auditFieldLabel, auditFieldValue } from '../../constants/auditFieldLabels';
import { getAuditLogDetail } from '../../service/sysAdminServices';

const EMPTY = 'Chưa cung cấp';

const Block = ({ label, children }) => (
    <div className="min-w-0 bg-cloud-mist/40 rounded-xl p-3.5 border border-platinum-tint/60">
        <span data-ui-text="label" className="block text-xs font-bold text-slate-blue mb-1">{label}</span>
        {children}
    </div>
);
const Main = ({ children }) => <span data-ui-text="primary" className="block text-sm font-semibold text-midnight-indigo break-words">{children}</span>;
const Sub = ({ children }) => <span data-ui-text="secondary" className="block text-xs text-slate-blue break-words mt-0.5">{children}</span>;

const Section = ({ title, children }) => (
    <section className="border border-platinum-tint/70 rounded-xl overflow-hidden" aria-label={title}>
        <h4 className="px-4 py-2.5 bg-cloud-mist/40 border-b border-platinum-tint/50 text-sm font-bold text-midnight-indigo">{title}</h4>
        <div className="divide-y divide-platinum-tint/40">{children}</div>
    </section>
);

const Row = ({ label, children }) => (
    <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[14rem_1fr] gap-x-4 gap-y-0.5 text-sm">
        <span className="text-slate-blue break-words">{label}</span>
        <div className="min-w-0 text-midnight-indigo font-medium break-words">{children}</div>
    </div>
);

/** Chi tiết một dòng nhật ký: ai, ở đâu, trên đối tượng nào, kết quả ra sao và đổi gì. */
const AuditLogDetailModal = ({ log, onClose, actionLabel, actionClass, statusLabel, statusClass, timeText, ipText }) => {
    const [state, setState] = useState({ loading: true, detail: null, error: null });
    const [attempt, setAttempt] = useState(0);
    const logId = log.id;

    useEffect(() => {
        let alive = true;
        setState({ loading: true, detail: null, error: null });
        getAuditLogDetail(logId)
            .then((res) => {
                if (!res?.success || !res.data) throw res;
                if (alive) setState({ loading: false, detail: res.data, error: null });
            })
            .catch((err) => alive && setState({
                loading: false, detail: null,
                error: err?.error?.message || err?.message || 'Không tải được chi tiết nhật ký.',
            }));
        return () => { alive = false; };
    }, [logId, attempt]);

    const { loading, detail, error } = state;
    const data = { ...log, ...(detail || {}) };
    const request = detail?.request;
    const changes = detail?.changes || [];
    const details = detail?.details || [];
    const target = (detail?.target || []).filter((d) => auditFieldLabel(d.key));
    const configKey = String(details.find((d) => d.key === 'key')?.value || '');
    // Đổi cấu hình: ghi thẳng tên cấu hình cạnh giá trị trước → sau.
    const namesConfig = changes.some((c) => c.key === 'value') && Boolean(configKey);
    const labelOf = (key) => (namesConfig && key === 'value' ? auditFieldValue(configKey, 'key') : auditFieldLabel(key, configKey));
    const reasonShown = typeof log.reason === 'string' ? log.reason : null;
    const readable = details.filter((d) => labelOf(d.key) && !(d.key === 'reason' && d.value === reasonShown) && !(namesConfig && d.key === 'key'));
    const technical = details.filter((d) => !labelOf(d.key));
    const roles = (detail?.actorRoleCodes || []).map((code) => auditFieldValue(code)).join(', ');
    const failed = request?.status >= 400 || Boolean(request?.error);

    return (
        <SimpleModal isOpen title="Chi tiết nhật ký hoạt động" onClose={onClose} layer="z-[9999]" footer={
            <button type="button" onClick={onClose} className="px-5 py-2 bg-action-blue hover:bg-glacier-blue text-white rounded-xl text-sm font-semibold">Đóng</button>
        }>
            <div className="space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <Activity className="w-4 h-4 text-action-blue shrink-0" />
                    <span data-ui-text="badge" className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold border ${actionClass}`}>{actionLabel}</span>
                    <span data-ui-text="badge" className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${statusClass}`}>{statusLabel}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Block label="Thời gian ghi nhận"><Main>{timeText}</Main></Block>
                    <Block label="Tài khoản thực hiện">
                        <Main>{data.actorName || 'Hệ thống'}</Main>
                        {data.actorEmail && <Sub>{data.actorEmail}</Sub>}
                        {data.actorDepartmentName && <Sub>{data.actorDepartmentName}</Sub>}
                        {roles && <Sub>{roles}</Sub>}
                    </Block>
                    <Block label="Đối tượng tác động">
                        <Main>{data.targetName || formatAuditEntity(log.entityType || log.entity)}</Main>
                        {data.targetName && <Sub>{formatAuditEntity(log.entityType || log.entity)}</Sub>}
                    </Block>
                    <Block label="Nơi thao tác">
                        <Main>{ipText}</Main>
                        {detail && ipText !== 'Hệ thống tự động' && <Sub>{detail.device || 'Chưa ghi nhận thiết bị'}</Sub>}
                    </Block>
                </div>

                {(reasonShown || (log.entityType === 'iot_devices' && log.actionType === 'update')) && (
                    <Block label="Lý do"><p className="text-sm text-midnight-indigo whitespace-pre-wrap break-words">{reasonShown || 'Chưa ghi nhận lý do'}</p></Block>
                )}

                {loading && <LoadingState compact label="Đang tải chi tiết…" />}
                {error && (
                    <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex items-start justify-between gap-3">
                        <span>{error}</span>
                        <button type="button" className="font-semibold underline shrink-0" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
                    </div>
                )}

                {detail && (
                    <>
                        {request && (
                            <Block label="Kết quả">
                                <span className={`block text-sm font-semibold ${failed ? 'text-red-700' : 'text-green-700'}`}>{failed ? 'Không thực hiện được' : 'Đã thực hiện'}</span>
                                {request.error && <p className="text-sm text-midnight-indigo break-words mt-0.5">{request.error}</p>}
                            </Block>
                        )}
                        {changes.length > 0 && (
                            <Section title="Nội dung thay đổi">
                                {changes.map((c) => (
                                    <Row key={c.key} label={labelOf(c.key) || c.key}>
                                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 max-w-full">
                                            <span className="text-slate-blue font-normal break-words min-w-0">{auditFieldValue(c.before, c.key)}</span>
                                            <ArrowRight className="w-3.5 h-3.5 text-slate-blue shrink-0" aria-label="đổi thành" />
                                            <span className="break-words min-w-0">{auditFieldValue(c.after, c.key)}</span>
                                        </span>
                                    </Row>
                                ))}
                            </Section>
                        )}
                        {readable.length > 0 && (
                            <Section title="Thông tin kèm theo">
                                {readable.map((d) => <Row key={d.key} label={labelOf(d.key)}>{auditFieldValue(d.value, d.key)}</Row>)}
                            </Section>
                        )}
                        {target.length > 0 && (
                            <Section title="Đối tượng hiện tại">
                                {target.map((d) => <Row key={d.key} label={auditFieldLabel(d.key)}>{auditFieldValue(d.value, d.key)}</Row>)}
                            </Section>
                        )}
                        {!request && !changes.length && !readable.length && !target.length && !technical.length && !reasonShown && (
                            <p className="text-sm text-slate-blue">Hoạt động này không có nội dung nào khác được ghi lại.</p>
                        )}
                        <details className="border border-platinum-tint/70 rounded-xl">
                            <summary className="px-4 py-2.5 text-sm font-semibold text-slate-blue cursor-pointer">Thông tin kỹ thuật</summary>
                            <div className="divide-y divide-platinum-tint/40 border-t border-platinum-tint/50">
                                <Row label="Mã nhật ký">{log.id}</Row>
                                <Row label="Mã hành động">{log.actionType || log.action}</Row>
                                <Row label="Mã đối tượng">{log.entityId || EMPTY}</Row>
                                {request?.path && <Row label="Đường dẫn đã gọi">{[request.method, request.path].filter(Boolean).join(' ')}</Row>}
                                {request?.status && <Row label="Mã trả về">{request.status}</Row>}
                                {technical.map((d) => <Row key={d.key} label={d.key}>{auditFieldValue(d.value)}</Row>)}
                            </div>
                        </details>
                    </>
                )}
            </div>
        </SimpleModal>
    );
};

export default AuditLogDetailModal;
