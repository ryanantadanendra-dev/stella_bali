import { createHmac, createHash, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import bcrypt from 'bcryptjs'
import { getDb } from '@/lib/db'

const NAME = 'admin_session'
const MAX_AGE = 60 * 60 * 8

const sign = value =>
    createHmac('sha256', process.env.AUTH_SECRET).update(value).digest('hex')
const same = (a, b) =>
    timingSafeEqual(
        createHash('sha256').update(String(a)).digest(),
        createHash('sha256').update(String(b)).digest(),
    )
// Cek akun admin dari env, lalu akun hasil migrasi di collection "users"
async function verify(email, password) {
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
    if (ADMIN_EMAIL && ADMIN_PASSWORD) {
        if (same(email, ADMIN_EMAIL) & same(password, ADMIN_PASSWORD))
            return true
    }
    const db = await getDb()
    const user = await db.collection('users').findOne({ email })
    return Boolean(user) && bcrypt.compare(password, user.password)
}

export async function login(email, password) {
    if (!process.env.AUTH_SECRET) return false
    if (typeof email !== 'string' || typeof password !== 'string') return false
    if (!(await verify(email, password))) return false

    const user = Buffer.from(email).toString('base64url')
    const value = `${user}.${Date.now() + MAX_AGE * 1000}`
    cookies().set(NAME, `${value}.${sign(value)}`, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: MAX_AGE,
    })
    return true
}

export const logout = () => cookies().delete(NAME)

export function currentUser() {
    const [user, expires, mac] = (cookies().get(NAME)?.value || '').split('.')
    if (!process.env.AUTH_SECRET || !mac) return null
    if (!same(mac, sign(`${user}.${expires}`))) return null
    if (Number(expires) < Date.now()) return null
    return {
        name: 'Admin',
        email: Buffer.from(user, 'base64url').toString(),
        email_verified_at: new Date(0),
    }
}
