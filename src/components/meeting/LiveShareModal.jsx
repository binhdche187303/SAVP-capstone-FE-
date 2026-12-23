import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from '../common/ConfirmDialog';
import CopyField from '../common/CopyField';
import UserSearchPicker from '../common/UserSearchPicker';
import { createLiveShares, listLiveShares, revokeLiveShare } from '../../service/meetingLiveService';

const MAX_PEOPLE = 20;
const TZ = { timeZone: 'Asia/Ho_Chi_Minh' };
const time = (iso) => {
    const d = new Date(iso);
    return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, ...TZ })} ${d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', ...TZ })}`;
};
const linkOf = (token) => `${window.location.origin}/live/${token}`;

const COPY_LABEL = {
    link: ['Link của {{who}}', 'Chép link của {{who}}'],
    password: ['Mật khẩu của {{who}}', 'Chép mật khẩu của {{who}}'],
};

const CreatedShare = ({ share }) => {
    const { t } = useTranslation();
    const who = share.recipients.join(', ');
    const labels = (kind) => ({ label: t(COPY_LABEL[kind][0], { who }), copyLabel: t(COPY_LABEL[kind][1], { who }) });
    return (
        <div className="border border-emerald-200 bg-emerald-50/60 rounded-xl p-3 space-y-2">
            <p translate="no" className="text-xs font-semibold text-midnight-indigo break-words">{who}</p>
            <CopyField {...labels('link')} value={linkOf(share.token)} />
            {share.password && <CopyField {...labels('password')} value={share.password} />}
        </div>
    );
};

/** Hộp tạo và thu hồi link xem live. Người không có tài khoản: mỗi người một link và mật khẩu riêng. */
const LiveShareModal = ({ meetingId, canSharePassword, readOnly = false, onClose }) => {
    const { t } = useTranslation();
    const [kind, setKind] = useState('account');
    const [users, setUsers] = useState([]);
    const [names, setNames] = useState('');
    const [created, setCreated] = useState([]);
    const [shares, setShares] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [revoking, setRevoking] = useState(null);

    const messageOf = (e, fallback) => (e?.error?.code === 'LIVE_PARTNER_NOT_ALLOWED'
        ? t('Tài khoản đối tác không xem được trang này: {{names}}. Hãy nhờ quản trị nghiệp vụ tạo link kèm mật khẩu', { names: e.error.details?.names?.join(', ') })
        : e?.error?.message || fallback);

    const reload = useCallback(async () => {
        try {
            const res = await listLiveShares(meetingId);
            setShares(res.data || []);
        } catch (e) {
            setError(e?.error?.message || 'Không tải được danh sách link');
        }
    }, [meetingId]);
    useEffect(() => { reload(); }, [reload]);

    const nameList = names.split('\n').map((n) => n.trim()).filter(Boolean);
    const count = kind === 'account' ? users.length : nameList.length;
    const tooMany = kind === 'password' && count > MAX_PEOPLE;

    const create = async () => {
        setBusy(true);
        setError('');
        try {
            const res = await createLiveShares(meetingId, kind === 'account'
                ? { kind, userIds: users.map((u) => u.id) }
                : { kind, recipientNames: nameList });
            setCreated((list) => [...res.data, ...list]);
            setUsers([]);
            setNames('');
            await reload();
        } catch (e) {
            setError(messageOf(e, 'Không tạo được link'));
        } finally {
            setBusy(false);
        }
    };

    const revoke = async () => {
        const share = revoking;
        setRevoking(null);
        setError('');
        try {
            await revokeLiveShare(meetingId, share.id);
            setCreated((list) => list.filter((s) => s.id !== share.id));
            await reload();
        } catch (e) {
            setError(messageOf(e, 'Không thu hồi được link'));
        }
    };

    const title = readOnly ? 'Ai đã xem live' : 'Chia sẻ link xem live';
    const addUser = (u) => { if (u) setUsers((list) => (list.some((x) => x.id === u.id) ? list : [...list, u])); };
    const radio = (value, label) => (
        <label className="inline-flex items-center gap-2 min-h-10 text-sm text-midnight-indigo cursor-pointer">
            <input type="radio" name="live-share-kind" checked={kind === value} onChange={() => setKind(value)} /> {label}
        </label>
    );

    return createPortal(
        <div className="fixed inset-0 z-[9000] flex items-center justify-center p-4 bg-black/40">
            <div role="dialog" aria-modal="true" aria-label={title} className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] supports-[height:1dvh]:max-h-[90dvh] overflow-y-auto p-[16px] sm:p-[24px] space-y-3">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-midnight-indigo">{title}</h2>
                    <button type="button" onClick={onClose} aria-label="Đóng" className="shrink-0 min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg hover:bg-cloud-mist"><X className="w-4 h-4" /></button>
                </div>
                {!readOnly && <>
                <p className="text-xs text-slate-blue">Link tự hết hạn khi cuộc họp kết thúc.</p>

                {canSharePassword && (
                    <div className="flex flex-wrap gap-x-[16px]">
                        {radio('account', 'Người có tài khoản')}
                        {radio('password', 'Người không có tài khoản')}
                    </div>
                )}

                {kind === 'account' ? (
                    <div className="space-y-2">
                        <UserSearchPicker key={users.length} value={null} onChange={addUser} placeholder="Gõ tên, email hoặc mã" />
                        <div className="flex flex-wrap gap-2">
                            {users.map((u) => (
                                <span key={u.id} title={u.email} className="inline-flex items-center gap-1 pl-3 rounded-full bg-cloud-mist text-xs text-midnight-indigo">
                                    <span translate="no">{u.fullName}</span>
                                    <button type="button" aria-label={t('Bỏ {{who}}', { who: u.fullName })} onClick={() => setUsers((l) => l.filter((x) => x.id !== u.id))} className="shrink-0 w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-white"><X className="w-3.5 h-3.5" /></button>
                                </span>
                            ))}
                        </div>
                        <p className="text-xs text-slate-blue">Chỉ những người này đăng nhập mới xem được.</p>
                    </div>
                ) : (
                    <div className="space-y-1">
                        <label htmlFor="live-share-names" className="block text-xs font-semibold text-midnight-indigo">Tên người nhận, mỗi người một dòng</label>
                        <textarea id="live-share-names" data-typography-preserve rows={3} value={names} onChange={(e) => setNames(e.target.value)} className="w-full px-3 py-2 border border-platinum-tint rounded-xl text-base lg:text-sm focus:outline-none focus:border-action-blue" />
                        <p className={`text-xs ${tooMany ? 'text-red-700' : 'text-slate-blue'}`}>
                            {tooMany ? `Mỗi lần tối đa ${MAX_PEOPLE} người` : 'Mỗi người có link và mật khẩu riêng. Mỗi link chỉ một nơi xem: người mở sau sẽ thay người đang xem.'}
                        </p>
                    </div>
                )}

                </>}

                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                {!readOnly && <button type="button" onClick={create} disabled={busy || count === 0 || tooMany} className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-action-blue text-white text-sm font-bold disabled:opacity-50">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}Tạo link
                </button>}
                {readOnly && shares?.length === 0 && <p className="text-sm text-slate-blue">Cuộc họp này chưa có link nào</p>}

                {created.length > 0 && (
                    <section className="space-y-2">
                        <p className="text-xs font-semibold text-amber-700">
                            {created.some((s) => s.password) ? 'Link và mật khẩu chỉ hiện một lần. Nên gửi mật khẩu qua kênh khác.' : 'Link chỉ hiện một lần. Chép lại trước khi đóng.'}
                        </p>
                        {created.map((s) => <CreatedShare key={s.id} share={s} />)}
                    </section>
                )}

                {shares?.length > 0 && (
                    <section className="space-y-2">
                        <h3 className="text-xs font-bold text-midnight-indigo">Link đã tạo</h3>
                        <ul className="divide-y divide-platinum-tint border border-platinum-tint rounded-xl">
                            {shares.map((s) => {
                                const who = s.recipients.join(', ');
                                return (
                                    <li key={s.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                                        <div className="min-w-0">
                                            <p translate="no" className="font-semibold text-midnight-indigo break-words">{who}</p>
                                            <p translate="no" className="text-slate-blue">
                                                {t(s.kind === 'password' ? 'Link kèm mật khẩu, {{who}} tạo lúc {{time}}' : 'Link cho tài khoản, {{who}} tạo lúc {{time}}', { who: s.createdByName || t('không rõ'), time: time(s.createdAt) })}
                                            </p>
                                            {s.viewers.length === 0 && <p className="text-slate-blue">Chưa ai xem</p>}
                                            {s.viewers.map((v) => (
                                                <p key={`${v.name}-${v.firstSeenAt}`} translate="no" className="text-slate-blue">{t('{{who}} xem từ {{from}} đến {{to}}', { who: v.name || t('Không rõ tên'), from: time(v.firstSeenAt), to: time(v.lastSeenAt) })}</p>
                                            ))}
                                        </div>
                                        {s.revokedAt
                                            ? <span className="shrink-0 text-slate-blue">Đã thu hồi</span>
                                            : !readOnly && <button type="button" onClick={() => setRevoking(s)} aria-label={t('Thu hồi link của {{who}}', { who })} className="shrink-0 px-3 min-h-10 rounded-lg border border-red-200 bg-red-50 text-red-600 font-semibold hover:bg-red-100">Thu hồi</button>}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}
            </div>
            <ConfirmDialog isOpen={Boolean(revoking)} confirmLabel="Thu hồi" onConfirm={revoke} onCancel={() => setRevoking(null)}
                message={revoking ? t('Thu hồi link của {{who}}? Người đang xem sẽ bị dừng ngay.', { who: revoking.recipients.join(', ') }) : ''} />
        </div>,
        document.body,
    );
};

export default LiveShareModal;
