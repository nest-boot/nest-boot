export class MetadataList<T> extends Map<string, T[]> {
  forName(name: string) {
    let items = this.get(name);
    if (!items) {
      items = [];
      this.set(name, items);
    }
    return items;
  }
}
