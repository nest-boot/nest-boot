import { EntityManager, type RequiredEntityData } from "@mikro-orm/core";
import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import {
  type CryptoKey,
  errors,
  exportJWK,
  exportPKCS8,
  generateKeyPair,
  importJWK,
  importPKCS8,
  type JSONWebKeySet,
  type JWTPayload,
  jwtVerify,
  SignJWT,
} from "jose";

import { Jwk } from "../entities/jwk.entity.js";
import type { JwtSignClaimsOptions } from "../interfaces/jwt-sign-claims-options.interface.js";
import type { JwtSignOptions } from "../interfaces/jwt-sign-options.interface.js";
import type { JwtVerifyOptions } from "../interfaces/jwt-verify-options.interface.js";
import type { ResolvedJwtOptions } from "../interfaces/resolved-jwt-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "../jwt.constants.js";
import { JwkRepository } from "../repositories/jwk.repository.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Signs application tokens and publishes their public verification keys. */
@Injectable()
export class JwtService {
  private readonly issuer: string;
  private readonly jwks: ResolvedJwtOptions;
  private inflightKeyCreation?: Promise<Jwk>;

  constructor(
    private readonly jwkRepository: JwkRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    options: ResolvedJwtOptions,
  ) {
    if (!options.issuer?.trim()) {
      throw new Error("JWT issuer is required. Set issuer or APP_URL.");
    }
    this.issuer = options.issuer;
    this.jwks = options;
  }

  /**
   * Signs application tokens or complete claims from a trusted protocol issuer.
   * @param payload - Token claims.
   * @param options - Token type and claim handling.
   * @returns The signed token.
   * @throws {Error} If the claims are incomplete or exceed the signing window.
   */
  async sign(
    payload: JWTPayload,
    options: JwtSignOptions | JwtSignClaimsOptions,
  ): Promise<string> {
    if (options?.preserveClaims === true) {
      return await this.signProtocolClaims(payload, options.type);
    }
    this.assertVerifyOptions(options);
    if (typeof options.subject !== "string" || !options.subject.trim()) {
      throw new Error("JWT subject is required");
    }
    if (!Number.isSafeInteger(options.expiresIn) || options.expiresIn < 1) {
      throw new Error("JWT expiry must be a positive number of seconds");
    }
    if (options.expiresIn > this.jwks.gracePeriod) {
      throw new Error("JWT expiry cannot exceed JWKS gracePeriod");
    }

    return await this.signWithKey(options.type, (now) => ({
      ...payload,
      iss: this.issuer,
      aud: options.audience,
      sub: options.subject,
      iat: now,
      exp: now + options.expiresIn,
    }));
  }

  private async signProtocolClaims(
    payload: JWTPayload,
    type: string,
  ): Promise<string> {
    const { iss, aud, sub, iat, exp } = payload;
    if (
      !type.trim() ||
      !iss?.trim() ||
      !sub?.trim() ||
      !aud?.length ||
      typeof iat !== "number" ||
      typeof exp !== "number" ||
      !Number.isSafeInteger(iat) ||
      !Number.isSafeInteger(exp) ||
      exp <= iat
    ) {
      throw new Error("A complete JWT payload and type are required");
    }
    if (exp - iat > this.jwks.gracePeriod) {
      throw new Error("JWT expiry cannot exceed JWKS gracePeriod");
    }
    return await this.signWithKey(type, (now) => {
      if (exp <= now || exp > now + this.jwks.gracePeriod) {
        throw new Error("JWT expiry is outside the signing window");
      }
      return { ...payload, exp };
    });
  }

  async verify(token: string, options: JwtVerifyOptions): Promise<JWTPayload> {
    this.assertVerifyOptions(options);
    try {
      const { payload } = await jwtVerify(
        token,
        async ({ alg, kid }) => {
          if (
            typeof alg !== "string" ||
            !alg ||
            typeof kid !== "string" ||
            !uuidPattern.test(kid)
          ) {
            throw new UnauthorizedException("Invalid token");
          }
          const key = await this.jwkRepository.findOne(
            {
              id: kid,
              expiresAt: { $gt: this.verificationCutoff() },
            },
            { disableIdentityMap: true, connectionType: "write" },
          );
          if (key?.publicKey.alg !== alg) {
            throw new UnauthorizedException("Invalid token");
          }
          return await importJWK(key.publicKey, key.publicKey.alg);
        },
        {
          issuer: this.issuer,
          audience: options.audience,
          typ: options.type,
          requiredClaims: ["exp", "sub"],
        },
      );
      return payload;
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        throw new UnauthorizedException("Invalid token");
      }
      throw error;
    }
  }

  async getJwks(): Promise<JSONWebKeySet> {
    const keys = await this.jwkRepository.find(
      { expiresAt: { $gt: this.verificationCutoff() } },
      {
        fields: ["id", "publicKey"],
        orderBy: { createdAt: "desc" },
        disableIdentityMap: true,
        connectionType: "write",
      },
    );

    return {
      keys: keys.map(({ id, publicKey }) => ({
        ...publicKey,
        kid: id,
        use: "sig",
      })),
    };
  }

  private assertVerifyOptions(options: JwtVerifyOptions): void {
    if (typeof options?.type !== "string" || !options.type.trim()) {
      throw new Error("JWT type is required");
    }
    if (typeof options.audience !== "string" || !options.audience.trim()) {
      throw new Error("JWT audience is required");
    }
  }

  private verificationCutoff(): Date {
    return new Date(Date.now() - this.jwks.gracePeriod * 1000);
  }

  private async signWithKey(
    type: string,
    claims: (now: number) => JWTPayload & { exp: number },
  ): Promise<string> {
    let prepared = await this.prepareSigningKey();
    let payload = claims(Math.floor(Date.now() / 1000));
    if (
      prepared.key.expiresAt.getTime() + this.jwks.gracePeriod * 1000 <
      payload.exp * 1000
    ) {
      prepared = await this.prepareSigningKey();
      payload = claims(Math.floor(Date.now() / 1000));
    }
    return await new SignJWT(payload)
      .setProtectedHeader({
        alg: prepared.key.publicKey.alg,
        kid: prepared.key.id,
        typ: type,
      })
      .sign(prepared.privateKey);
  }

  private async prepareSigningKey(): Promise<{
    key: Jwk;
    privateKey: CryptoKey;
  }> {
    const key = await this.findOrCreateSigningKey();
    const privateKey = await importPKCS8(key.privateKey, key.publicKey.alg);
    return { key, privateKey };
  }

  private async findOrCreateSigningKey(): Promise<Jwk> {
    const existing = await this.jwkRepository.findOne(
      { expiresAt: { $gt: new Date() } },
      {
        populate: ["privateKey"],
        orderBy: { createdAt: "desc" },
        disableIdentityMap: true,
        connectionType: "write",
        cache: false,
      },
    );
    if (existing) {
      return existing;
    }

    if (this.em.isInTransaction()) {
      return await this.createAndPersistKey();
    }

    return await (this.inflightKeyCreation ??=
      this.createAndPersistKey().finally(() => {
        this.inflightKeyCreation = undefined;
      }));
  }

  private async createAndPersistKey(): Promise<Jwk> {
    const key = Object.assign(new Jwk(), await this.createKey());
    await this.jwkRepository.insert(key);
    return key;
  }

  private async createKey(): Promise<RequiredEntityData<Jwk>> {
    const { alg } = this.jwks;
    const { publicKey, privateKey } = await generateKeyPair(alg, {
      extractable: true,
    });
    const publicJwk = await exportJWK(publicKey);
    const createdAt = new Date();

    return {
      publicKey: { ...publicJwk, alg },
      privateKey: await exportPKCS8(privateKey),
      createdAt,
      expiresAt: new Date(
        createdAt.getTime() + this.jwks.rotationInterval * 1000,
      ),
    };
  }
}
