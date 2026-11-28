import { ScheduleModule } from '@nest-boot/schedule';

export const ScheduleDynamicModule = ScheduleModule.forRootAsync({
  useFactory: () => ({
    prefix: process.env.SCHEDULE_QUEUE_PREFIX ?? 'nest-boot-example',
  }),
});
