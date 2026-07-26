const { createClient } = require('@supabase/supabase-js')

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error('Missing Supabase authentication environment variables')
}

const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
)

async function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || ''

  if (!authorization.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Missing authentication token.',
    })
  }

  const accessToken = authorization.slice(7).trim()

  if (!accessToken) {
    return res.status(401).json({
      error: 'Missing authentication token.',
    })
  }

  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(accessToken)

    if (error || !user) {
      return res.status(401).json({
        error: 'Invalid or expired authentication token.',
      })
    }

    req.user = user
    next()
  } catch {
    return res.status(401).json({
      error: 'Authentication verification failed.',
    })
  }
}

module.exports = { requireAuth }
