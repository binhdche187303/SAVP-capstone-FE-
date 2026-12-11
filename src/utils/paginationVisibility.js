const knownNumber = value => {
    if (value === undefined || value === null || value === '' || typeof value === 'boolean') return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
};

// A partial last page still needs navigation back. For cursor APIs, keep controls
// once the reader has left page one even when there is no following page.
export function hasMultiplePages({ totalPages, totalItems, pageSize, currentPage = 1, hasNextPage } = {}) {
    if (hasNextPage === true) return true;
    const pages = knownNumber(totalPages);
    if (pages !== null) return pages > 1;
    const total = knownNumber(totalItems);
    const size = knownNumber(pageSize);
    if (total !== null && size > 0) return total > size;
    return Number(currentPage) > 1 || hasNextPage === true;
}
