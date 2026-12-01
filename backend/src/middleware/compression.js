import zlib from 'node:zlib';

const COMPRESSIBLE_TYPES = /^(application\/(json|javascript|xml|manifest\+json)|text\/|image\/svg\+xml)/i;

/**
 * Lightweight Node zlib response compression middleware (gzip / deflate).
 * Compresses API JSON and static JS/CSS/SVG payloads over 1 KB with zero external dependencies.
 */
export function httpCompression({ threshold = 1024 } = {}) {
  return (req, res, next) => {
    if (req.method === 'HEAD') return next();

    const accept = String(req.headers['accept-encoding'] || '');
    let encoding = null;
    if (accept.includes('gzip')) encoding = 'gzip';
    else if (accept.includes('deflate')) encoding = 'deflate';
    if (!encoding) return next();

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const chunks = [];
    let ended = false;
    let bypassed = false;

    const shouldCompress = () => {
      if (res.getHeader('Content-Encoding')) return false;
      const contentType = String(res.getHeader('Content-Type') || '');
      if (contentType && !COMPRESSIBLE_TYPES.test(contentType)) return false;
      return true;
    };

    res.write = (chunk, encodingArg, cb) => {
      if (ended) return false;
      if (bypassed) return origWrite(chunk, encodingArg, cb);
      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encodingArg === 'string' ? encodingArg : undefined));
      }
      if (typeof encodingArg === 'function') encodingArg();
      else if (typeof cb === 'function') cb();
      return true;
    };

    res.end = (chunk, encodingArg, cb) => {
      if (ended) return res;
      ended = true;

      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = null;
      } else if (typeof encodingArg === 'function') {
        cb = encodingArg;
      }

      if (bypassed) {
        return origEnd(chunk, typeof encodingArg === 'string' ? encodingArg : undefined, cb);
      }

      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encodingArg === 'string' ? encodingArg : undefined));
      }

      const buffer = Buffer.concat(chunks);
      if (buffer.length < threshold || !shouldCompress()) {
        bypassed = true;
        return origEnd(buffer, cb);
      }

      const compressFn = encoding === 'gzip' ? zlib.gzip : zlib.deflate;
      compressFn(buffer, { level: 6 }, (err, compressed) => {
        if (err || compressed.length >= buffer.length) {
          return origEnd(buffer, cb);
        }
        res.removeHeader('Content-Length');
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', compressed.length);
        return origEnd(compressed, cb);
      });

      return res;
    };

    next();
  };
}
