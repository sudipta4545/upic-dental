import type { LatLng } from '@/types'

interface GeocodingResult {
  results: Array<{
    geometry: {
      location: { lat: number; lng: number }
    }
  }>
  status: string
  error_message?: string
}

export async function geocodeZip(zip: string): Promise<LatLng> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) throw new Error('GOOGLE_MAPS_API_KEY is not configured')

  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json')
  url.searchParams.set('address', zip)
  url.searchParams.set('components', 'country:US|postal_code:' + zip)
  url.searchParams.set('key', apiKey)

  const res = await fetch(url.toString(), { next: { revalidate: 86_400 } })
  if (!res.ok) throw new Error(`Geocoding API error: ${res.status}`)

  const data: GeocodingResult = await res.json()

  if (data.status !== 'OK' || !data.results[0]) {
    throw new GeocodingError(`Could not locate ZIP code ${zip}`, data.status)
  }

  const { lat, lng } = data.results[0].geometry.location
  return { lat, lng }
}

export async function geocodeAddress(address: {
  street: string
  city: string
  state: string
  zip: string
}): Promise<LatLng> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) throw new Error('GOOGLE_MAPS_API_KEY is not configured')

  const formatted = `${address.street}, ${address.city}, ${address.state} ${address.zip}, USA`
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json')
  url.searchParams.set('address', formatted)
  url.searchParams.set('key', apiKey)

  const res = await fetch(url.toString(), { next: { revalidate: 86_400 } })
  if (!res.ok) throw new Error(`Geocoding API error: ${res.status}`)

  const data: GeocodingResult = await res.json()

  if (data.status !== 'OK' || !data.results[0]) {
    throw new GeocodingError(`Could not geocode address: ${formatted}`, data.status)
  }

  const { lat, lng } = data.results[0].geometry.location
  return { lat, lng }
}

export class GeocodingError extends Error {
  constructor(
    message: string,
    public readonly googleStatus: string
  ) {
    super(message)
    this.name = 'GeocodingError'
  }
}
