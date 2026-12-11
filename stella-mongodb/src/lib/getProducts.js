import { getData } from './db'

export default async function getProducts() {
    return { products: await getData('products') }
}
