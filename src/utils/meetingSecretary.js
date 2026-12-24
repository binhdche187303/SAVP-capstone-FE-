/** Tên mọi thư ký của cuộc họp: người chính (dto.secretary) và người có vai trò note_taker trong danh sách dự. */
export const secretaryNamesOf = (dto) => {
    const names = [
        dto?.secretary?.fullName,
        ...(dto?.participants || [])
            .filter((p) => (p.participantRole || p.participant_role) === 'note_taker' && (p.userId || p.user_id) !== dto?.secretary?.id)
            .map((p) => p.fullName || p.full_name),
    ].filter(Boolean);
    return names.length ? names.join(', ') : null;
};
