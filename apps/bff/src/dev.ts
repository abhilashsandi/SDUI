/* Entry point of `pnpm dev` only; it is not part of the build. */
process.env.NODE_ENV ??= 'development';
await import('./server.js');
export {};
