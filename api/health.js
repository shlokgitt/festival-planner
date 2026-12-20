export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ ok: false, error: 'Use GET for the health check.' })
  }

  return res.status(200).json({
    ok: true,
    service: 'utsav-darbar-case-api',
  })
}
