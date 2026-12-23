import { useEffect, useRef, useState } from "react";
import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Comparable } from "../lib/estimate";
import { euros, monthName, number, ordinal } from "../lib/format";
import type { Filters } from "../lib/market";
import type { Quartiers, QuartierProps, Sales } from "../lib/types";
import { addBackdrop, addHatching, OWN_STYLE, PARIS, SALES_ZOOM, salesInView, type Spot } from "./layers";

maplibre.setWorkerUrl(workerUrl);

interface Props {
  mode: "market" | "estimate";
  quartiers: Quartiers;
  sales: Sales | null;
  filters: Filters;
  chosen: string | null;
  focus: { lon: number; lat: number } | null;
  comparables: Comparable[];
  onPick: (lon: number, lat: number) => void;
}
type Tip = { x: number; y: number; flip: boolean } & ({ zone: QuartierProps } | { spot: Spot });

const source = (map: maplibre.Map, id: string) => map.getSource(id) as maplibre.GeoJSONSource;
const narrow = () => window.innerWidth <= 760;

export function ParisMap({ mode, quartiers, sales, filters, chosen, focus, comparables, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibre.Map | null>(null);
  const [broken, setBroken] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  /** Sans bien placé, la vue Estimer montre encore les prix, pour aider à se repérer. */
  const showPrices = mode === "market" || !focus;

  useEffect(() => {
    let created: maplibre.Map;
    try {
      created = new maplibre.Map({
        container: box.current!, style: OWN_STYLE, bounds: PARIS, minZoom: 9.5, maxZoom: 18, attributionControl: false,
        fitBoundsOptions: { padding: narrow() ? { top: 66, bottom: 92, left: 8, right: 8 } : 24 },
        dragRotate: false, pitchWithRotate: false, touchPitch: false,
        locale: { "Map.Title": "Carte de Paris", "AttributionControl.ToggleAttribution": "Afficher les sources de la carte", "NavigationControl.ZoomIn": "Zoomer", "NavigationControl.ZoomOut": "Dézoomer" },
      });
    } catch {
      setBroken(true);
      return;
    }
    const stop = new AbortController();
    created.touchZoomRotate.disableRotation();
    created.addControl(new maplibre.AttributionControl({ compact: true }), "bottom-left");
    created.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
    created.on("click", e => pick.current(e.lngLat.lng, e.lngLat.lat));
    created.on("error", () => { /* une tuile manquante ne doit pas gêner la page */ });
    created.once("style.load", () => {
      addHatching(created);
      setMap(created);
      addBackdrop(created, stop.signal).catch(() => { /* les quartiers suffisent */ });
    });
    return () => {
      stop.abort();
      created.remove();
      setMap(null);
    };
  }, []);

  useEffect(() => { if (map) source(map, "zones").setData(quartiers); }, [map, quartiers]);
  useEffect(() => { map?.setFilter("chosen", ["==", ["get", "code"], (mode === "market" && chosen) || ""]); }, [map, chosen, mode]);

  useEffect(() => {
    if (!map) return;
    for (const id of ["zones", "zones-empty", "edges", "sales"]) map.setLayoutProperty(id, "visibility", showPrices ? "visible" : "none");
    setTip(null);
    if (!showPrices) return;
    const show = (e: maplibre.MapMouseEvent) => {
      const [hit] = map.queryRenderedFeatures(e.point, { layers: ["sales", "zones", "zones-empty"] });
      const place = { x: e.point.x, y: e.point.y, flip: e.point.x > map.getContainer().clientWidth - 260 };
      if (!hit) setTip(null);
      else if (hit.source === "sales") setTip({ ...place, spot: hit.properties as Spot });
      else setTip(map.getZoom() < SALES_ZOOM ? { ...place, zone: hit.properties as QuartierProps } : null);
    };
    const hide = () => setTip(null);
    const listening = [map.on("mousemove", show), map.on("mouseout", hide), map.on("movestart", hide)];
    return () => listening.forEach(l => l.unsubscribe());
  }, [map, showPrices]);

  useEffect(() => {
    if (!map || !sales || !showPrices) return;
    const draw = () => {
      const visible = map.getZoom() >= SALES_ZOOM;
      source(map, "sales").setData(visible ? salesInView(sales, filters, map.getBounds().toArray()) : { type: "FeatureCollection", features: [] });
    };
    draw();
    map.on("moveend", draw);
    return () => { map.off("moveend", draw); };
  }, [map, sales, filters, showPrices]);

  useEffect(() => {
    if (!map) return;
    source(map, "comparables").setData({
      type: "FeatureCollection",
      features: (mode === "estimate" ? comparables : []).map(c => ({
        type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [c.lon, c.lat] },
      })),
    });
  }, [map, comparables, mode]);

  const lon = focus?.lon, lat = focus?.lat;
  useEffect(() => {
    if (!map || lon === undefined || lat === undefined) return;
    const holder = document.createElement("div");
    holder.append(Object.assign(document.createElement("div"), { className: "marker" }));
    const marker = new maplibre.Marker({ element: holder, draggable: mode === "estimate" }).setLngLat([lon, lat]).addTo(map);
    holder.setAttribute("aria-label", "Le bien à estimer");
    holder.setAttribute("role", "img");
    marker.on("dragend", () => pick.current(marker.getLngLat().lng, marker.getLngLat().lat));
    map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), mode === "estimate" ? 16.4 : 15.4), duration: 280 });
    return () => { marker.remove(); };
  }, [map, lon, lat, mode]);

  return (
    <>
      <div id="map" ref={box} />
      {broken && <p className="broken">Votre navigateur ne peut pas afficher la carte. Le tableau des quartiers et la recherche d'adresse fonctionnent sans elle.</p>}
      {tip && (
        <div className={`tip num${tip.flip ? " flip" : ""}`} style={{ left: tip.x, top: tip.y }}>
          {"zone" in tip ? (
            <>
              {tip.zone.name}, {ordinal(tip.zone.arr)}
              <b>{tip.zone.ppm2 ? `${euros(tip.zone.ppm2)}/m²` : "Pas assez de ventes"}</b>
              {number(tip.zone.n)} {tip.zone.n > 1 ? "ventes" : "vente"}
            </>
          ) : (
            <>
              {tip.spot.street}
              <b>{euros(tip.spot.price)}</b>
              {number(tip.spot.surface, 1)} m², {monthName(tip.spot.month)}
              {tip.spot.n > 1 && <><br />{tip.spot.n} ventes à cet endroit, voici la dernière</>}
            </>
          )}
        </div>
      )}
    </>
  );
}
