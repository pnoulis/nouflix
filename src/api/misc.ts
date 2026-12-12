import type { RawData } from "ws";
import typia, { type IValidation } from "typia";
import { ApiError, ErrCode, ErrMsg, type Request } from "./api.types.ts";

const validateRequest: (input: Request) => IValidation<Request> =
  typia.createValidate<Request>();

export function parseRaw(raw: RawData) {
  let req: Request;
  try {
    req = JSON.parse(raw.toString());
  } catch (err) {
    throw new ApiError(ErrCode.ParseError, ErrMsg.ERR_PARSING);
  }

  const result: IValidation<Request> = validateRequest(req);
  if (!result.success) {
    throw new ApiError(
      ErrCode.InvalidRequest,
      ErrMsg.ERR_INVALID_REQUEST,
      result,
    );
  }

  return result.data;
}
