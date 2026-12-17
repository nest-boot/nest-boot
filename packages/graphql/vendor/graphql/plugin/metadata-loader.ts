import { METADATA_FACTORY_NAME } from "./plugin-constants.js";

export class MetadataLoader {
  private static readonly refreshHooks = new Set<WeakRef<() => void>>();
  private static readonly cleanup = new FinalizationRegistry<
    WeakRef<() => void>
  >((ref) => MetadataLoader.refreshHooks.delete(ref));

  static addRefreshHook(hook: () => void, owner: Function = MetadataLoader) {
    // Hooks must run in registration (insertion) order so that nested mapped
    // type compositions (e.g. PartialType(OmitType(Foo))) refresh their inner
    // wrappers before the outer wrappers read fields from them.
    const ref = new WeakRef(hook);
    const hooks = Reflect.getOwnMetadata("graphql:refreshHooks", owner) ?? [];
    hooks.push(hook);
    Reflect.defineMetadata("graphql:refreshHooks", hooks, owner);
    MetadataLoader.refreshHooks.add(ref);
    MetadataLoader.cleanup.register(hook, ref);
    return MetadataLoader.refreshHooks.size;
  }

  async load(metadata: Record<string, any>) {
    const pkgMetadata = metadata["@nest-boot/graphql"];
    if (!pkgMetadata) {
      return;
    }
    const { models } = pkgMetadata;
    if (models) {
      await this.applyMetadata(models);
    }
    this.runHooks();
  }

  private runHooks() {
    MetadataLoader.refreshHooks.forEach((ref) => ref.deref()?.());
  }

  private async applyMetadata(
    meta: Array<[Promise<unknown>, Record<string, any>]>,
  ) {
    const loadPromises = meta.map(async ([fileImport, fileMeta]) => {
      const fileRef = await fileImport;
      Object.keys(fileMeta).map((key) => {
        const clsRef = fileRef[key];
        clsRef[METADATA_FACTORY_NAME] = () => fileMeta[key];
      });
    });
    await Promise.all(loadPromises);
  }
}
