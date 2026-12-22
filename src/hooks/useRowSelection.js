import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * Chọn nhiều dòng trong bảng (trang đang xem).
 * - rows: danh sách dòng hiện có; isSelectable(row) lọc dòng được chọn.
 * - resetKey: đổi (vd bộ lọc/trang) ⇒ bỏ chọn hết. Tải lại dữ liệu ⇒ chỉ giữ dòng còn trên trang.
 */
export default function useRowSelection(rows, { isSelectable = () => true, getId = (r) => r.id, resetKey } = {}) {
    const [selectedIds, setSelectedIds] = useState(() => new Set());

    useEffect(() => { setSelectedIds(new Set()); }, [resetKey]);
    useEffect(() => {
        setSelectedIds((prev) => {
            if (!prev.size) return prev;
            const present = new Set((rows || []).map(getId));
            const next = new Set([...prev].filter((id) => present.has(id)));
            return next.size === prev.size ? prev : next;
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rows]);

    const selectable = useMemo(() => (rows || []).filter(isSelectable), [rows, isSelectable]);
    const selectedRows = useMemo(() => (rows || []).filter((r) => selectedIds.has(getId(r))), [rows, selectedIds, getId]);
    const allSelected = selectable.length > 0 && selectable.every((r) => selectedIds.has(getId(r)));
    const someSelected = selectedRows.length > 0 && !allSelected;

    const isSelected = useCallback((row) => selectedIds.has(getId(row)), [selectedIds, getId]);
    const toggle = useCallback((row) => setSelectedIds((prev) => {
        const next = new Set(prev);
        const id = getId(row);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    }), [getId]);
    const toggleAll = useCallback(() => {
        setSelectedIds(allSelected ? new Set() : new Set(selectable.map(getId)));
    }, [allSelected, selectable, getId]);
    const clear = useCallback(() => setSelectedIds(new Set()), []);
    const keepOnly = useCallback((ids) => setSelectedIds(new Set(ids)), []);

    return { selectedRows, selectedCount: selectedRows.length, selectableCount: selectable.length, allSelected, someSelected, isSelected, toggle, toggleAll, clear, keepOnly };
}
