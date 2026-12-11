import { getData } from './db'

export async function getBlogs() {
    return { blogs: (await getData('blogs')).data }
}
