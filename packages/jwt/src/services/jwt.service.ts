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
import type { JwtSigningKeyOptions } from "../interfaces/jwt-signing-key-options.interface.js";
import type { JwtVerifyOptions } from "../interfaces/jwt-verify-options.interface.js";
import type { ResolvedJwtOptions } from "../interfaces/resolved-jwt-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "../jwt.constants.js";
import { JwkRepository } from "../repositories/jwk.repository.js";
import {
  JWT_ALGORITHMS,
  type JwtAlgorithm,
} from "../types/jwt-algorithm.type.js";

type SignOptions = JwtSignOptions | JwtSignClaimsOptions;

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Signs application tokens and publishes their public verification keys. */
@Injectable()
export class JwtService {
  private readonly issuer: string;
  private readonly jwks: ResolvedJwtOptions;
  private readonly inflightKeyCreation = new Map<JwtAlgorithm, Promise<Jwk>>();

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
   * Signs application claims or preserves complete claims from a trusted issuer.
   * @param payload - Token claims.
   * @param options - Token type, claim handling and signing key selection.
   * @returns The signed token.
   * @throws {Error} If claims are invalid or the requested key cannot sign.
   */
  async sign(payload: JWTPayload, options: SignOptions): Promise<string> {
    if (options?.preserveClaims === true) {
      return await this.signProtocolClaims(payload, options);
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

    return await this.signWithKey(options, (now) => ({
      ...payload,
      iss: this.issuer,
      aud: options.audience,
      sub: options.subject,
      iat: now,
      exp: now + options.expiresIn,
    }));
  }

  /**
   * Signs complete claims supplied by a trusted protocol issuer.
   * @param payload - Complete claims from the issuing protocol.
   * @param type - Protected JOSE token type.
   * @returns The signed token.
   */
  async signPayload(payload: JWTPayload, type: string): Promise<string> {
    return await this.sign(payload, { type, preserveClaims: true });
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

  private async signProtocolClaims(
    payload: JWTPayload,
    options: JwtSignClaimsOptions,
  ): Promise<string> {
    const { iss, aud, sub, iat, exp } = payload;
    if (
      !options.type.trim() ||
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
    return await this.signWithKey(options, (now) => {
      if (exp <= now || exp > now + this.jwks.gracePeriod) {
        throw new Error("JWT expiry is outside the signing window");
      }
      return payload;
    });
  }

  private async signWithKey(
    options: SignOptions,
    claims: (now: number) => JWTPayload,
  ): Promise<string> {
    let prepared = await this.prepareSigningKey(options);
    if (prepared.key.expiresAt.getTime() <= Date.now()) {
      prepared = await this.prepareSigningKey(options);
    }
    const payload = claims(Math.floor(Date.now() / 1000));
    return await new SignJWT(payload)
      .setProtectedHeader({
        alg: prepared.key.publicKey.alg,
        kid: prepared.key.id,
        typ: options.type,
      })
      .sign(prepared.privateKey);
  }

  private async prepareSigningKey(options: JwtSigningKeyOptions): Promise<{
    key: Jwk;
    privateKey: CryptoKey;
  }> {
    const key = await this.findOrCreateSigningKey(options);
    const privateKey = await importPKCS8(key.privateKey, key.publicKey.alg);
    return { key, privateKey };
  }

  private async findOrCreateSigningKey({
    signingKeyId,
    signingAlgorithm,
  }: JwtSigningKeyOptions): Promise<Jwk> {
    const alg = signingAlgorithm ?? this.jwks.alg;
    if (!JWT_ALGORITHMS.includes(alg)) {
      throw new Error("Unsupported JWT signing algorithm");
    }
    if (signingKeyId !== undefined && !uuidPattern.test(signingKeyId)) {
      throw new Error("Invalid JWT signing key ID");
    }
    const existing = await this.jwkRepository.findOne(
      {
        expiresAt: { $gt: new Date() },
        ...(signingKeyId === undefined
          ? { publicKey: { alg } }
          : { id: signingKeyId }),
      },
      {
        populate: ["privateKey"],
        orderBy: { createdAt: "desc" },
        disableIdentityMap: true,
        connectionType: "write",
        cache: false,
      },
    );
    if (existing) {
      if (
        signingAlgorithm !== undefined &&
        existing.publicKey.alg !== signingAlgorithm
      ) {
        throw new Error(
          "JWT signing key does not match the requested algorithm",
        );
      }
      return existing;
    }
    if (signingKeyId !== undefined) {
      throw new Error("JWT signing key is missing or expired");
    }
    if (this.em.isInTransaction()) {
      return await this.createAndPersistKey(alg);
    }

    let pending = this.inflightKeyCreation.get(alg);
    if (!pending) {
      pending = this.createAndPersistKey(alg).finally(() => {
        this.inflightKeyCreation.delete(alg);
      });
      this.inflightKeyCreation.set(alg, pending);
    }
    return await pending;
  }

  private async createAndPersistKey(alg: JwtAlgorithm): Promise<Jwk> {
    const key = Object.assign(new Jwk(), await this.createKey(alg));
    await this.jwkRepository.insert(key);
    return key;
  }

  private async createKey(alg: JwtAlgorithm): Promise<RequiredEntityData<Jwk>> {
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
