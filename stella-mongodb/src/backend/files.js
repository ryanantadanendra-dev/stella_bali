import { randomUUID } from 'crypto'
import { getDb } from '@/lib/db'

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export class Invalid extends Error {}

export const isFile = file => typeof file?.arrayBuffer === 'function' && file.size > 0

export function check(file) {
    if (!isFile(file) || !TYPES[file.type] || file.size > 2 * 1024 * 1024)
        throw new Invalid('Gambar harus JPG, PNG, atau WEBP, maksimal 2 MB')
}

// Gambar disimpan di MongoDB, collection "files"
export async function save(file, folder) {
    check(file)
    const path = `${folder}/${randomUUID()}.${TYPES[file.type]}`
    const db = await getDb()
    await db.collection('files').insertOne({
        _id: path,
        type: file.type,
        data: Buffer.from(await file.arrayBuffer()),
    })
    return path
}

export async function remove(path) {
    if (!path) return
    const db = await getDb()
    await db.collection('files').deleteOne({ _id: path })
}
