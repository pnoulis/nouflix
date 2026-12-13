import type { RawData } from "ws";
import type { IValidation } from "typia";
import { validateRpcRequest } from "nouflix-common";
import { ApiError, ErrCode, ErrMsg, type Request } from "./api.types.ts";

export function parseRaw(raw: RawData) {
  let req: unknown;
  try {
    req = JSON.parse(raw.toString());
  } catch {
    throw new ApiError(ErrCode.ParseError, ErrMsg.ERR_PARSING);
  }

  const result: IValidation<Request> = validateRpcRequest(req);
  if (!result.success) {
    throw new ApiError(
      ErrCode.InvalidRequest,
      ErrMsg.ERR_INVALID_REQUEST,
      result,
    );
  }

  return result.data;
}
