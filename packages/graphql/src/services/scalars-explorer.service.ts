import type { Abstract } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";
import { ModulesContainer } from "@nestjs/core";
import { InstanceWrapper } from "@nestjs/core/injector/instance-wrapper.js";

import {
  SCALAR_NAME_METADATA,
  SCALAR_TYPE_METADATA,
} from "../graphql.constants.js";
import type { ScalarsTypeMap } from "../interfaces/scalars-type-map.interface.js";
import { createScalarType } from "../utils/create-scalar-type.util.js";
import { BaseExplorerService } from "./base-explorer.service.js";

@Injectable()
export class ScalarsExplorerService extends BaseExplorerService {
  constructor(private readonly modulesContainer: ModulesContainer) {
    super();
  }

  getScalarsMap(): ScalarsTypeMap[] {
    return this.flatMap<ScalarsTypeMap>(
      this.modulesContainer.values(),
      (instance) => this.filterScalar(instance),
    );
  }

  filterScalar<T extends Record<string, Abstract<object> | string> = any>(
    wrapper: InstanceWrapper<T>,
  ) {
    // An alias ("useExisting") exposes the instance of the provider it points
    // to, which is listed on its own
    if (wrapper.isAlias) {
      return undefined;
    }
    this.assertScalarIsStatic(wrapper);
    const { instance } = wrapper;
    // A value without a prototype (a module namespace object) has no class
    if (!instance || !isFunction(instance.constructor)) {
      return undefined;
    }
    const scalarNameMetadata = Reflect.getMetadata(
      SCALAR_NAME_METADATA,
      instance.constructor,
    );
    const scalarTypeMetadata = Reflect.getMetadata(
      SCALAR_TYPE_METADATA,
      instance.constructor,
    );
    if (!scalarNameMetadata) {
      return;
    }
    const typeRef =
      (isFunction(scalarTypeMetadata) ? scalarTypeMetadata() : undefined) ??
      instance.constructor;

    return {
      type: typeRef,
      scalar: createScalarType(scalarNameMetadata, instance),
    };
  }

  /**
   * Scalars are handed to the schema once: the instance of a scalar that is
   * not static is a placeholder whose constructor never ran (or is missing,
   * when the scalar class is provided with "useFactory"), so the schema would
   * be left with parsers that validate nothing.
   * @param wrapper Nest provider wrapper.
   */
  private assertScalarIsStatic(wrapper: InstanceWrapper) {
    const { instance, token } = wrapper;
    const scalarClass = instance ? instance.constructor : token;
    if (
      !isFunction(scalarClass) ||
      !Reflect.getMetadata(SCALAR_NAME_METADATA, scalarClass) ||
      (wrapper.isDependencyTreeStatic() && !wrapper.isTransient)
    ) {
      return;
    }
    throw new Error(
      `"${String(scalarClass.name)}" scalar is request or transient-scoped, or depends on a request-scoped provider. Classes annotated with the "@Scalar()" decorator must be static (singleton).`,
    );
  }
}
