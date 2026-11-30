import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import type { Request, Response } from 'express';
import {
  enrichResponseWithHateoas,
  formatRfc8288LinkHeader,
  normalizeApiPath,
} from './hateoas-links.builder.js';

@Injectable()
export class HateoasInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const rawUrl = req.originalUrl || req.url || '/';
    const normalizedPath = normalizeApiPath(rawUrl);

    // Excluir protocolos no-REST (GraphQL y SSE realtime stream)
    if (
      normalizedPath === '/graphql' ||
      normalizedPath.startsWith('/graphql/') ||
      normalizedPath.includes('/realtime/stream')
    ) {
      return next.handle();
    }

    return next.handle().pipe(
      map((data: unknown) => {
        if (res.headersSent || res.statusCode >= 400) {
          return data;
        }
        if (typeof data !== 'object' || data === null || Buffer.isBuffer(data)) {
          return data;
        }

        const { body, headerLinks } = enrichResponseWithHateoas(
          data,
          rawUrl,
          req.method || 'GET',
        );

        if (headerLinks && Object.keys(headerLinks).length > 0) {
          res.setHeader('Link', formatRfc8288LinkHeader(headerLinks));
        }

        return body;
      }),
    );
  }
}
