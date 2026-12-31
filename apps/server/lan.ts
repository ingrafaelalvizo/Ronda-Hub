import { lanAddress } from './lan-address'
import { localStore } from './local'
import { service } from './service'

const { address, name } = lanAddress()
const url = 'http://' + address + ':3211'
process.env.APP_ORIGIN = url
const store = localStore('data/lan')
await store.init()
const { server, stop } = service(store, undefined, { lan: true })
server.once('error', (error) => {
  console.error('Could not host on the local network.', error.message)
  process.exitCode = 1
  void stop()
})
server.listen(3211, address, () => {
  console.log('Ronda LAN · ' + name + '\nOpen ' + url + ' on each computer on this private network.')
  console.log('Choose Create room and share the invitation. Press Ctrl+C to stop hosting.')
})
process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())
