// Validate the binary without instantiating it, running it or resolving any imports.
const fs = require('node:fs')
const zlib = require('node:zlib')
const crypto = require('node:crypto')
try {
  const path = process.argv[2]
  let data = fs.readFileSync(path)
  const limits = { maxOutputLength: 1024 * 1024 * 1024 }
  if (path.endsWith('.br')) data = zlib.brotliDecompressSync(data, limits)
  if (path.endsWith('.gz')) data = zlib.gunzipSync(data, limits)
  const module = new WebAssembly.Module(data)
  if (!WebAssembly.Module.exports(module).some(item => item.kind === 'function')) {
    throw new Error('No callable engine exports')
  }
  process.stdout.write(crypto.createHash('sha256').update(data).digest('hex'))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
