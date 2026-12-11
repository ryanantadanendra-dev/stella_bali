import { getData } from './db'

export default async function getContact() {
    return { contact: await getData('contact') }
}
