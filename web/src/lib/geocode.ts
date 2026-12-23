export interface Address { label: string; citycode: string; lon: number; lat: number }

const SERVICE = "https://data.geopf.fr/geocodage";
const MIN_LETTERS = 3;

interface Answer { features: { geometry: { coordinates: [number, number] }; properties: { label: string; citycode: string } }[] }

async function ask(path: string, signal?: AbortSignal): Promise<Address[]> {
  const response = await fetch(`${SERVICE}/${path}`, { signal });
  if (!response.ok) throw new Error("service d'adresses indisponible");
  const { features }: Answer = await response.json();
  return features.map(({ geometry: { coordinates: [lon, lat] }, properties: { label, citycode } }) => ({ label, citycode, lon, lat }));
}

/** Les arrondissements de Paris ont les codes 75101 à 75120. */
export async function searchAddress(q: string, signal: AbortSignal): Promise<Address[] | { unavailable: true }> {
  if (q.trim().length < MIN_LETTERS) return [];
  const query = new URLSearchParams({ q: q.trim(), limit: "10", lat: "48.8566", lon: "2.3522" });
  try {
    return (await ask(`search?${query}`, signal)).filter(a => a.citycode.startsWith("751")).slice(0, 6);
  } catch {
    return { unavailable: true };
  }
}

export async function addressAt(lon: number, lat: number): Promise<string | null> {
  try {
    const query = new URLSearchParams({ lon: String(lon), lat: String(lat), limit: "1" });
    return (await ask(`reverse?${query}`))[0]?.label ?? null;
  } catch {
    return null;
  }
}
