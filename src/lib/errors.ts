/** Typed HTTP error used by every API route. */
export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) => new ApiError(400, message, 'BAD_REQUEST', details);
export const unauthorized = (message = '请先登录') => new ApiError(401, message, 'UNAUTHORIZED');
export const forbidden = (message = '当前角色没有该操作权限') => new ApiError(403, message, 'FORBIDDEN');
export const notFound = (message = '记录不存在') => new ApiError(404, message, 'NOT_FOUND');
export const conflict = (message: string) => new ApiError(409, message, 'CONFLICT');
export const tooLarge = (message: string) => new ApiError(413, message, 'PAYLOAD_TOO_LARGE');
