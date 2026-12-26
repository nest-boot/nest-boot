import { describe, expect, it } from "vitest";

import { Permission } from "@/gql/graphql";
import english from "../../locales/en/permission.json";
import chinese from "../../locales/zh/permission.json";

import {
  getDefaultApiKeyPermissions,
  getPermissionOptions,
} from "./permissions";

describe("permission options", () => {
  it("keeps both locale catalogs aligned with the available permissions", () => {
    const keys = Object.values(Permission)
      .map((value) => value.toLowerCase())
      .sort();
    for (const locale of [english, chinese]) {
      expect(
        Object.keys(locale)
          .filter((key) => !["label", "all"].includes(key))
          .sort(),
      ).toEqual(keys);
      for (const key of keys) {
        expect(locale).toHaveProperty(
          `${key}.name`,
          expect.stringMatching(/\S/),
        );
        expect(locale).toHaveProperty(
          `${key}.description`,
          expect.stringMatching(/\S/),
        );
      }
    }
  });
  it("selects only server defaults that the caller may grant", () => {
    expect(
      getDefaultApiKeyPermissions([
        { permission: "CUSTOM__READ", grantable: true, default: true },
        { permission: "CUSTOM__UPDATE", grantable: false, default: true },
        { permission: "CUSTOM__DELETE", grantable: true, default: false },
      ]),
    ).toEqual(["CUSTOM__READ"]);
    expect(getDefaultApiKeyPermissions([])).toEqual([]);
  });
  it("keeps member and platform grants distinct in the shared enum", () => {
    for (const action of ["READ", "UPDATE", "DELETE"]) {
      expect(Object.values(Permission)).toContain(`WORKSPACE__${action}`);
      expect(Object.values(Permission)).toContain(
        `ADMIN__WORKSPACE__${action}`,
      );
    }
  });

  it("uses the server catalog and preserves unavailable grants", () => {
    expect(
      getPermissionOptions([
        { permission: "CUSTOM__READ", grantable: true },
        { permission: "CUSTOM__DELETE", grantable: false },
      ]),
    ).toEqual([
      {
        value: "CUSTOM__READ",
        name: "permission:custom__read.name",
        description: "permission:custom__read.description",
        grantable: true,
      },
      {
        value: "CUSTOM__DELETE",
        name: "permission:custom__delete.name",
        description: "permission:custom__delete.description",
        grantable: false,
      },
    ]);
  });
});
