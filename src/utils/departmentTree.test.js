import { buildDepartmentTree, subtreeTotals, visibleRows } from './departmentTree';

const d = (id, name, parent, staff = 0, students = 0) => ({ id, name, departmentCode: id.toUpperCase(), parentDepartmentId: parent, staffCount: staff, studentCount: students });
const list = [
    d('bm-ktl', 'Bộ môn Kế toán', 'k-kt', 4),
    d('uel', 'Trường Đại học Kinh tế - Luật', null, 1),
    d('k-kt', 'Khoa Kế toán - Kiểm toán', 'uel', 10, 200),
    d('bm-kit', 'Bộ môn Kiểm toán', 'k-kt', 3),
    d('k-luat', 'Khoa Luật', 'uel', 5),
    d('ttnn', 'Trung tâm Ngoại ngữ', null, 2),
    d('mo-coi', 'Đơn vị cha đã xóa', 'khong-ton-tai'),
];
const names = (rows) => rows.map((r) => `${'-'.repeat(r.depth)}${r.dept.name}`);

test('dựng cây: bộ môn nằm trong khoa, khoa nằm trong trường; cha không tồn tại thì thành gốc; gốc có con lên đầu', () => {
    const tree = buildDepartmentTree(list);
    expect(tree.roots.map((r) => r.id)).toEqual(['uel', 'mo-coi', 'ttnn']);
    expect(tree.childrenOf.get('k-kt').map((c) => c.id)).toEqual(['bm-ktl', 'bm-kit']);
});

test('chỉ hiện con của đơn vị đang mở', () => {
    const tree = buildDepartmentTree(list);
    expect(names(visibleRows(tree, new Set()))).toEqual(['Trường Đại học Kinh tế - Luật', 'Đơn vị cha đã xóa', 'Trung tâm Ngoại ngữ']);
    expect(names(visibleRows(tree, new Set(['uel', 'k-kt'])))).toEqual([
        'Trường Đại học Kinh tế - Luật', '-Khoa Kế toán - Kiểm toán', '--Bộ môn Kế toán', '--Bộ môn Kiểm toán', '-Khoa Luật',
        'Đơn vị cha đã xóa', 'Trung tâm Ngoại ngữ',
    ]);
});

test('tìm kiếm (không dấu) hiện đơn vị khớp kèm các cấp trên của nó', () => {
    const tree = buildDepartmentTree(list);
    expect(names(visibleRows(tree, new Set(), 'kiem toan'))).toEqual([
        'Trường Đại học Kinh tế - Luật', '-Khoa Kế toán - Kiểm toán', '--Bộ môn Kiểm toán',
    ]);
    expect(names(visibleRows(tree, new Set(), 'TTNN'))).toEqual(['Trung tâm Ngoại ngữ']);
});

test('tổng cán bộ / SV cộng dồn cả cây con', () => {
    const totals = subtreeTotals(buildDepartmentTree(list));
    expect(totals.get('k-kt')).toEqual({ staff: 17, students: 200, descendants: 2 });
    expect(totals.get('uel')).toEqual({ staff: 23, students: 200, descendants: 4 });
    expect(totals.get('bm-kit')).toEqual({ staff: 3, students: 0, descendants: 0 });
});

test('dữ liệu lỗi có vòng lặp cha–con không treo trang', () => {
    const tree = buildDepartmentTree([d('a', 'A', 'b'), d('b', 'B', 'a'), d('c', 'C', 'c')]);
    expect(tree.roots.map((r) => r.id).sort()).toEqual(['a', 'b', 'c']);
    expect(visibleRows(tree, new Set(['a', 'b', 'c'])).length).toBeGreaterThanOrEqual(3);
    expect(() => subtreeTotals(tree)).not.toThrow();
});
