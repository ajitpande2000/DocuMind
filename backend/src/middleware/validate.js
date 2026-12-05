import mongoose from "mongoose";
import { HttpError } from "../utils/httpError.js";

// Reject route params that are not valid MongoDB ObjectIds
export function validateObjectIdParam(name) {
  return (req, _res, next) => {
    if (!mongoose.isValidObjectId(req.params[name])) {
      return next(new HttpError(400, `Invalid ${name}`));
    }
    next();
  };
}

export function isObjectIdArray(value) {
  return Array.isArray(value) && value.every((id) => mongoose.isValidObjectId(id));
}
