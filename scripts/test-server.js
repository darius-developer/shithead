// Startet server.js unverändert auf PORT (Vorgabe 3241) statt dem fest verdrahteten 3240.
// Aufruf aus der Projektwurzel: PORT=3241 node scripts/test-server.js  (NODE_ENV=production nach `next build`)
const http = require('http')
const path = require('path')

const port = parseInt(process.env.PORT || '3241', 10)
const origListen = http.Server.prototype.listen
http.Server.prototype.listen = function (p, ...rest) {
  if (p === 3240) p = port
  return origListen.call(this, p, ...rest)
}
process.chdir(path.join(__dirname, '..'))
require('../server.js')
