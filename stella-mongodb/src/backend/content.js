import sanitize from 'sanitize-html'
import { getDb, CATEGORIES } from '@/lib/db'
import { Invalid, check, save, remove } from './files'

const TYPE = { man: 'Pria', woman: 'Wanita' }
const SUB = ['Atasan', 'Bawahan', 'Pakaian Renang', 'Gaun', 'Aksesoris']

const clean = html =>
    sanitize(html, {
        allowedTags: ['p', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'br', 'h2', 'h3'],
        allowedAttributes: { a: ['href'] },
    })
const slugify = s =>
    s.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '-')

function text(body, key, max = 100000) {
    const value = String(body.get(key) ?? '').trim()
    if (!value || value.length > max) throw new Invalid(`Isian "${key}" tidak valid`)
    return value
}

async function nextId(db, name) {
    const counter = await db
        .collection('counters')
        .findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' })
    return counter.seq
}
async function insert(db, name, doc) {
    const id = await nextId(db, name)
    const now = new Date()
    await db.collection(name).insertOne({ id, ...doc, created_at: now, updated_at: now })
    return id
}
async function unique(db, name, doc, keys, id) {
    for (const key of keys) {
        const found = await db.collection(name).findOne({ [key]: doc[key] })
        if (found && found.id !== id) throw new Invalid('Nama/judul sudah dipakai')
    }
}

function productFields(body) {
    const doc = {}
    for (const key of ['name', 'name_ina']) doc[key] = text(body, key, 100)
    for (const key of ['description', 'description_ina']) doc[key] = clean(text(body, key))
    doc.colors = body.getAll('colors[]').map(String)
    doc.type = text(body, 'type')
    doc.subtype = text(body, 'subtype').replace(/^Swimsuit$/, 'Swimsuits')
    doc.price = Number(text(body, 'price'))
    const sub = CATEGORIES.indexOf(doc.subtype)
    if (!doc.colors.length || !TYPE[doc.type] || sub < 0 || !Number.isFinite(doc.price))
        throw new Invalid('Warna, tipe, kategori, atau harga tidak valid')
    return { ...doc, type_ina: TYPE[doc.type], subtype_ina: SUB[sub], slug: slugify(doc.name) }
}

function blogFields(body) {
    return {
        title: text(body, 'title', 100),
        title_ina: text(body, 'title_ina', 100),
        subtitle: text(body, 'subtitle', 150),
        subtitle_ina: text(body, 'subtitle_ina', 150),
        content: clean(text(body, 'content')),
        content_ina: clean(text(body, 'content_ina')),
        slug: slugify(text(body, 'title', 100)),
    }
}

async function addImages(db, productId, files) {
    const count = await db.collection('images').countDocuments({ product_id: productId })
    if (!files.length || count + files.length > 5)
        throw new Invalid('Wajib ada gambar, maksimal 5 per produk')
    files.forEach(check)
    for (const file of files)
        await insert(db, 'images', { product_id: productId, path: await save(file, 'products') })
}

export async function product(action, id, body) {
    const db = await getDb()
    const col = db.collection('products')
    if (action === 'add') {
        const doc = productFields(body)
        await unique(db, 'products', doc, ['name', 'name_ina', 'slug'])
        const files = body.getAll('images[]')
        if (!files.length || files.length > 5) throw new Invalid('Upload 1 sampai 5 gambar')
        files.forEach(check)
        await addImages(db, await insert(db, 'products', doc), files)
        return true
    }
    if (action === 'delete/image') {
        const image = await db.collection('images').findOneAndDelete({ id })
        await remove(image?.path)
        return Boolean(image)
    }
    if (!(await col.findOne({ id }))) return false
    if (action === 'add/image') await addImages(db, id, body.getAll('images[]'))
    if (action === 'edit') {
        const doc = productFields(body)
        await unique(db, 'products', doc, ['name', 'name_ina', 'slug'], id)
        await col.updateOne({ id }, { $set: { ...doc, updated_at: new Date() } })
    }
    if (action === 'delete') {
        for (const image of await db.collection('images').find({ product_id: id }).toArray())
            await remove(image.path)
        await db.collection('images').deleteMany({ product_id: id })
        await col.deleteOne({ id })
    }
    return true
}

export async function blog(action, id, body) {
    const db = await getDb()
    const col = db.collection('blogs')
    const keys = ['title', 'title_ina', 'slug']
    if (action === 'add') {
        const doc = blogFields(body)
        await unique(db, 'blogs', doc, keys)
        doc.image = await save(body.get('image'), 'blogs')
        await insert(db, 'blogs', doc)
        return true
    }
    const old = await col.findOne({ id })
    if (!old) return false
    if (action === 'delete') {
        await col.deleteOne({ id })
        await remove(old.image)
        return true
    }
    let update
    if (action === 'edit') {
        update = blogFields(body)
        await unique(db, 'blogs', update, keys, id)
    } else {
        update = { image: await save(body.get('image'), 'blogs') }
    }
    await col.updateOne({ id }, { $set: { ...update, updated_at: new Date() } })
    if (update.image) await remove(old.image)
    return true
}

export async function contact(id, phone) {
    if (!/^(\+62|62|0)8[1-9][0-9]{6,10}$/.test(phone || ''))
        throw new Invalid('Nomor telepon tidak valid')
    const db = await getDb()
    const result = await db
        .collection('contacts')
        .updateOne({ id }, { $set: { phone, updated_at: new Date() } })
    return result.matchedCount > 0
}
