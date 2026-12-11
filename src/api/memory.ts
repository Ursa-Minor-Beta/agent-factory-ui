import { api } from './client';
import type { MemorySchema, MemoryRecord, MemorySchemaField, MemorySearchResult } from '../types';

export interface MemoryExport {
  collection: string;
  exportedAt: string;
  total: number;
  records: MemoryRecord[];
}

// Schema DTOs
export interface CreateMemorySchemaInput {
  name: string;
  description?: string;
  fields: MemorySchemaField[];
  enableEmbeddings?: boolean;
  embeddingField?: string;
  workspaceId?: string | null;
}

export interface UpdateMemorySchemaInput {
  name?: string;
  description?: string;
  fields?: MemorySchemaField[];
  enableEmbeddings?: boolean;
  embeddingField?: string;
  workspaceId?: string | null;
}

// Record DTOs - user fields are sent flat at root level (not nested under data)
export type CreateMemoryRecordInput = Record<string, unknown>;
export type UpdateMemoryRecordInput = Record<string, unknown>;

// Search options
export interface MemorySearchOptions {
  query?: string;
  filters?: Record<string, unknown>;
  tags?: string[];
  minImportance?: number;
  sort?: {
    field: string;
    direction: 'asc' | 'desc';
  };
  limit?: number;
  offset?: number;
}

// List options for schemas
export type SchemasSortBy = 'name' | 'createdAt' | 'updatedAt';

export interface ListSchemasOptions {
  limit?: number; // backend max 100
  offset?: number;
  name?: string; // Contains, case-insensitive
  description?: string; // Contains, case-insensitive
  sortBy?: SchemasSortBy;
  sortOrder?: 'asc' | 'desc';
  workspaceId?: string | null; // string = specific workspace, null = global only, undefined = all
}

// List options for records
export interface ListRecordsOptions {
  limit?: number;
  offset?: number;
  sortField?: string; // 'createdAt', 'updatedAt' or a schema field name
  sortDirection?: 'asc' | 'desc';
  field?: string; // Schema field to search in (used with value)
  value?: string; // Text the field must contain, case-insensitive
}

// Paginated records response
export interface ListRecordsResponse {
  records: MemoryRecord[];
  total: number;
}

export const memoryApi = {
  // Schema operations
  listSchemas: (options?: ListSchemasOptions) => {
    const params = new URLSearchParams();
    if (options?.limit) params.append('limit', String(options.limit));
    if (options?.offset) params.append('offset', String(options.offset));
    if (options?.name) params.append('name', options.name);
    if (options?.description) params.append('description', options.description);
    if (options?.sortBy) params.append('sortBy', options.sortBy);
    if (options?.sortOrder) params.append('sortOrder', options.sortOrder);
    if (options?.workspaceId !== undefined) {
      params.append('workspaceId', options.workspaceId === null ? 'null' : options.workspaceId);
    }
    const query = params.toString();
    return api.get<MemorySchema[]>(`/api/memory/schemas${query ? `?${query}` : ''}`);
  },

  getSchema: (id: string) =>
    api.get<MemorySchema>(`/api/memory/schemas/${id}`),

  exportRecords: (schemaId: string) =>
    api.get<MemoryExport>(`/api/memory/${schemaId}/export`),

  createSchema: (data: CreateMemorySchemaInput) =>
    api.post<MemorySchema>('/api/memory/schemas', data),

  updateSchema: (id: string, data: UpdateMemorySchemaInput) =>
    api.patch<MemorySchema>(`/api/memory/schemas/${id}`, data),

  deleteSchema: (id: string) =>
    api.delete<{ deletedRecords: number }>(`/api/memory/schemas/${id}`),

  // Record operations
  listRecords: (collectionId: string, options?: ListRecordsOptions) => {
    const params = new URLSearchParams();
    if (options?.limit) params.append('limit', String(options.limit));
    if (options?.offset) params.append('offset', String(options.offset));
    if (options?.sortField) params.append('sortField', options.sortField);
    if (options?.sortDirection) params.append('sortDirection', options.sortDirection);
    if (options?.field) params.append('field', options.field);
    if (options?.value) params.append('value', options.value);
    const query = params.toString();
    return api.get<ListRecordsResponse>(`/api/memory/${collectionId}/records${query ? `?${query}` : ''}`);
  },

  getRecord: (collectionId: string, id: string) =>
    api.get<MemoryRecord>(`/api/memory/${collectionId}/records/${id}`),

  createRecord: (collectionId: string, data: CreateMemoryRecordInput) =>
    api.post<MemoryRecord>(`/api/memory/${collectionId}/records`, data),

  updateRecord: (collectionId: string, id: string, data: UpdateMemoryRecordInput) =>
    api.patch<MemoryRecord>(`/api/memory/${collectionId}/records/${id}`, data),

  deleteRecord: (collectionId: string, id: string) =>
    api.delete<void>(`/api/memory/${collectionId}/records/${id}`),

  searchRecords: (collectionId: string, options: MemorySearchOptions) =>
    api.post<MemorySearchResult[]>(`/api/memory/${collectionId}/search`, options),

  countRecords: (collectionId: string, filters?: Record<string, unknown>) =>
    api.post<{ count: number }>(`/api/memory/${collectionId}/count`, { filters }),
};
