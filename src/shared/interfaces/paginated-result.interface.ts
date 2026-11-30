export interface PaginationMeta { page: number; limit: number; total: number; pages: number; }
export interface PaginatedResult<T> { items: T[]; meta: PaginationMeta; }
