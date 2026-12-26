// What the Pons Launch API says right now. Shared by the homepage and the app.
import { pons } from './pons.js'
export const live = {}
live.ready = Promise.allSettled([pons('/status'), pons('/quote-assets')]).then(([s, q]) => { if (s.status === 'fulfilled') live.status = s.value; if (q.status === 'fulfilled') live.pairs = q.value.quote_assets })
