# GraphQL runtime

The code-first schema builder and resolver integration in `src` are adapted
from [nestjs/graphql](https://github.com/nestjs/graphql/tree/c26cc050).
The implementation incorporates changes from the local fork at `d20b0617`.
It scopes metadata to schema builds, discovers types from resolvers and
module features, and uses ESM imports.

The code-first schema, scalar, module discovery, resolver and HTTP request
tests in `test/integration` and `test/e2e` adapt scenarios from the
[GraphQL](https://github.com/nestjs/graphql/tree/c26cc050/packages/graphql/tests)
and [Apollo](https://github.com/nestjs/graphql/tree/c26cc050/packages/apollo/tests/e2e)
test suites at the same revision.

(The MIT License)

Copyright (c) 2017-2024 Kamil Mysliwiec

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
