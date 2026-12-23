export function parsePagination(query = {}, defaultLimit = 25) {
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit || defaultLimit)));
  return { page, limit, skip: (page - 1) * limit };
}

export function formatPaginated(items, total, page, limit) {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
