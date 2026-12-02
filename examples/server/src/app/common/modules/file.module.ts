import { FileModule } from '@nest-boot/file';

const permanentFilePath =
  /^files\/\d{4}\/\d{2}\/\d{2}\/[a-f0-9-]{36}\.([^/\\]+)$/;
const mimeTypes = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['gif', 'image/gif'],
  ['webp', 'image/webp'],
  ['avif', 'image/avif'],
]);

export const FileDynamicModule = FileModule.forRoot({
  queue: { prefix: process.env.SCHEDULE_QUEUE_PREFIX ?? 'nest-boot-example' },
  download: {
    resolveContentType: (key) => {
      const match = permanentFilePath.exec(key);
      return match
        ? (mimeTypes.get(match[1].toLowerCase()) ?? 'application/octet-stream')
        : null;
    },
  },
});
