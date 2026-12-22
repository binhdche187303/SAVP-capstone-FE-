import { useEffect, useState } from 'react';
import SimpleModal from './SimpleModal';

/** Ô checkbox chọn tất cả (có trạng thái nửa chọn). */
export const SelectAllCheckbox = ({ selection, label = 'Chọn tất cả trên trang' }) => (
    <input type="checkbox" aria-label={label} checked={selection.allSelected}
        disabled={selection.selectableCount === 0}
        ref={(el) => { if (el) el.indeterminate = selection.someSelected; }}
        onChange={selection.toggleAll} className="h-4 w-4 cursor-pointer accent-action-blue disabled:cursor-not-allowed" />
);

/** Ô checkbox của 1 dòng. */
export const RowCheckbox = ({ selection, row, label }) => (
    <input type="checkbox" aria-label={label} checked={selection.isSelected(row)}
        onChange={() => selection.toggle(row)} onClick={(e) => e.stopPropagation()}
        className="h-4 w-4 cursor-pointer accent-action-blue" />
);

/** Thanh thao tác khi đã chọn ≥1 dòng. children: các nút (dùng BulkButton). */
export const BulkActionBar = ({ selection, noun = 'mục', children }) => {
    if (!selection.selectedCount) return null;
    return (
        <div role="toolbar" aria-label={`Thao tác với ${noun} đã chọn`} className="flex flex-wrap items-center gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-2.5 text-sm">
            <span className="font-bold text-midnight-indigo">Đã chọn {selection.selectedCount} {noun}</span>
            <span className="text-slate-300">|</span>
            {children}
            <button type="button" onClick={selection.clear} className="ml-auto text-xs font-semibold text-slate-blue hover:text-midnight-indigo">Bỏ chọn</button>
        </div>
    );
};

export const BulkButton = ({ icon: Icon, children, danger = false, ...props }) => (
    <button type="button" {...props}
        className={`inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 font-semibold disabled:opacity-50 ${danger ? 'border-red-200 text-red-700 hover:bg-red-50' : 'border-platinum-tint text-midnight-indigo hover:bg-cloud-mist'}`}>
        {Icon && <Icon size={15} />} {children}
    </button>
);

/**
 * Popup xác nhận thao tác hàng loạt: liệt kê mục, (tuỳ chọn) lý do chung, tiến độ khi chạy.
 * onConfirm(reason) do trang gọi runBulk; progress = số đã xử lý.
 */
export const BulkConfirmModal = ({ open, title, items = [], itemLabel = (x) => x, note, reasonLabel, reasonRequired = false,
    danger = false, busy = false, progress = 0, onConfirm, onClose }) => {
    const [reason, setReason] = useState('');
    useEffect(() => { if (open) setReason(''); }, [open]);
    if (!open) return null;
    const blocked = busy || (reasonRequired && !reason.trim());
    return (
        <SimpleModal isOpen size="sm" title={title} onClose={() => { if (!busy) onClose(); }}
            footer={<>
                <button type="button" className="rounded-xl border border-platinum-tint px-4 py-2" disabled={busy} onClick={onClose}>Hủy</button>
                <button type="button" disabled={blocked} onClick={() => onConfirm(reason.trim())}
                    className={`rounded-xl px-4 py-2 font-semibold text-white disabled:opacity-50 ${danger ? 'bg-red-700' : 'bg-midnight-indigo'}`}>
                    {busy ? `Đang xử lý ${progress}/${items.length}…` : 'Xác nhận'}
                </button>
            </>}>
            <div className="space-y-3 text-sm">
                {note && <p>{note}</p>}
                <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-platinum-tint p-2">
                    {items.map((x, i) => (
                        <li key={i} className="rounded-md bg-cloud-mist px-2 py-0.5 text-xs font-semibold text-midnight-indigo">{itemLabel(x)}</li>
                    ))}
                </ul>
                {reasonLabel && (
                    <label className="block font-semibold">{reasonLabel}{reasonRequired ? ' *' : ''}
                        <textarea maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-xl border border-platinum-tint p-2 font-normal" />
                    </label>
                )}
            </div>
        </SimpleModal>
    );
};

/** Gom kết quả runBulk thành 1 câu thông báo. */
export const bulkResultMessage = (verb, total, { ok, failed }, label = (x) => x) => {
    if (!failed.length) return { type: 'success', text: `Đã ${verb} ${ok} mục.` };
    const detail = failed.slice(0, 2).map((f) => `${label(f.item)}: ${f.message}`).join('; ');
    return { type: 'warning', text: `Đã ${verb} ${ok}/${total} mục. ${failed.length} mục lỗi — ${detail}` };
};
