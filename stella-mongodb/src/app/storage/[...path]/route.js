import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request, { params }) {
    const db = await getDb()
    const file = await db
        .collection('files')
        .findOne({ _id: params.path.join('/') })
    if (!file) return new Response('Not found', { status: 404 })
    return new Response(file.data.buffer, {
        headers: {
            'Content-Type': file.type,
            'Cache-Control': 'public, max-age=31536000, immutable',
        },
    })
}
