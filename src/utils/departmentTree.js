// Cây phòng ban (parentDepartmentId, đồng bộ từ UEL ma_phong_ban_cha): Trường → Khoa → Bộ môn…
// Hàm thuần, không phụ thuộc React — dùng cho bảng phòng ban dạng cây.

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi', { sensitivity: 'base' });

/**
 * Dựng cây từ danh sách phẳng. Đơn vị có cha không nằm trong danh sách (hoặc cha là chính nó) được coi là gốc.
 * Có vòng lặp cha–con trong dữ liệu thì cắt ở chỗ lặp lại, các đơn vị trong vòng vẫn hiện ở gốc.
 * @returns {{ roots: object[], childrenOf: Map<string, object[]>, byId: Map<string, object> }}
 */
export function buildDepartmentTree(departments = []) {
    const byId = new Map(departments.map((d) => [d.id, d]));
    const childrenOf = new Map();
    const roots = [];
    const parentOf = (d) => (d.parentDepartmentId && d.parentDepartmentId !== d.id && byId.has(d.parentDepartmentId) ? d.parentDepartmentId : null);
    // Đơn vị nằm trong vòng lặp cha–con: đi lên mà gặp lại chính nó.
    const inCycle = (d) => {
        const seen = new Set([d.id]);
        for (let p = parentOf(d); p; p = parentOf(byId.get(p))) {
            if (seen.has(p)) return true;
            seen.add(p);
        }
        return false;
    };
    departments.forEach((d) => {
        const p = parentOf(d);
        if (!p || inCycle(d)) { roots.push(d); return; }
        if (!childrenOf.has(p)) childrenOf.set(p, []);
        childrenOf.get(p).push(d);
    });
    // Gốc có đơn vị con (vd Trường Đại học Kinh tế - Luật) lên đầu cho dễ thấy; đơn vị lẻ (UEL để trống cha) xếp sau.
    roots.sort((a, b) => (childrenOf.has(b.id) - childrenOf.has(a.id)) || byName(a, b));
    childrenOf.forEach((list) => list.sort(byName));
    return { roots, childrenOf, byId };
}

/** Tổng cán bộ / SV của từng đơn vị cộng cả cây con: Map id → { staff, students, descendants }. */
export function subtreeTotals({ roots, childrenOf }) {
    const totals = new Map();
    const visit = (d, guard) => {
        if (guard.has(d.id)) return { staff: 0, students: 0, descendants: 0 };
        guard.add(d.id);
        const t = { staff: d.staffCount || 0, students: d.studentCount || 0, descendants: 0 };
        (childrenOf.get(d.id) || []).forEach((c) => {
            const ct = visit(c, guard);
            t.staff += ct.staff;
            t.students += ct.students;
            t.descendants += 1 + ct.descendants;
        });
        totals.set(d.id, t);
        return t;
    };
    roots.forEach((r) => visit(r, new Set()));
    return totals;
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

/**
 * Các dòng đang hiện theo thứ tự cây: [{ dept, depth, hasChildren, expanded }].
 * - Không tìm kiếm: hiện con của đơn vị đang mở (`expanded`).
 * - Có tìm kiếm (tên hoặc mã, không phân biệt dấu): hiện đơn vị khớp + toàn bộ cấp trên của nó (tự mở),
 *   để biết đơn vị đó nằm ở đâu trong cây.
 */
export function visibleRows(tree, expanded, search = '', codeOf = (d) => d.departmentCode) {
    const { roots, childrenOf } = tree;
    const q = norm(search);
    let keep = null;
    if (q) {
        keep = new Set();
        const mark = (d, ancestors) => {
            const hit = norm(d.name).includes(q) || norm(codeOf(d)).includes(q);
            let any = hit;
            (childrenOf.get(d.id) || []).forEach((c) => { if (!ancestors.has(c.id) && mark(c, new Set([...ancestors, d.id]))) any = true; });
            if (any) keep.add(d.id);
            return any;
        };
        roots.forEach((r) => mark(r, new Set()));
    }
    const rows = [];
    const walk = (d, depth, guard) => {
        if (guard.has(d.id) || (keep && !keep.has(d.id))) return;
        const kids = (childrenOf.get(d.id) || []).filter((c) => !keep || keep.has(c.id));
        const isOpen = keep ? true : expanded.has(d.id);
        rows.push({ dept: d, depth, hasChildren: (childrenOf.get(d.id) || []).length > 0, expanded: isOpen && kids.length > 0 });
        if (isOpen) kids.forEach((c) => walk(c, depth + 1, new Set([...guard, d.id])));
    };
    roots.forEach((r) => walk(r, 0, new Set()));
    return rows;
}
