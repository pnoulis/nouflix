import typia from "typia";

export const ErrCode = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
} as const;

export type ErrCode = (typeof ErrCode)[keyof typeof ErrCode];

export const ErrMsg = {
  ERR_PARSING: "ERR_PARSING",
  ERR_INVALID_REQUEST: "ERR_INVALID_REQUEST",
  ERR_NOT_FOUND: "ERR_NOT_FOUND",
  ERR_INVALID_PARAMS: "ERR_INVALID_PARAMS",
} as const;

export type ErrMsg = (typeof ErrMsg)[keyof typeof ErrMsg];

export type MsgId = string | number;

export type RouteMethod = string;

export type RpcRequest<M extends RouteMethod = RouteMethod, P = unknown> = {
  jsonrpc: "2.0";
  id?: MsgId | undefined;
  method: M;
  params?: P;
};

export type RpcResponse<R = unknown> = {
  jsonrpc: "2.0";
  id?: MsgId | undefined;
  result: R;
};

export type RpcErrorResponse = {
  jsonrpc: "2.0";
  id?: MsgId | undefined;
  error: {
    code: ErrCode;
    message: string;
    data?: unknown;
  };
};

export const validateRpcRequest: (
  input: unknown,
) => typia.IValidation<RpcRequest> = typia.createValidate<RpcRequest>();
