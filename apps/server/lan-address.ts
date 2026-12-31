import { isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'

export function privateAddress(ip: string) {
  return isIPv4(ip) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
}

// Bind to a single private adapter selected by the host, never a wildcard.
export function lanAddress(preferred = process.env.LAN_IP, adapters = networkInterfaces()) {
  const choices = Object.entries(adapters)
    .flatMap(([name, entries]) =>
      (entries ?? []).map(({ address, internal }) => ({ name, address, internal })),
    )
    .filter((row) => !row.internal && privateAddress(row.address))
    .sort(
      (a, b) =>
        Number(/virtual|vmware|docker|vpn|vEthernet/i.test(a.name)) -
        Number(/virtual|vmware|docker|vpn|vEthernet/i.test(b.name)),
    )
  const host = preferred ? choices.find((row) => row.address === preferred) : choices[0]
  if (!host) throw Error('Connect to a private Wi-Fi or Ethernet network and check LAN_IP.')
  return host
}
