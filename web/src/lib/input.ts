export const SURFACE_MIN = 9;
export const SURFACE_MAX = 300;
export const ROOMS_MAX = 12;
const MIN_SURFACE_PER_ROOM = 5;

export interface FieldErrors { surface?: string; rooms?: string }

function parseNumber(text: string): number | null {
  const clean = text.replace(/m²|€|\s|\u00a0|\u202f/g, "").replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}

export const parseSurface = parseNumber;
export const parsePrice = parseNumber;

export function parseRooms(text: string): number | null {
  const value = parseNumber(text);
  return value !== null && Number.isInteger(value) ? value : null;
}

export function validate(surface: number | null, rooms: number | null): FieldErrors {
  const errors: FieldErrors = {};
  if (surface === null) errors.surface = "Indiquez la surface en m², par exemple 42,5.";
  else if (surface < SURFACE_MIN || surface > SURFACE_MAX)
    errors.surface = `L'estimation couvre les appartements de ${SURFACE_MIN} à ${SURFACE_MAX} m².`;
  if (rooms === null || rooms < 1 || rooms > ROOMS_MAX)
    errors.rooms = `Indiquez un nombre de pièces entre 1 et ${ROOMS_MAX}.`;
  else if (!errors.surface && surface !== null && surface / rooms < MIN_SURFACE_PER_ROOM)
    errors.rooms = `${rooms} pièces, c'est trop pour cette surface.`;
  return errors;
}
