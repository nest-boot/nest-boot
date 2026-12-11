import { assertJwksPath } from "./assert-jwks-path.util.js";

it.each([
  "relative/path",
  " /keys",
  "/keys/:id",
  "/keys/../jwks.json",
  "/keys/./jwks.json",
])("rejects non-literal JWKS path %s", (path) => {
  expect(() => { assertJwksPath(path); }).toThrow(
    "JWKS path must be a literal absolute path",
  );
});
