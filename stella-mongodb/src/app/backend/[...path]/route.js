import { revalidatePath } from 'next/cache'
import { getData } from '@/lib/db'
import { login, logout, currentUser } from '@/backend/auth'
import * as content from '@/backend/content'
import { Invalid } from '@/backend/files'

export const dynamic = 'force-dynamic'

const json = (body, status = 200) => Response.json(body, { status })
const empty = () => new Response(null, { status: 204 })

async function handle(request, { params }) {
    const path = params.path.join('/')
    const { method } = request

    if (method === 'GET') {
        if (path === 'sanctum/csrf-cookie') return empty()
        if (path === 'api/user') {
            const user = currentUser()
            return user ? json(user) : json({ message: 'Unauthenticated' }, 401)
        }
        const found = path.match(/^api\/dashboard\/(products|blogs|contact)$/)
        return found ? json(await getData(found[1])) : json({ message: 'Not found' }, 404)
    }
    if (path === 'login') {
        const { email, password } = await request.json()
        if (await login(email, password)) return empty()
        return json({ errors: { email: ['Email atau password salah'] } }, 422)
    }
    if (path === 'logout') {
        logout()
        return empty()
    }
    if (!currentUser()) return json({ message: 'Unauthenticated' }, 401)

    // contoh: api/dashboard/product/delete/image/3
    const match = path.match(
        /^api\/dashboard\/(product|blogs|contact)\/(add|add\/image|edit|edit\/image|delete|delete\/image)(?:\/(\d+))?$/,
    )
    if (!match) return json({ message: 'Not found' }, 404)
    const [, group, action, rawId] = match
    const id = Number(rawId)
    let body = null
    if (method !== 'DELETE')
        body = group === 'contact' ? await request.json() : await request.formData()

    let ok
    if (group === 'product') ok = await content.product(action, id, body)
    else if (group === 'blogs') ok = await content.blog(action, id, body)
    else ok = await content.contact(id, body.phone)

    if (!ok) return json({ success: false, message: 'Data tidak ditemukan' }, 404)
    revalidatePath('/', 'layout')
    return json({ success: true, message: 'Berhasil' }, 201)
}

async function safe(request, context) {
    try {
        return await handle(request, context)
    } catch (error) {
        if (error instanceof Invalid) return json({ message: error.message }, 422)
        console.error(error)
        return json({ message: 'Server error' }, 500)
    }
}

export { safe as GET, safe as POST, safe as PUT, safe as DELETE }
