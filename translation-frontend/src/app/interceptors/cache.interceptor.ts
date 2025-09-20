import { Injectable } from '@angular/core';
import { HttpInterceptor, HttpRequest, HttpHandler, HttpEvent } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable()
export class CacheInterceptor implements HttpInterceptor {
    intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        // Add cache-busting headers for translation requests when needed
        if (req.url.includes('/api/translations/') && req.headers.has('Cache-Control')) {
            const cacheControl = req.headers.get('Cache-Control');
            if (cacheControl === 'no-cache') {
                // Add timestamp to prevent browser caching when forcing fresh data
                const modifiedReq = req.clone({
                    setHeaders: {
                        'Pragma': 'no-cache',
                        'If-None-Match': '*'
                    }
                });
                return next.handle(modifiedReq);
            }
        }

        return next.handle(req);
    }
}
