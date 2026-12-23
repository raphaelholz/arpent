import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { searchAddress, type Address } from "../lib/geocode";

const PAUSE = 300;

export function AddressSearch({ onChoose }: { onChoose: (a: Address) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [found, setFound] = useState<Address[]>([]);
  const [message, setMessage] = useState("");
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (asked.trim().length < 3) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const answer = await searchAddress(asked, stop.signal);
      if (stop.signal.aborted) return;
      setActive(-1);
      setFound("unavailable" in answer ? [] : answer);
      setMessage("unavailable" in answer
        ? "La recherche d'adresse ne répond pas. Cliquez directement sur la carte."
        : answer.length ? "" : "Aucune adresse trouvée à Paris. Vérifiez le nom de la rue.");
    }, PAUSE);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [asked]);

  const close = () => { setFound([]); setMessage(""); setAsked(""); setActive(-1); };
  const choose = (a: Address) => { close(); setText(a.label); onChoose(a); };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return close();
    if (!found.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive(i => e.key === "ArrowDown" ? (i + 1) % found.length : i <= 0 ? found.length - 1 : i - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(found[Math.max(active, 0)]);
    }
  };

  return (
    <div className="search" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
      <input
        type="text" role="combobox" aria-label="Chercher une adresse à Paris" placeholder="Chercher une adresse à Paris"
        autoComplete="off" spellCheck={false} aria-autocomplete="list" aria-expanded={found.length > 0} aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        value={text} onKeyDown={onKeyDown}
        onChange={e => { setText(e.target.value); setAsked(e.target.value); setFound([]); setMessage(""); }}
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Adresses trouvées" hidden={!found.length}>
        {found.map((a, i) => (
          <li key={`${a.label}${i}`} id={`${id}-${i}`} role="option" aria-selected={i === active}
            onPointerDown={e => e.preventDefault()} onClick={() => choose(a)}>{a.label}</li>
        ))}
      </ul>
      <p role="status" className={message ? "message" : undefined}>{message}</p>
    </div>
  );
}
