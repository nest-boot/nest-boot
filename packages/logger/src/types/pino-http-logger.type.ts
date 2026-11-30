import type { Request, Response } from "express";
import type { HttpLogger } from "pino-http";

export type PinoHttpLogger = HttpLogger<Request, Response>;
