// Bhulan app Worker: serves the built app (./dist) and one tiny endpoint.
// GET /api/where -> the visitor's approximate city and country, as Cloudflare
// sees their internet connection (no GPS, no outside service, free).
interface Env { ASSETS: { fetch(req: Request): Promise<Response> } }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/api/where') {
      const cf = (req as unknown as { cf?: Record<string, unknown> }).cf ?? {}
      return new Response(JSON.stringify({ city: cf.city ?? null, region: cf.region ?? null, country: cf.country ?? null }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      })
    }
    return env.ASSETS.fetch(req)
  },
}
