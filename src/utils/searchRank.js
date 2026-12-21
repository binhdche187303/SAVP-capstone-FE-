// Tìm không dấu + xếp hạng: khớp đầu chuỗi > khớp đầu một từ > chứa ở giữa.
export const foldVi = (text) => String(text ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase();

export const rankByQuery = (items, query, labelOf = (item) => item.label) => {
    const q = foldVi(query).trim();
    if (!q) return items;
    const scored = [];
    items.forEach((item, index) => {
        const label = foldVi(labelOf(item));
        const at = label.indexOf(q);
        if (at < 0) return;
        const score = at === 0 ? 0 : /\s|\(|-/.test(label[at - 1]) ? 1 : 2;
        scored.push({ item, score, index });
    });
    return scored.sort((a, b) => a.score - b.score || a.index - b.index).map((s) => s.item);
};
