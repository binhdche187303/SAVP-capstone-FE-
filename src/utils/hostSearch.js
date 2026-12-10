export const normalizeHostSearch = (value) => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().trim().replace(/\s+/g, ' ');

export const hostMatchRank = (host, query) => {
    const term = normalizeHostSearch(query);
    const name = normalizeHostSearch(host.fullName);
    if (!term) return 3;
    if (name.startsWith(term)) return 0;
    if (name.includes(term)) return 1;
    return normalizeHostSearch(host.departmentName).includes(term) ? 2 : 3;
};

export const filterHosts = (hosts, query) => hosts
    .filter(host => hostMatchRank(host, query) < 3)
    .sort((a, b) => hostMatchRank(a, query) - hostMatchRank(b, query)
        || a.fullName.localeCompare(b.fullName, 'vi'));
