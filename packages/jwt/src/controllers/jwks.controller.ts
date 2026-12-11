import { Controller, Get, Header } from "@nestjs/common";
import type { JSONWebKeySet } from "jose";

import { JwtService } from "../services/jwt.service.js";

/** Publishes verification keys at the application's public JWKS URL. */
@Controller()
export abstract class JwksController {
  constructor(private readonly jwtService: JwtService) {}

  @Get()
  @Header("Cache-Control", "no-cache")
  getJwks(): Promise<JSONWebKeySet> {
    return this.jwtService.getJwks();
  }
}
