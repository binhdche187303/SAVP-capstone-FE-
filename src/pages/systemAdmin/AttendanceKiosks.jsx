import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, ScanFace } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import CopyField from '../../components/common/CopyField';
import LoadingState from '../../components/common/LoadingState';
import PageHeading from '../../components/common/PageHeading';
import PaginatedCollection from '../../components/common/PaginatedCollection';
import ResponsiveTable from '../../components/common/ResponsiveTable';
import SearchSelect from '../../components/common/SearchSelect';
import SimpleModal from '../../components/common/SimpleModal';
import EventSnapshotModal from '../../components/security/EventSnapshotModal';
import useAuthImage from '../../hooks/useAuthImage';
import { createKiosk, kioskScanPhotoPath, listKiosks, listKioskScans, removeKiosk, renewKiosk, revokeKiosk, updateKiosk } from '../../service/attendanceKioskService';
import { getRooms } from '../../service/businessAdminServices';

const REFRESH_MS = 30000;
/** Máy đang mở trang báo về mỗi phút; im quá mức này là đã tắt hoặc mất mạng. */
const ONLINE_MS = 3 * 60 * 1000;
const TZ = { timeZone: 'Asia/Ho_Chi_Minh' };
const hm = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, ...TZ });
const dm = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', ...TZ });
const today = () => new Date().toLocaleDateString('en-CA', TZ); // yyyy-mm-dd
const messageOf = (e, fallback) => e?.error?.message || fallback;
const ACTION = 'inline-flex items-center gap-1.5 px-3 min-h-10 xl:min-h-8 rounded-lg text-xs font-semibold border border-platinum-tint text-midnight-indigo hover:bg-cloud-mist';
const PRIMARY = 'inline-flex items-center justify-center gap-2 px-[16px] min-h-10 rounded-xl bg-action-blue text-white text-sm font-semibold disabled:opacity-50';

/** Danh sách phòng đủ mọi trang (API trả tối đa 100 phòng mỗi trang). */
const loadRooms = async () => {
    const rooms = [];
    for (let page = 1, last = 1; page <= last; page++) {
        const res = await getRooms({ page, limit: 100 });
        rooms.push(...(res.data || []));
        last = res.meta?.totalPages || 1;
    }
    return rooms.map((r) => ({ value: r.roomId, label: r.roomName }));
};

const KioskStatus = ({ kiosk }) => {
    const { t } = useTranslation();
    if (kiosk.revokedAt) return <span className="text-slate-blue">Đã thu hồi</span>;
    if (!kiosk.paired) return <span className="text-amber-700">Chưa mở trên máy nào</span>;
    if (Date.now() - new Date(kiosk.lastSeenAt).getTime() < ONLINE_MS) return <span className="font-semibold text-green-700">Đang hoạt động</span>;
    return <span translate="no" className="text-red-700">{t('Tắt từ {{time}}', { time: `${hm(kiosk.lastSeenAt)} ${dm(kiosk.lastSeenAt)}` })}</span>;
};

/** Thêm máy (kiosk = null) hoặc sửa máy đang có. */
const KioskForm = ({ kiosk, onSaved, onClose }) => {
    const { t } = useTranslation();
    const [name, setName] = useState(kiosk?.name || '');
    const [roomId, setRoomId] = useState(kiosk?.roomId || '');
    const [note, setNote] = useState(kiosk?.note || '');
    const [rooms, setRooms] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        let alive = true;
        loadRooms().then((list) => alive && setRooms(list)).catch(() => alive && setError('Không tải được danh sách phòng'));
        return () => { alive = false; };
    }, []);

    const save = async () => {
        setBusy(true);
        setError('');
        const body = { name: name.trim(), roomId, note: note.trim() };
        try {
            if (kiosk) { await updateKiosk(kiosk.id, body); onSaved(null); }
            else onSaved((await createKiosk(body)).data);
        } catch (e) {
            setError(messageOf(e, 'Không lưu được. Thử lại sau'));
            setBusy(false);
        }
    };
    return (
        <SimpleModal isOpen size="sm" title={kiosk ? 'Sửa máy' : 'Thêm máy'} onClose={onClose} footer={(
            <button type="button" onClick={save} disabled={busy || !roomId || !name.trim()} className={PRIMARY}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}{kiosk ? 'Lưu' : 'Tạo link'}
            </button>
        )}>
            {/* Ô ghi chú co lại nhường chỗ khi mở danh sách phòng: hộp không đổi chiều cao làm trượt nút đang bấm. */}
            <div className="flex flex-col gap-3 h-[490px]">
                <div className="space-y-1">
                    <label htmlFor="kiosk-name" className="block text-xs font-semibold text-midnight-indigo">Tên máy</label>
                    <input id="kiosk-name" value={name} maxLength={80} placeholder="Ví dụ: C43AT phòng họp A107" onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 border border-platinum-tint rounded-xl text-base lg:text-sm" />
                </div>
                <div className="space-y-1">
                    <label htmlFor="kiosk-room" className="block text-xs font-semibold text-midnight-indigo">Phòng đặt máy</label>
                    <SearchSelect id="kiosk-room" value={roomId} options={rooms} onChange={setRoomId} placeholder="Chọn phòng" inlineList />
                </div>
                <div className="flex-1 min-h-0 flex flex-col gap-1">
                    <label htmlFor="kiosk-note" className="block text-xs font-semibold text-midnight-indigo">Ghi chú (không bắt buộc)</label>
                    <textarea id="kiosk-note" value={note} maxLength={300} placeholder={t('Ví dụ: webcam Logitech C930e, vị trí đặt máy, người phụ trách')} onChange={(e) => setNote(e.target.value)} className="flex-1 min-h-0 w-full px-3 py-2 border border-platinum-tint rounded-xl text-base lg:text-sm resize-none" />
                </div>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            </div>
        </SimpleModal>
    );
};

const LinkModal = ({ created, onClose }) => {
    const { t } = useTranslation();
    const who = created.name;
    return (
        <SimpleModal isOpen size="sm" title="Link máy điểm danh" onClose={onClose}>
            <div className="space-y-3">
                <p translate="no" className="text-sm font-semibold text-midnight-indigo break-words">{who}</p>
                <CopyField label={t('Link của {{who}}', { who })} copyLabel={t('Chép link của {{who}}', { who })} value={`${window.location.origin}/kiosk/${created.token}`} />
                <div className="space-y-1">
                    <p className="text-xs text-slate-blue">Hoặc gõ địa chỉ này vào Chrome trên máy điểm danh:</p>
                    <p translate="no" className="rounded-xl bg-cloud-mist px-3 py-2 text-lg font-mono font-bold text-midnight-indigo break-all">{`${window.location.host}/kiosk/${created.token}`}</p>
                </div>
                <p className="text-xs font-semibold text-amber-700">Link chỉ hiện một lần. Chép lại trước khi đóng.</p>
                <p className="text-xs text-slate-blue">Mở link này bằng Chrome trên máy đặt ở phòng họp. Link chỉ chạy trên máy đầu tiên mở nó, nên đừng mở thử ở máy khác.</p>
            </div>
        </SimpleModal>
    );
};

const scoreText = (score) => `${Number((score * 100).toFixed(1))}%`;

const ScanPhoto = ({ scan, onOpen }) => {
    const { t } = useTranslation();
    const { src, error } = useAuthImage(scan.hasPhoto ? kioskScanPhotoPath(scan.id) : null);
    const box = 'shrink-0 w-14 h-14 rounded-lg overflow-hidden bg-cloud-mist';
    if (!scan.hasPhoto || error) return <span className={`${box} grid place-items-center text-center text-[11px] leading-tight text-slate-blue`}>{scan.hasPhoto ? 'Không tải được ảnh' : 'Ảnh đã xóa'}</span>;
    return (
        <button type="button" onClick={onOpen} className={`${box} cursor-zoom-in hover:ring-2 hover:ring-action-blue`}>
            {src && <img src={src} alt={t('Ảnh lúc quét của {{who}}', { who: scan.fullName })} className="w-full h-full object-cover" />}
        </button>
    );
};

const ScansModal = ({ kiosk, onClose }) => {
    const [date, setDate] = useState(today);
    const [scans, setScans] = useState(null);
    const [error, setError] = useState('');
    const [openId, setOpenId] = useState(null);
    const [viewing, setViewing] = useState(null);
    const photos = useMemo(() => (scans || []).filter((s) => s.hasPhoto), [scans]);
    const photoIds = useMemo(() => photos.map((s) => s.id), [photos]);
    useEffect(() => {
        if (!date) return undefined;
        let alive = true;
        setScans(null);
        setError('');
        listKioskScans(kiosk.id, date)
            .then((res) => alive && setScans(res.data || []))
            .catch((e) => alive && setError(messageOf(e, 'Không tải được lượt quét')));
        return () => { alive = false; };
    }, [kiosk.id, date]);
    return (
        <SimpleModal isOpen size="xl" title="Lượt quét" onClose={onClose}>
            <div className="-mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
                <p translate="no" className="min-w-0 text-sm font-semibold text-midnight-indigo break-words">{[kiosk.name, kiosk.roomName].filter(Boolean).join(' • ')}</p>
                <div className="flex items-center gap-2">
                    <label htmlFor="kiosk-scan-date" className="text-xs font-semibold text-midnight-indigo">Ngày</label>
                    <input id="kiosk-scan-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className="h-10 px-3 border border-platinum-tint rounded-xl text-base lg:text-sm" />
                </div>
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {!scans && !error && date && <LoadingState />}
            {scans?.length === 0 && <p className="text-sm text-slate-blue">Không có lượt điểm danh nào</p>}
            {scans?.length > 0 && (
                <div className="border border-platinum-tint rounded-xl overflow-hidden">
                    <PaginatedCollection forceStandard items={scans} initialPageSize={20} itemLabel="lượt quét">
                        {(rows) => (
                            <ResponsiveTable forceStandard className="w-full text-sm">
                                <colgroup><col style={{ width: '32%' }} /><col style={{ width: '46%' }} /><col style={{ width: '11%' }} /><col style={{ width: '11%' }} /></colgroup>
                                <thead className="bg-cloud-mist text-xs text-slate-blue">
                                    <tr>{['Họ tên', 'Cuộc họp', 'Thời gian', 'Độ khớp'].map((h) => <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>)}</tr>
                                </thead>
                                <tbody className="divide-y divide-platinum-tint">
                                    {rows.map((s) => (
                                        <tr key={s.id}>
                                            <td className="px-3 py-1.5">
                                                <div className="flex items-center gap-3">
                                                    <ScanPhoto scan={s} onOpen={() => { setViewing(s); setOpenId(s.id); }} />
                                                    <span translate="no" className="font-semibold text-midnight-indigo break-words">{s.fullName}</span>
                                                </div>
                                            </td>
                                            <td translate="no" className="px-3 py-1.5 text-slate-blue break-words">{s.meetingTitle}</td>
                                            <td className="px-3 py-1.5 tabular-nums">{hm(s.scannedAt)}</td>
                                            <td className="px-3 py-1.5 tabular-nums">{scoreText(s.score)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </ResponsiveTable>
                        )}
                    </PaginatedCollection>
                </div>
            )}
            <EventSnapshotModal isOpen={Boolean(openId)} eventId={openId} eventIds={photoIds} onClose={() => setOpenId(null)} onIndexChange={(i) => setViewing(photos[i])}
                details={viewing ? [
                    { label: 'Họ tên', value: <span translate="no">{viewing.fullName}</span> },
                    { label: 'Cuộc họp', value: <span translate="no">{viewing.meetingTitle}</span> },
                    { label: 'Thời gian', value: `${hm(viewing.scannedAt)} ${dm(viewing.scannedAt)}` },
                    { label: 'Độ khớp', value: scoreText(viewing.score) },
                ] : null} />
        </SimpleModal>
    );
};

const CONFIRM = {
    renew: { label: 'Tạo lại', text: 'Tạo lại link cho {{who}}? Link và máy đang dùng sẽ ngừng hoạt động ngay.' },
    revoke: { label: 'Thu hồi', text: 'Thu hồi {{who}}? Máy này sẽ không điểm danh được nữa.' },
    remove: { label: 'Xóa', text: 'Xóa {{who}} khỏi danh sách? Máy ngừng hoạt động ngay. Lịch sử điểm danh và ảnh đã quét vẫn được giữ.' },
};

/** Quản trị hệ thống quản lý các màn hình điểm danh đặt tại phòng họp. */
const AttendanceKiosks = () => {
    const { t } = useTranslation();
    const [kiosks, setKiosks] = useState(null);
    const [error, setError] = useState('');
    const [dialog, setDialog] = useState(null); // { type: 'form' | 'link' | 'scans', kiosk?, created? }
    const [confirm, setConfirm] = useState(null); // { type: 'renew' | 'revoke' | 'remove', kiosk }

    const load = useCallback(async () => {
        try {
            const res = await listKiosks();
            setKiosks(res.data || []);
            setError('');
        } catch (e) { setError(messageOf(e, 'Không tải được danh sách máy')); }
    }, []);
    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => clearInterval(timer);
    }, [load]);

    const saved = (created) => { setDialog(created ? { type: 'link', created } : null); load(); };
    const confirmed = async () => {
        const { type, kiosk } = confirm;
        setConfirm(null);
        try {
            if (type === 'renew') saved({ name: kiosk.name, token: (await renewKiosk(kiosk.id)).data.token });
            else { await (type === 'remove' ? removeKiosk : revokeKiosk)(kiosk.id); load(); }
        } catch (e) { setError(messageOf(e, 'Không lưu được. Thử lại sau')); }
    };
    const ask = CONFIRM[confirm?.type];
    const confirmText = ask && t(ask.text, { who: confirm.kiosk.name });

    return (
        <div data-page-surface="wide" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <PageHeading badge="Phòng họp" icon={<ScanFace />}>Máy điểm danh</PageHeading>
                <button type="button" onClick={() => setDialog({ type: 'form' })} className={PRIMARY}><Plus className="w-4 h-4" aria-hidden="true" /> Thêm máy</button>
            </div>
            <p className="text-sm text-slate-blue">Đặt màn hình có webcam ở phòng họp để người dự tự điểm danh bằng khuôn mặt.</p>
            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-[16px] py-3">{error}</p>}
            {!kiosks && !error && <LoadingState />}
            {kiosks?.length === 0 && <p className="bg-white border border-platinum-tint rounded-2xl px-[20px] py-10 text-center text-sm text-slate-blue">Chưa có máy nào</p>}
            {kiosks?.length > 0 && (
                <div className="bg-white border border-platinum-tint rounded-2xl overflow-hidden">
                    <ResponsiveTable className="w-full text-sm">
                        <colgroup><col style={{ width: '30%' }} /><col style={{ width: '18%' }} /><col style={{ width: '16%' }} /><col style={{ width: '36%' }} /></colgroup>
                        <thead className="bg-cloud-mist text-xs text-slate-blue">
                            <tr>{['Máy', 'Phòng', 'Trạng thái', 'Thao tác'].map((h) => <th key={h} className="px-4 py-3 text-left font-semibold">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-platinum-tint">
                            {kiosks.map((k) => (
                                <tr key={k.id}>
                                    <td className="px-4 py-3"><span translate="no" className="font-semibold text-midnight-indigo break-words">{k.name}</span>
                                        {k.note?.split('\n').map((line, i) => <span key={i} translate="no" className="block mt-0.5 text-xs text-slate-blue break-words">{line}</span>)}
                                    </td>
                                    <td className="px-4 py-3">{k.roomName ? <span translate="no">{k.roomName}</span> : 'Chưa gắn phòng'}</td>
                                    <td className="px-4 py-3"><KioskStatus kiosk={k} /></td>
                                    <td className="px-4 py-3">
                                        <div className="flex flex-wrap gap-2">
                                            <button type="button" onClick={() => setDialog({ type: 'scans', kiosk: k })} className={ACTION}>Lượt quét</button>
                                            {!k.revokedAt && <>
                                                <button type="button" onClick={() => setDialog({ type: 'form', kiosk: k })} className={ACTION}>Sửa</button>
                                                <button type="button" onClick={() => setConfirm({ type: 'renew', kiosk: k })} className={ACTION}>Tạo lại link</button>
                                                <button type="button" onClick={() => setConfirm({ type: 'revoke', kiosk: k })} className={`${ACTION} text-red-700`}>Thu hồi</button>
                                            </>}
                                            <button type="button" onClick={() => setConfirm({ type: 'remove', kiosk: k })} className={`${ACTION} text-red-700`}>Xóa</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </ResponsiveTable>
                </div>
            )}
            {dialog?.type === 'form' && <KioskForm kiosk={dialog.kiosk} onSaved={saved} onClose={() => setDialog(null)} />}
            {dialog?.type === 'link' && <LinkModal created={dialog.created} onClose={() => setDialog(null)} />}
            {dialog?.type === 'scans' && <ScansModal kiosk={dialog.kiosk} onClose={() => setDialog(null)} />}
            <ConfirmDialog isOpen={Boolean(confirm)} message={confirmText || ''} confirmLabel={ask?.label} onConfirm={confirmed} onCancel={() => setConfirm(null)} />
        </div>
    );
};

export default AttendanceKiosks;
