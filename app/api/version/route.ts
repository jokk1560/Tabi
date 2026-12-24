import { version } from '../../../package.json'

export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json(
    { version },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
      },
    },
  )
}
