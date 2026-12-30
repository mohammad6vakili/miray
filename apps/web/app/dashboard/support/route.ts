import { platformContact, requestHost } from '@/lib/portal'

export async function GET() {
  return Response.redirect(platformContact(await requestHost()), 307)
}
