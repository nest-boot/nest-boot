/**
 * Tracks model selection and repository data together for adapter tests.
 * @param build - Canned entity factory for the selected model.
 * @returns The dynamic repository lookup and its creation spy.
 */
export function mockRepositoryCreation(
  build: (model: unknown, data: object) => object = (_, data) => ({ ...data }),
) {
  const create = vi.fn(build);
  return {
    create,
    getRepository: (model: unknown) => ({
      create: (data: object) => create(model, data),
    }),
  };
}
