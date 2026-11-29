import { MastraModule } from '@nest-boot/mastra';
import { v7 as uuidv7 } from 'uuid';

export const MastraDynamicModule = MastraModule.forRoot({
  idGenerator: () => uuidv7(),
});
