import { argon2Sync, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const textEncoder = new TextEncoder()

export const hashPassword = (password) => {
  // GENERATE SALT

  const salt = randomBytes(16)

  // HASH PASSWORD
  
  const options = {
    memory: 2 ** 16,
    passes: 3,
    parallelism: 4,
    tagLength: 32,
    nonce: salt,
  }
  const hash = argon2Sync('argon2id', { message: password, ...options })
  
  // PHC ENCODE
  
  const params = `m=${options.memory},t=${options.passes},p=${options.parallelism}`
  return `$argon2id$v=19$${params}$${salt.toString('base64')}$${hash.toString('base64')}`
}

export const verifyPassword = (hash: string, password: string) => {
  // PARSE PHC

  const [, alg, _vStr, paramStr, saltBase64, hashBase64] = hash.split('$')
  if (alg !== 'argon2id') throw new Error(`unsupported hash algorithm: ${String(alg)}`)

  const params = Object.fromEntries(
    paramStr.split(',')
      .map(p => p.split('='))
      .map(([k, v]) => [k, Number.parseInt(v)]))
  if (!params.m || !params.t || !params.p) throw new Error(`missing argon2 parameters`)

  const salt = Uint8Array.fromBase64(saltBase64)
  const storedHash = Uint8Array.fromBase64(hashBase64)
  
  // HASH USER PASSWORD

  const passwordHash = argon2Sync(alg, {
    message: password,
    nonce: salt,
    parallelism: params.p,
    memory: params.m,
    passes: params.t,
    tagLength: storedHash.length,
  })
  
  // TIMING-SAFE COMPARE

  if (passwordHash.length !== storedHash.length) return false
  return timingSafeEqual(passwordHash, storedHash)
}
