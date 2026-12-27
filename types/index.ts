export type ApiSuccessResponse<T = any> = {
    ok: true;
    data: T;
};

export type ApiErrorResponse = {
    ok: false;
    error: string;
    details?: any;
};
