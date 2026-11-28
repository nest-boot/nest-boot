import { LoggerModule } from '@nest-boot/logger';

export const LoggerDynamicModule = LoggerModule.forRoot({
  serializers: {
    req: (request: { url?: string; query?: unknown }) => {
      const queryStart = request.url?.indexOf('?') ?? -1;
      if (
        request.url &&
        queryStart >= 0 &&
        new URLSearchParams(request.url.slice(queryStart + 1)).has('token')
      ) {
        return {
          ...request,
          url: request.url.slice(0, queryStart),
          query: undefined,
        };
      }
      return request;
    },
  },
});
