// Simple local vault for storing PAT encrypted in IndexedDB using Web Crypto
// Note: This protects at-rest; any active XSS on the origin can still access the key.
// No localStorage is used.

import { get, set, del } from 'idb-keyval'

const KEY_NAME = 'patKey'
const CIPHER_NAME = 'patCipher'
const IV_NAME = 'patIv'

async function getOrCreateKey(): Promise<CryptoKey> {
  let key = await get<CryptoKey>(KEY_NAME)
  if (!key) {
    key = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false, // non-extractable key
      ['encrypt', 'decrypt']
    )
    await set(KEY_NAME, key)
  }
  return key
}

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

function b64ToBuf(b64: string): Uint8Array {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export async function savePAT(token: string): Promise<void> {
  const key = await getOrCreateKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const pt = new TextEncoder().encode(token)
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, pt)
  await set(CIPHER_NAME, bufToB64(ct))
  await set(IV_NAME, bufToB64(iv))
}

export async function loadPAT(): Promise<string | null> {
  const key = await get<CryptoKey>(KEY_NAME)
  const cipherB64 = await get<string>(CIPHER_NAME)
  const ivB64 = await get<string>(IV_NAME)
  if (!key || !cipherB64 || !ivB64) return null
  try {
    const ct = b64ToBuf(cipherB64)
    const iv = b64ToBuf(ivB64)
    const ptBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
    return new TextDecoder().decode(ptBuf)
  } catch {
    return null
  }
}

export async function clearPAT(): Promise<void> {
  await del(CIPHER_NAME)
  await del(IV_NAME)
  await del(KEY_NAME)
}

export async function hasSavedPAT(): Promise<boolean> {
  const cipherB64 = await get<string>(CIPHER_NAME)
  return !!cipherB64
}
