import { MongoClient } from 'mongodb'

export async function getDb() {
    if (!global._mongo) {
        global._mongo = new MongoClient(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 5000,
        })
            .connect()
            .catch(error => {
                global._mongo = null
                throw error
            })
    }
    return (await global._mongo).db(process.env.MONGODB_DB || 'stella')
}

export const CATEGORIES = ['Tops', 'Bottoms', 'Swimsuits', 'Dresses', 'Accessories']

const all = async name =>
    (await getDb()).collection(name).find({}, { projection: { _id: 0 } }).sort({ id: 1 }).toArray()
const plain = value => JSON.parse(JSON.stringify(value))

export async function getData(resource) {
    try {
        if (resource === 'products') {
            const [products, images] = await Promise.all([all('products'), all('images')])
            const data = products.map(p => ({
                ...p,
                images: images.filter(i => i.product_id === p.id),
            }))
            return plain({ data, categories: CATEGORIES })
        }
        if (resource === 'contact')
            return plain({ data: (await all('contacts'))[0] || null })
        return plain({ data: await all('blogs') })
    } catch (error) {
        console.error(`[db] ${resource}: ${error.message}`)
        return { data: resource === 'contact' ? null : [], categories: CATEGORIES }
    }
}
